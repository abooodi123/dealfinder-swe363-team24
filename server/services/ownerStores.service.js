/**
 * Store owner listings and applications (Member 3).
 *   FR10 new-store submissions        FR11 listing claims
 *   FR12 store profile editing        FR13 application tracking, correction, resubmission, withdrawal
 *   FR15 Active / Hidden / Closed     + the owner dashboard summary
 *
 * Every function receives the signed-in user and only touches records that user owns.
 */
import { Application, Category, Coupon, FeaturedSlot, Review, Store, StoreActivity, SupportTicket, isPublicStore } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { toClient } from "../utils/toClient.js";
import { addDays, today } from "../utils/dates.js";
import { uniqueSlug } from "../utils/ids.js";
import { nextNumber } from "./counter.service.js";
import { checkDnsRecord, getOwnEvidenceFile } from "./evidence.service.js";
import { assertNoDuplicate, displayName, getOwnedStore, notifyAdmins, ownerStore } from "./ownerCommon.service.js";
import { hostOf } from "../validators/owner.validators.js";

const OPEN_STATUSES = ["pending", "needs_changes"];

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

async function assertCategory(categoryId) {
  const category = await Category.findById(categoryId, { hidden: 1 }).lean();
  if (!category || category.hidden) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [
      { field: "categoryId", message: "Choose the category that fits the store best." },
    ]);
  }
}

const fieldError = (field, message) => new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [{ field, message }]);

/**
 * Turns the evidence sent by the owner into the stored evidence, after checking it:
 *   registration - the uploaded certificate must be the owner's own file
 *   email        - the address must be on the store's domain
 *   dns          - the TXT record must really exist on the domain
 */
async function buildEvidence(user, input, websiteUrl) {
  const host = hostOf(websiteUrl);
  const evidence = {
    method: input.method,
    regNumber: "",
    fileName: "",
    fileSize: 0,
    dnsVerified: false,
    emailVerified: "",
    notes: input.notes ?? "",
  };
  if (input.method === "registration") {
    const file = await getOwnEvidenceFile(user, input.fileId);
    Object.assign(evidence, { regNumber: input.regNumber, fileId: file.id, fileName: file.fileName, fileSize: file.fileSize });
  } else if (input.method === "email") {
    const email = input.emailVerified.toLowerCase();
    const domain = email.split("@")[1] ?? "";
    if (!host || !(domain === host || domain.endsWith(`.${host}`))) {
      throw fieldError("evidence.emailVerified", `Use an email address ending in @${host || "your store's domain"}.`);
    }
    evidence.emailVerified = email;
  } else {
    if (!(await checkDnsRecord(user.id, host))) {
      throw fieldError("evidence.dns", "We could not find the TXT record yet. DNS changes can take up to an hour; try again later.");
    }
    evidence.dnsVerified = true;
  }
  return evidence;
}

function storeValues(input) {
  return {
    name: input.name,
    websiteUrl: input.websiteUrl,
    description: input.description,
    categoryId: input.categoryId,
    priceLevel: input.priceLevel,
    keywords: input.keywords,
    contactEmail: input.contactEmail || undefined,
  };
}

