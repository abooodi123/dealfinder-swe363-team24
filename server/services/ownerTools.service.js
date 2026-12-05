/**
 * Store owner tools (Member 3): coupons (FR14), review replies and reports,
 * visit analytics, and platform support tickets (FR16, owner side).
 * Every function checks that the records belong to the signed-in owner.
 */
import { Coupon, FeaturedSlot, Notification, Review, Store, StoreActivity, SupportTicket } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { toClient } from "../utils/toClient.js";
import { addDays, today } from "../utils/dates.js";
import { nextNumber } from "./counter.service.js";
import { displayName, getOwnedStore, notifyAdmins } from "./ownerCommon.service.js";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

/** Approved stores the owner manages (the ones that can have coupons, reviews and visits). */
async function approvedStores(user, { includeDisabled = true } = {}) {
  const filter = { ownerId: user.id, approval: "approved" };
  if (!includeDisabled) filter.disabled = false;
  return Store.find(filter, { name: 1, websiteUrl: 1, hue: 1, listing: 1, disabled: 1, ratingAverage: 1, ratingCount: 1 })
    .sort({ name: 1 })
    .lean();
}

/** The store ids in scope: one store (checked) or all approved stores. */
async function scopeIds(user, storeId, options) {
  const stores = await approvedStores(user, options);
  if (storeId && !stores.some((s) => s._id === storeId)) throw ApiError.notFound("Store not found.", "STORE_NOT_FOUND");
  return { stores, ids: storeId ? [storeId] : stores.map((s) => s._id) };
}

const brief = (s) => ({ id: s._id, name: s.name, websiteUrl: s.websiteUrl, hue: s.hue, listing: s.listing, disabled: s.disabled, rating: { average: s.ratingAverage ?? null, count: s.ratingCount ?? 0 } });

/** live | paused | expired, the same rule the public pages use (expired = last day before today). */
export const couponState = (c, day = today()) => (c.expiresAt < day ? "expired" : c.active ? "live" : "paused");

/* ------------------------------------------------------------------ */
/* Coupons (FR14)                                                       */
/* ------------------------------------------------------------------ */

/** A store that can get coupons: owned, approved and not disabled. */
async function couponStore(user, storeId) {
  const store = await getOwnedStore(user, storeId);
  if (store.approval !== "approved") throw new ApiError(409, "NOT_APPROVED", "Coupons can be added once the store is approved.");
  if (store.disabled) throw new ApiError(409, "STORE_DISABLED", "This store was disabled by DealFinder.");
  return store;
}

async function ownCoupon(user, couponId) {
  const coupon = await Coupon.findById(couponId).lean();
  if (!coupon) throw ApiError.notFound("Coupon not found.", "COUPON_NOT_FOUND");
  const store = await Store.findById(coupon.storeId, { ownerId: 1 }).lean();
  if (!store || store.ownerId !== user.id) throw ApiError.notFound("Coupon not found.", "COUPON_NOT_FOUND");
  return coupon;
}

function checkExpiry(expiresAt, { allowPast }) {
  const day = today();
  if (expiresAt < day && !allowPast) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [{ field: "expiresAt", message: "The last valid day cannot be in the past." }]);
  }
  if (expiresAt > addDays(day, 365)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [{ field: "expiresAt", message: "Coupons can run for at most one year." }]);
  }
}

const duplicateCode = (code) =>
  new ApiError(409, "DUPLICATE_CODE", `${code} is already used by another coupon of this store.`, [
    { field: "code", message: `${code} is already used by another coupon of this store.` },
  ]);

/** GET /portal/coupons?storeId=&status= */
export async function listCoupons(user, { storeId, status }) {
  const { stores, ids } = await scopeIds(user, storeId, { includeDisabled: false });
  const day = today();
  const order = { live: 0, paused: 1, expired: 2 };
  const all = await Coupon.find({ storeId: { $in: ids } }).lean();
  const counts = { all: all.length, live: 0, paused: 0, expired: 0 };
  for (const c of all) counts[couponState(c, day)] += 1;
  const items = all
    .filter((c) => status === "all" || couponState(c, day) === status)
    .sort((a, b) => order[couponState(a, day)] - order[couponState(b, day)] || a.expiresAt.localeCompare(b.expiresAt))
    .map((c) => ({ ...toClient(c), state: couponState(c, day) }));
  return { items, counts, stores: stores.map(brief) };
}

/** POST /portal/coupons */
export async function createCoupon(user, input) {
  await couponStore(user, input.storeId);
  checkExpiry(input.expiresAt, { allowPast: false });
  if (await Coupon.exists({ storeId: input.storeId, code: input.code })) throw duplicateCode(input.code);
  const coupon = await Coupon.create(input);
  return { coupon: { ...coupon.toJSON(), state: couponState(coupon) } };
}