/** Referral visits per store over the last 30 days: { storeId: visits }. */
async function visits30ByStore(storeIds) {
  if (!storeIds.length) return {};
  const day = today();
  const rows = await StoreActivity.aggregate([
    { $match: { storeId: { $in: storeIds }, day: { $gte: addDays(day, -29), $lte: day } } },
    { $group: { _id: "$storeId", total: { $sum: "$referrals" } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, r.total]));
}

/** Sum of daily referral visits for the given stores between two days (inclusive). */
async function visitsBetween(storeIds, from, to) {
  if (!storeIds.length) return 0;
  const [row] = await StoreActivity.aggregate([
    { $match: { storeId: { $in: storeIds }, day: { $gte: from, $lte: to } } },
    { $group: { _id: null, total: { $sum: "$referrals" } } },
  ]);
  return row?.total ?? 0;
}

/* ------------------------------------------------------------------ */
/* Dashboard and listings                                               */
/* ------------------------------------------------------------------ */

/** GET /portal/dashboard - everything the Store Portal home page shows. */
export async function getDashboard(user) {
  const day = today();
  const stores = await Store.find({ ownerId: user.id }).sort({ createdAt: -1 }).lean();
  const applications = await Application.find({ ownerId: user.id }).sort({ updatedAt: -1 }).lean();
  const approvedIds = stores.filter((s) => s.approval === "approved").map((s) => s._id);

  const [perStore, visitsPrev30, liveCoupons, unanswered, tickets] = await Promise.all([
    visits30ByStore(approvedIds),
    visitsBetween(approvedIds, addDays(day, -59), addDays(day, -30)),
    Coupon.countDocuments({ storeId: { $in: approvedIds }, active: true, expiresAt: { $gte: day } }),
    Review.countDocuments({ storeId: { $in: approvedIds }, status: "visible", reply: { $exists: false } }),
    SupportTicket.find({ ownerId: user.id, ownerUnread: true }, { ref: 1, subject: 1 }).sort({ updatedAt: -1 }).lean(),
  ]);

  const visits30 = Object.values(perStore).reduce((sum, n) => sum + n, 0);

  // Latest application for each store, so each listing row can show its status.
  const latestApp = {};
  for (const a of applications) if (!latestApp[a.storeId]) latestApp[a.storeId] = a;

  return {
    stores: stores.map((s) => ({
      ...ownerStore(s),
      visits30: perStore[s._id] ?? 0,
      application: latestApp[s._id] ? toClient(latestApp[s._id]) : null,
    })),
    summary: {
      liveListings: stores.filter(isPublicStore).length,
      totalStores: stores.length,
      pendingApplications: applications.filter((a) => a.status === "pending").length,
      visits30,
      visitsPrev30,
      liveCoupons,
      unansweredReviews: unanswered,
    },
    needsChanges: applications
      .filter((a) => a.status === "needs_changes")
      .map((a) => ({ id: a._id, ref: a.ref, storeId: a.storeId, openFeedback: a.feedback.filter((f) => !f.done).length })),
    unreadTickets: tickets.map((t) => toClient(t)),
    hasApplications: applications.length > 0,
  };
}

/** GET /portal/badges - small counters for the portal tabs. */
export async function getBadges(user) {
  const [needsChanges, unreadTickets] = await Promise.all([
    Application.countDocuments({ ownerId: user.id, status: "needs_changes" }),
    SupportTicket.countDocuments({ ownerId: user.id, ownerUnread: true }),
  ]);
  return { needsChanges, unreadTickets };
}

/** GET /portal/stores - the owner's listings, newest first. `?approved=1` keeps approved ones only. */
export async function listStores(user, { approvedOnly = false } = {}) {
  const filter = { ownerId: user.id };
  if (approvedOnly) Object.assign(filter, { approval: "approved", disabled: false });
  const stores = await Store.find(filter).sort({ createdAt: -1 }).lean();
  return { items: stores.map(ownerStore) };
}

/** GET /portal/stores/:id - one listing with its latest application. */
export async function getStore(user, storeId) {
  const store = await getOwnedStore(user, storeId);
  const [application, perStore, liveCoupons] = await Promise.all([
    Application.findOne({ storeId, ownerId: user.id }).sort({ submittedAt: -1 }).lean(),
    visits30ByStore([storeId]),
    Coupon.countDocuments({ storeId, active: true, expiresAt: { $gte: today() } }),
  ]);
  return {
    store: ownerStore(store),
    application: application ? toClient(application) : null,
    stats: { visits30: perStore[storeId] ?? 0, liveCoupons },
  };
}

/**
 * PATCH /portal/stores/:id - edit the profile (FR12).
 * The name and website of a verified store are locked: they are part of the ownership check.
 */
export async function updateStore(user, storeId, changes) {
  const store = await getOwnedStore(user, storeId);
  if (store.disabled) throw new ApiError(409, "STORE_DISABLED", "This store was disabled by DealFinder. Contact support to change it.");
  if (store.verified) {
    for (const field of ["name", "websiteUrl"]) {
      if (changes[field] !== undefined && changes[field] !== store[field]) {
        throw new ApiError(409, "FIELD_LOCKED", "The name and website of a verified store need a new ownership check. Contact Platform support to change them.", [
          { field, message: "Changing this needs a new ownership check. Contact Platform support to change it." },
        ]);
      }
    }
  }
  if (changes.categoryId !== undefined && changes.categoryId !== store.categoryId) await assertCategory(changes.categoryId);
  if (changes.name !== undefined || changes.websiteUrl !== undefined) {
    await assertNoDuplicate({ name: changes.name, websiteUrl: changes.websiteUrl }, storeId);
  }

  const $set = {};
  const $unset = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === "contactEmail" && !value) $unset.contactEmail = 1;
    else $set[key] = value;
  }
  const updated = await Store.findByIdAndUpdate(
    storeId,
    { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) },
    { returnDocument: "after", runValidators: true, lean: true },
  );
  return { store: ownerStore(updated) };
}