/** PATCH /portal/coupons/:id - edit, or pause / activate with { active }. */
export async function updateCoupon(user, couponId, changes) {
  const coupon = await ownCoupon(user, couponId);
  await couponStore(user, coupon.storeId);
  const next = { ...coupon, ...changes };
  if (next.kind === "percent" && next.value > 90) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [{ field: "value", message: "A percentage discount can be at most 90%." }]);
  }
  if (next.kind === "fixed" && next.value > 10000) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", [{ field: "value", message: "A fixed discount can be at most 10,000 SAR." }]);
  }
  // An already expired coupon may keep its old date, but a new date must be valid.
  if (changes.expiresAt !== undefined && changes.expiresAt !== coupon.expiresAt) checkExpiry(changes.expiresAt, { allowPast: false });
  if (changes.code && changes.code !== coupon.code && (await Coupon.exists({ storeId: coupon.storeId, code: changes.code }))) {
    throw duplicateCode(changes.code);
  }
  const updated = await Coupon.findByIdAndUpdate(couponId, { $set: changes }, { returnDocument: "after", runValidators: true, lean: true });
  return { coupon: { ...toClient(updated), state: couponState(updated) } };
}

/** DELETE /portal/coupons/:id - also removes it from featured schedules. */
export async function deleteCoupon(user, couponId) {
  await ownCoupon(user, couponId);
  await Coupon.deleteOne({ _id: couponId });
  await FeaturedSlot.deleteMany({ couponId });
}

/* ------------------------------------------------------------------ */
/* Reviews: owner replies and reports                                   */
/* ------------------------------------------------------------------ */

/** GET /portal/reviews?storeId= - visible reviews of the owner's approved stores, newest first. */
export async function listReviews(user, { storeId }) {
  const { stores, ids } = await scopeIds(user, storeId);
  const [reviews, hiddenCount] = await Promise.all([
    Review.find({ storeId: { $in: ids }, status: "visible" }).sort({ createdAt: -1 }).lean(),
    Review.countDocuments({ storeId: { $in: ids }, status: "hidden" }),
  ]);
  // Owners see who reported a review only when it was themselves.
  const items = reviews.map((r) => {
    const out = toClient(r);
    out.reportedByMe = r.flags.some((f) => f.by === user.id);
    delete out.flags;
    delete out.modNote;
    return out;
  });
  return { items, hiddenCount, stores: stores.map(brief) };
}

async function ownReview(user, reviewId) {
  const review = await Review.findById(reviewId).lean();
  if (!review || review.status !== "visible") throw ApiError.notFound("Review not found.", "REVIEW_NOT_FOUND");
  const store = await Store.findById(review.storeId, { ownerId: 1, approval: 1 }).lean();
  if (!store || store.ownerId !== user.id || store.approval !== "approved") throw ApiError.notFound("Review not found.", "REVIEW_NOT_FOUND");
  return review;
}

/** PUT /portal/reviews/:id/reply - post or edit the public reply. */
export async function replyToReview(user, reviewId, text) {
  await ownReview(user, reviewId);
  const updated = await Review.findByIdAndUpdate(reviewId, { reply: { text, at: new Date() } }, { returnDocument: "after", lean: true });
  return { reply: toClient(updated.reply) };
}

/** DELETE /portal/reviews/:id/reply */
export async function deleteReply(user, reviewId) {
  const review = await ownReview(user, reviewId);
  if (!review.reply) throw ApiError.notFound("This review has no reply.", "REPLY_NOT_FOUND");
  await Review.updateOne({ _id: reviewId }, { $unset: { reply: 1 } });
}

/** POST /portal/reviews/:id/flags - report a review to the moderators (once per owner). */
export async function reportReview(user, reviewId, { reason, note }) {
  await ownReview(user, reviewId);
  const result = await Review.updateOne(
    { _id: reviewId, "flags.by": { $ne: user.id } },
    { $push: { flags: { by: user.id, byRole: "owner", reason, note: note || undefined, at: new Date() } } },
  );
  if (!result.modifiedCount) throw new ApiError(409, "ALREADY_REPORTED", "You already reported this review.");
  await notifyAdmins("A review was reported", `${reason} · by a store owner`, "/admin/moderation");
}

/* ------------------------------------------------------------------ */
/* Analytics                                                            */
/* ------------------------------------------------------------------ */

/** GET /portal/analytics?storeId=&days= - daily website visits, coupon copies and new reviews. */
export async function getAnalytics(user, { storeId, days }) {
  const { stores, ids } = await scopeIds(user, storeId);
  const end = today();
  const start = addDays(end, -(days - 1));
  const prevStart = addDays(start, -days);
  const prevEnd = addDays(start, -1);

  const rows = await StoreActivity.find({ storeId: { $in: ids }, day: { $gte: prevStart, $lte: end } }).lean();
  const byDay = new Map();
  const byStore = {};
  let previous = 0;
  let couponCopies = 0;
  for (const r of rows) {
    if (r.day <= prevEnd) previous += r.referrals;
    else {
      byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.referrals);
      byStore[r.storeId] = (byStore[r.storeId] ?? 0) + r.referrals;
      couponCopies += r.couponCopies ?? 0;
    }
  }
  const series = Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    return { date, value: byDay.get(date) ?? 0 };
  });
  const total = series.reduce((sum, p) => sum + p.value, 0);
  const since = new Date(`${start}T00:00:00+03:00`);

  const [coupons, newReviews] = await Promise.all([
    Coupon.find({ storeId: { $in: ids } }, { code: 1, title: 1, storeId: 1, copies: 1, active: 1, expiresAt: 1 }).sort({ copies: -1 }).lean(),
    Review.countDocuments({ storeId: { $in: ids }, status: "visible", createdAt: { $gte: since } }),
  ]);

  return {
    days,
    series,
    total,
    previous,
    change: previous ? Math.round(((total - previous) / previous) * 100) : null,
    couponCopies,
    newReviews,
    coupons: coupons.map((c) => ({ ...toClient(c), state: couponState(c, end) })),
    stores: stores.map(brief),
    /** Visits in the period for each store in scope. */
    visitsByStore: Object.fromEntries(ids.map((id) => [id, byStore[id] ?? 0])),
  };
}

/* ------------------------------------------------------------------ */
/* Support tickets (FR16, owner side)                                   */
/* ------------------------------------------------------------------ */

async function ownTicket(user, ticketId) {
  const ticket = await SupportTicket.findById(ticketId).lean();
  if (!ticket || ticket.ownerId !== user.id) throw ApiError.notFound("Support request not found.", "TICKET_NOT_FOUND");
  return ticket;
}

/** GET /portal/support?status= */
export async function listTickets(user, { status }) {
  const all = await SupportTicket.find({ ownerId: user.id }).sort({ updatedAt: -1 }).lean();
  const counts = { all: all.length, open: 0, answered: 0, closed: 0 };
  for (const t of all) counts[t.status] += 1;
  const items = all
    .filter((t) => status === "all" || t.status === status)
    .map((t) => {
      const last = t.messages[t.messages.length - 1];
      const { messages: _messages, ...rest } = t;
      return { ...toClient(rest), messageCount: t.messages.length, lastMessage: last ? toClient(last) : null };
    });
  return { items, counts };
}

/** POST /portal/support - open a request. The store, when given, must be one of the owner's. */
export async function createTicket(user, { topic, storeId, subject, message }) {
  if (storeId) await getOwnedStore(user, storeId);
  const name = await displayName(user);
  const num = await nextNumber();
  const now = new Date();
  const ticket = await SupportTicket.create({
    _id: `t-${num}`,
    ref: `SUP-${num}`,
    ownerId: user.id,
    storeId: storeId || undefined,
    subject,
    topic,
    status: "open",
    messages: [{ from: "owner", name, text: message, at: now }],
    ownerUnread: false,
    adminUnread: true,
    createdAt: now,
    updatedAt: now,
  });
  await notifyAdmins("New support request", `${ticket.ref} · ${subject}`, "/admin/support");
  return { ticket: ticket.toJSON() };
}

/** GET /portal/support/:id - the conversation. Opening it marks the team's reply as read. */
export async function getTicket(user, ticketId) {
  let ticket = await ownTicket(user, ticketId);
  if (ticket.ownerUnread) {
    ticket = await SupportTicket.findByIdAndUpdate(ticketId, { ownerUnread: false }, { returnDocument: "after", lean: true });
    await Notification.updateMany({ userId: user.id, link: `/portal/support/${ticketId}`, read: false }, { read: true });
  }
  const store = ticket.storeId ? await Store.findById(ticket.storeId, { name: 1, hue: 1, websiteUrl: 1 }).lean() : null;
  return { ticket: toClient(ticket), store: store ? toClient(store) : null };
}

/** POST /portal/support/:id/messages - reply; a closed request is reopened. */
export async function addTicketMessage(user, ticketId, text) {
  const ticket = await ownTicket(user, ticketId);
  const name = await displayName(user);
  const now = new Date();
  const updated = await SupportTicket.findByIdAndUpdate(
    ticketId,
    { $push: { messages: { from: "owner", name, text, at: now } }, $set: { status: "open", adminUnread: true, updatedAt: now } },
    { returnDocument: "after", lean: true },
  );
  await notifyAdmins(ticket.status === "closed" ? "Support request reopened" : "New reply from a store owner", `${ticket.ref} · ${ticket.subject}`, `/admin/support/${ticketId}`);
  return { ticket: toClient(updated), reopened: ticket.status === "closed" };
}

/** POST /portal/support/:id/close */
export async function closeTicket(user, ticketId) {
  const ticket = await ownTicket(user, ticketId);
  if (ticket.status === "closed") throw new ApiError(409, "ALREADY_CLOSED", "This request is already closed.");
  const updated = await SupportTicket.findByIdAndUpdate(ticketId, { status: "closed", updatedAt: new Date() }, { returnDocument: "after", lean: true });
  return { ticket: toClient(updated) };
}