/** PATCH /portal/stores/:id/listing - Active / Hidden / Closed (FR15). Only approved, enabled stores. */
export async function setListingStatus(user, storeId, listing) {
  const store = await getOwnedStore(user, storeId);
  if (store.disabled) throw new ApiError(409, "STORE_DISABLED", "This store was disabled by DealFinder. Contact support to change it.");
  if (store.approval !== "approved") {
    throw new ApiError(409, "NOT_APPROVED", "You can change the listing status once the store is approved.");
  }
  const updated = await Store.findByIdAndUpdate(storeId, { listing }, { returnDocument: "after", lean: true });
  return { store: ownerStore(updated), previous: store.listing };
}

/** DELETE /portal/stores/:id/broken-reports - the website works again (FR08 follow-up). */
export async function clearBrokenReports(user, storeId) {
  await getOwnedStore(user, storeId);
  await Store.updateOne({ _id: storeId }, { brokenReports: 0 });
}

/* ------------------------------------------------------------------ */
/* New store (FR10) and claims (FR11)                                   */
/* ------------------------------------------------------------------ */

/** POST /portal/stores - submit a new store for review. Creates the pending store and its application. */
export async function submitNewStore(user, { store: input, evidence: evidenceInput }) {
  await assertCategory(input.categoryId);
  await assertNoDuplicate(input);
  const evidence = await buildEvidence(user, evidenceInput, input.websiteUrl);
  const name = await displayName(user);

  const storeId = await uniqueSlug(input.name, async (id) => Boolean(await Store.exists({ _id: id })));
  const num = await nextNumber();
  const now = new Date();

  const store = await Store.create({
    _id: storeId,
    ...storeValues(input),
    ownerId: user.id,
    hue: Math.floor(Math.random() * 360),
    approval: "pending",
    listing: "active",
    verified: false,
    addedBy: "owner",
  });
  let application;
  try {
    application = await Application.create({
      _id: `a-${num}`,
      ref: `APP-${num}`,
      type: "new",
      storeId,
      ownerId: user.id,
      status: "pending",
      evidence,
      createdAt: now,
      submittedAt: now,
      updatedAt: now,
      history: [{ at: now, actor: name, text: "Submitted for review" }],
    });
  } catch (error) {
    await Store.deleteOne({ _id: storeId }); // keep the two records together
    throw error;
  }
  await notifyAdmins("New store submitted", `${store.name} · ${application.ref}`, "/admin/queue");
  return { store: ownerStore(store.toObject()), application: application.toJSON() };
}

/** POST /portal/claims - ask to manage a public listing nobody owns yet. */
export async function submitClaim(user, { storeId, phone, position, evidence: evidenceInput }) {
  const store = await Store.findById(storeId).lean();
  if (!store || !isPublicStore(store)) throw ApiError.notFound("This listing cannot be claimed.", "STORE_NOT_FOUND");
  if (store.ownerId === user.id) throw new ApiError(409, "ALREADY_OWNER", `You already manage ${store.name}.`);
  if (store.ownerId) throw new ApiError(409, "ALREADY_CLAIMED", "This listing already has a verified owner. Contact support if you believe you own it.");
  const open = await Application.findOne({ type: "claim", storeId, ownerId: user.id, status: { $in: OPEN_STATUSES } }, { ref: 1 }).lean();
  if (open) throw new ApiError(409, "CLAIM_PENDING", `Your claim ${open.ref} is already being reviewed.`, { applicationId: open._id });

  const evidence = await buildEvidence(user, evidenceInput, store.websiteUrl);
  evidence.notes = [`Role: ${position}`, `Phone: ${phone}`, evidence.notes].filter(Boolean).join("\n");
  const name = await displayName(user);
  const num = await nextNumber();
  const now = new Date();
  const application = await Application.create({
    _id: `a-${num}`,
    ref: `APP-${num}`,
    type: "claim",
    storeId,
    ownerId: user.id,
    status: "pending",
    evidence,
    createdAt: now,
    submittedAt: now,
    updatedAt: now,
    history: [{ at: now, actor: name, text: "Claim submitted" }],
  });
  await notifyAdmins("New listing claim", `${store.name} · ${application.ref}`, "/admin/queue");
  return { application: application.toJSON() };
}

/* ------------------------------------------------------------------ */
/* Applications (FR13)                                                  */
/* ------------------------------------------------------------------ */

const FILTERS = {
  all: undefined,
  review: ["pending"],
  changes: ["needs_changes"],
  approved: ["approved"],
  closed: ["rejected", "withdrawn"],
};

async function storeBriefs(storeIds) {
  const stores = await Store.find(
    { _id: { $in: storeIds } },
    { name: 1, websiteUrl: 1, hue: 1, categoryId: 1, ownerId: 1, approval: 1, listing: 1, verified: 1, disabled: 1 },
  ).lean();
  return Object.fromEntries(stores.map((s) => [s._id, toClient(s)]));
}

/** GET /portal/applications?status= - the owner's applications, newest change first, with counts per filter. */
export async function listApplications(user, { status }) {
  const all = await Application.find({ ownerId: user.id }).sort({ updatedAt: -1 }).lean();
  const counts = Object.fromEntries(Object.entries(FILTERS).map(([key, list]) => [key, list ? all.filter((a) => list.includes(a.status)).length : all.length]));
  const shown = FILTERS[status] ? all.filter((a) => FILTERS[status].includes(a.status)) : all;
  const stores = await storeBriefs([...new Set(shown.map((a) => a.storeId))]);
  return { items: shown.map((a) => ({ ...toClient(a), store: stores[a.storeId] ?? null })), counts };
}

async function getOwnApplication(user, appId) {
  const app = await Application.findById(appId).lean();
  if (!app || app.ownerId !== user.id) throw ApiError.notFound("Application not found.", "APPLICATION_NOT_FOUND");
  return app;
}

/** Can this application be corrected and sent again? (new stores only, latest one, needs changes or rejected) */
async function resubmitState(app) {
  const newer = await Application.findOne(
    { storeId: app.storeId, ownerId: app.ownerId, _id: { $ne: app._id }, submittedAt: { $gt: app.submittedAt } },
    { ref: 1 },
  )
    .sort({ submittedAt: -1 })
    .lean();
  const storeExists = await Store.exists({ _id: app.storeId });
  return {
    newerApplication: newer ? { id: newer._id, ref: newer.ref } : null,
    canResubmit: app.type === "new" && Boolean(storeExists) && !newer && ["needs_changes", "rejected"].includes(app.status),
  };
}

/** GET /portal/applications/:id */
export async function getApplication(user, appId) {
  const app = await getOwnApplication(user, appId);
  const store = await Store.findById(app.storeId).lean();
  // Claimed stores belong to someone else until approved: the owner only sees the public part.
  const storeOut = !store ? null : store.ownerId === user.id ? ownerStore(store) : (await storeBriefs([store._id]))[store._id];
  return { application: toClient(app), store: storeOut, ...(await resubmitState(app)) };
}

/** PATCH /portal/applications/:id/feedback/:feedbackId - tick a requested change as done. */
export async function setFeedbackDone(user, appId, feedbackId, done) {
  const app = await getOwnApplication(user, appId);
  if (app.status !== "needs_changes") throw new ApiError(409, "NOT_NEEDS_CHANGES", "Only applications that need changes have a checklist.");
  if (!app.feedback.some((f) => f.id === feedbackId)) throw ApiError.notFound("Requested change not found.");
  const updated = await Application.findOneAndUpdate(
    { _id: appId, "feedback.id": feedbackId },
    { $set: { "feedback.$.done": done } },
    { returnDocument: "after", lean: true },
  );
  return { application: toClient(updated) };
}

/**
 * POST /portal/applications/:id/resubmit
 *   needs_changes -> the same application goes back to "pending" (every requested change must be ticked)
 *   rejected      -> a new application (new APP number) is created for the same store
 */
export async function resubmitApplication(user, appId, { store: storeInput, evidence: evidenceInput }) {
  const app = await getOwnApplication(user, appId);
  const state = await resubmitState(app);
  if (!state.canResubmit) {
    throw new ApiError(409, "CANNOT_RESUBMIT", "Only the latest new-store application that needs changes or was rejected can be sent again.");
  }
  const openFeedback = app.feedback.filter((f) => !f.done).length;
  if (app.status === "needs_changes" && openFeedback) {
    throw new ApiError(409, "FEEDBACK_OPEN", `Tick the ${openFeedback} requested change${openFeedback === 1 ? "" : "s"} first.`);
  }
  const store = await getOwnedStore(user, app.storeId);
  if (!storeInput) throw fieldError("store", "Send the corrected store details.");
  await assertCategory(storeInput.categoryId);
  await assertNoDuplicate(storeInput, store._id);
  const evidence = await buildEvidence(user, evidenceInput, storeInput.websiteUrl);
  const name = await displayName(user);
  const now = new Date();

  const { contactEmail, ...values } = storeValues(storeInput);
  await Store.updateOne(
    { _id: store._id },
    contactEmail
      ? { $set: { ...values, contactEmail, approval: "pending" } }
      : { $set: { ...values, approval: "pending" }, $unset: { contactEmail: 1 } },
    { runValidators: true },
  );

  let result;
  if (app.status === "rejected") {
    const num = await nextNumber();
    result = await Application.create({
      _id: `a-${num}`,
      ref: `APP-${num}`,
      type: "new",
      storeId: store._id,
      ownerId: user.id,
      status: "pending",
      evidence,
      createdAt: now,
      submittedAt: now,
      updatedAt: now,
      history: [{ at: now, actor: name, text: `Resubmitted after ${app.ref} was rejected` }],
    });
    result = result.toJSON();
  } else {
    const updated = await Application.findByIdAndUpdate(
      app._id,
      {
        $set: { status: "pending", evidence, submittedAt: now, updatedAt: now },
        $push: { history: { at: now, actor: name, text: `Resubmitted with ${app.feedback.length} change${app.feedback.length === 1 ? "" : "s"}` } },
      },
      { returnDocument: "after", lean: true },
    );
    result = toClient(updated);
  }
  await notifyAdmins("Application resubmitted", `${storeInput.name} · ${result.ref}`, "/admin/queue");
  return { application: result };
}

/**
 * POST /portal/applications/:id/withdraw - only while it is pending or needs changes.
 * A new store that was never approved is removed with its application (and its coupons/featured slots).
 */
export async function withdrawApplication(user, appId) {
  const app = await getOwnApplication(user, appId);
  if (!OPEN_STATUSES.includes(app.status)) throw new ApiError(409, "CANNOT_WITHDRAW", "Only applications that are still being reviewed can be withdrawn.");
  const name = await displayName(user);
  const now = new Date();
  const updated = await Application.findByIdAndUpdate(
    appId,
    { $set: { status: "withdrawn", updatedAt: now, decidedAt: now }, $push: { history: { at: now, actor: name, text: "Withdrawn by the owner" } } },
    { returnDocument: "after", lean: true },
  );
  if (app.type === "new") {
    const removed = await Store.deleteOne({ _id: app.storeId, ownerId: user.id, approval: { $ne: "approved" } });
    if (removed.deletedCount) {
      await Promise.all([Coupon.deleteMany({ storeId: app.storeId }), FeaturedSlot.deleteMany({ storeId: app.storeId })]);
    }
  }
  return { application: toClient(updated) };
}
