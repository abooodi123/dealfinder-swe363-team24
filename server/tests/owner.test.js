/**
 * API tests for the store owner portal (Member 3): FR10-FR16, ownership checks,
 * evidence files, validation and error handling.
 *
 *   npm run db:up      (local MongoDB must be running)
 *   npm run test:api
 *
 * Every user signs in through the real login route (POST /api/auth/login) and keeps the
 * session cookie in a Supertest agent, so the tests also cover the session check.
 */
import "./setup.js";
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { Application, Coupon, FeaturedSlot, Notification, Review, Store, SupportTicket } from "../models/index.js";
import { dnsToken, setTxtResolver } from "../services/evidence.service.js";
import { addDays, today } from "../utils/dates.js";

/** Demo accounts from src/lib/seed.ts. */
const ACCOUNTS = {
  faisal: { email: "faisal@example.com", password: "Owner#2026" }, // store owner (Urban Nest)
  layla: { email: "layla@example.com", password: "Owner#2026" }, // another store owner
  noura: { email: "noura@example.com", password: "Shopper#2026" }, // shopper
  mahdi: { email: "admin@dealfinder.app", password: "Admin#2026" }, // administrator
};

/** Signed-in agents, created again before each test (seeding removes the sessions). */
const agents = {};
let faisal;
let layla;

/** Requests as one of the demo users, or as a guest with as(null). */
const as = (who) => (who ? agents[who] : request(app));

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await seedDatabase({ log: () => {} });
  setTxtResolver(null);
  for (const [who, credentials] of Object.entries(ACCOUNTS)) {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send(credentials);
    assert.equal(res.status, 200, `login as ${who}: ${JSON.stringify(res.body)}`);
    agents[who] = agent;
  }
  ({ faisal, layla } = agents);
});

after(async () => {
  await disconnectDB();
});

function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error?.code, code);
  assert.equal(typeof res.body.error.message, "string");
  return res.body.error;
}

const fields = (res) => res.body.error.details.map((d) => d.field);

// Smallest valid files for each allowed type.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const PDF = Buffer.from("%PDF-1.4\n% test certificate\n%%EOF\n");

async function upload(who, buffer = PDF, name = "cr-certificate.pdf") {
  const res = await as(who).post("/api/portal/evidence").set("Content-Type", "application/octet-stream").set("X-File-Name", name).send(buffer);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.file;
}

const newStore = (overrides = {}) => ({
  name: "Cedar Candles",
  websiteUrl: "https://cedarcandles.sa",
  description: "Hand-poured soy candles and reed diffusers made in Dammam.",
  categoryId: "home",
  priceLevel: 2,
  keywords: "candles, diffusers, Candles",
  contactEmail: "",
  ...overrides,
});

/* ------------------------------------------------------------------ */

describe("access control", () => {
  test("guests get 401 and other roles get 403", async () => {
    expectError(await as(null).get("/api/portal/dashboard"), 401, "UNAUTHENTICATED");
    expectError(await as("noura").get("/api/portal/dashboard"), 403, "FORBIDDEN");
    expectError(await as("mahdi").get("/api/portal/coupons"), 403, "FORBIDDEN");
  });

  test("another owner's store, application, coupon and ticket answer 404", async () => {
    expectError(await layla.get("/api/portal/stores/urban-nest"), 404, "STORE_NOT_FOUND");
    expectError(await layla.patch("/api/portal/stores/urban-nest").send({ description: "Trying to change someone else's listing." }), 404, "STORE_NOT_FOUND");
    expectError(await layla.get("/api/portal/applications/a-1038"), 404, "APPLICATION_NOT_FOUND");
    expectError(await layla.patch("/api/portal/coupons/c3").send({ active: false }), 404, "COUPON_NOT_FOUND");
    expectError(await layla.get("/api/portal/support/t-2201"), 404, "TICKET_NOT_FOUND");
  });
});

describe("GET /api/portal/dashboard", () => {
  test("summarises the owner's stores, applications and tools", async () => {
    const res = await faisal.get("/api/portal/dashboard").expect(200);
    const ids = res.body.stores.map((s) => s.id).sort();
    assert.deepEqual(ids, ["aroma-lane", "dune-popup", "nest-kids", "urban-nest"]);
    assert.equal(res.body.summary.liveListings, 1);
    assert.equal(res.body.summary.pendingApplications, 1);
    assert.equal(res.body.summary.liveCoupons, 1); // NEST15 (SPRING50 expired, FREESHIP paused)
    assert.equal(res.body.needsChanges[0].ref, "APP-1038");
    assert.equal(res.body.unreadTickets[0].ref, "SUP-2201");
    assert.ok(res.body.summary.visits30 > 0);
    assert.equal(res.body.stores.find((s) => s.id === "urban-nest").visits30, res.body.summary.visits30);
    const one = await faisal.get("/api/portal/stores/urban-nest").expect(200);
    assert.deepEqual(one.body.stats, { visits30: res.body.summary.visits30, liveCoupons: 1 });
    assert.equal(res.body.stores.find((s) => s.id === "urban-nest").rating.count > 0, true);
  });

  test("badges count the items that need the owner's attention", async () => {
    const res = await faisal.get("/api/portal/badges").expect(200);
    assert.deepEqual(res.body, { needsChanges: 1, unreadTickets: 1 });
  });
});

describe("store profile and listing status (FR12, FR15)", () => {
  test("edits the profile and cleans the keywords", async () => {
    const res = await faisal
      .patch("/api/portal/stores/urban-nest")
      .send({ description: "Modern lamps, rugs and modular furniture for city apartments.", keywords: "Lamps, rugs, lamps", priceLevel: 3 })
      .expect(200);
    assert.deepEqual(res.body.store.keywords, ["lamps", "rugs"]);
    assert.equal(res.body.store.priceLevel, 3);
    assert.equal(res.body.store.contactEmail, (await Store.findById("urban-nest").lean()).contactEmail, "unsent fields are kept");
    await faisal.patch("/api/portal/stores/urban-nest").send({ contactEmail: "hello@urbannest.sa" }).expect(200);
    const cleared = await faisal.patch("/api/portal/stores/urban-nest").send({ contactEmail: "" }).expect(200);
    assert.equal(cleared.body.store.contactEmail, undefined);
    const kept = await faisal.patch("/api/portal/stores/urban-nest").send({ priceLevel: 2 }).expect(200);
    assert.deepEqual(kept.body.store.keywords, ["lamps", "rugs"]);
  });

  test("rejects invalid fields, hidden categories and locked fields", async () => {
    const bad = await faisal.patch("/api/portal/stores/urban-nest").send({ description: "short", priceLevel: 7, contactEmail: "nope" });
    expectError(bad, 400, "VALIDATION_ERROR");
    assert.deepEqual(fields(bad).sort(), ["contactEmail", "description", "priceLevel"]);

    expectError(await faisal.patch("/api/portal/stores/urban-nest").send({}), 400, "VALIDATION_ERROR");
    expectError(await faisal.patch("/api/portal/stores/urban-nest").send({ categoryId: "nope" }), 400, "VALIDATION_ERROR");
    // Urban Nest is verified: its name is part of the ownership check.
    expectError(await faisal.patch("/api/portal/stores/urban-nest").send({ name: "Urban Nest Home" }), 409, "FIELD_LOCKED");
  });

  test("blocks a name already used by another listing", async () => {
    const res = await faisal.patch("/api/portal/stores/nest-kids").send({ name: "Voltix Audio" });
    expectError(res, 409, "DUPLICATE_STORE");
    assert.deepEqual(fields(res), ["name"]);
  });

  test("hiding a store removes it from public pages; closed stores are not public either", async () => {
    const res = await faisal.patch("/api/portal/stores/urban-nest/listing").send({ listing: "hidden" }).expect(200);
    assert.equal(res.body.store.listing, "hidden");
    assert.equal(res.body.previous, "active");
    expectError(await as(null).get("/api/stores/urban-nest"), 404, "STORE_UNAVAILABLE");

    await faisal.patch("/api/portal/stores/urban-nest/listing").send({ listing: "closed" }).expect(200);
    expectError(await as(null).get("/api/stores/urban-nest"), 404, "STORE_UNAVAILABLE");

    await faisal.patch("/api/portal/stores/urban-nest/listing").send({ listing: "active" }).expect(200);
    await as(null).get("/api/stores/urban-nest").expect(200);
  });

  test("listing status needs an approved store and a valid value", async () => {
    expectError(await faisal.patch("/api/portal/stores/nest-kids/listing").send({ listing: "hidden" }), 409, "NOT_APPROVED");
    expectError(await faisal.patch("/api/portal/stores/urban-nest/listing").send({ listing: "gone" }), 400, "VALIDATION_ERROR");
  });

  test("clears broken-link reports", async () => {
    await Store.updateOne({ _id: "urban-nest" }, { brokenReports: 4 });
    await faisal.delete("/api/portal/stores/urban-nest/broken-reports").expect(204);
    assert.equal((await Store.findById("urban-nest").lean()).brokenReports, 0);
  });
});

describe("ownership evidence files", () => {
  test("stores the file and lets only its owner and administrators download it", async () => {
    const file = await upload("faisal", PNG, "../../etc/My CR scan.png");
    assert.equal(file.fileName, "My-CR-scan.png");
    assert.equal(file.contentType, "image/png");
    assert.equal(file.fileSize, PNG.length);

    const own = await faisal.get(`/api/evidence/${file.id}`).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    assert.equal(own.status, 200);
    assert.ok(Buffer.from(own.body).equals(PNG));
    assert.match(own.headers["content-disposition"], /attachment/);

    await as("mahdi").get(`/api/evidence/${file.id}`).expect(200);
    expectError(await layla.get(`/api/evidence/${file.id}`), 404, "FILE_NOT_FOUND");
    expectError(await as(null).get(`/api/evidence/${file.id}`), 401, "UNAUTHENTICATED");
    expectError(await as("noura").get(`/api/evidence/${file.id}`), 403, "FORBIDDEN");
    expectError(await faisal.get("/api/evidence/not-an-id"), 404, "FILE_NOT_FOUND");
  });

  test("rejects empty, unsupported and oversized files", async () => {
    expectError(await faisal.post("/api/portal/evidence").set("Content-Type", "application/octet-stream").send(Buffer.alloc(0)), 400, "FILE_REQUIRED");
    expectError(
      await faisal.post("/api/portal/evidence").set("Content-Type", "application/octet-stream").send(Buffer.from("MZ fake program")),
      415,
      "UNSUPPORTED_FILE",
    );
    const big = Buffer.concat([PDF, Buffer.alloc(4 * 1024 * 1024 + 10)]);
    const res = await faisal.post("/api/portal/evidence").set("Content-Type", "application/octet-stream").send(big);
    assert.equal(res.status, 413);
  });
});

describe("POST /api/portal/stores (FR10)", () => {
  test("creates a pending store with its application and notifies administrators", async () => {
    const file = await upload("faisal");
    const res = await faisal
      .post("/api/portal/stores")
      .send({ store: newStore(), evidence: { method: "registration", regNumber: "1010999888", fileId: file.id }, confirmed: true })
      .expect(201);
    assert.equal(res.body.store.id, "cedar-candles");
    assert.equal(res.body.store.approval, "pending");
    assert.equal(res.body.store.ownerId, "u-faisal");
    assert.deepEqual(res.body.store.keywords, ["candles", "diffusers"]);
    assert.match(res.body.application.ref, /^APP-\d+$/);
    assert.equal(res.body.application.evidence.fileId, file.id);
    assert.equal(res.body.application.evidence.fileName, "cr-certificate.pdf");

    assert.equal(await Notification.countDocuments({ userId: "u-mahdi", text: "New store submitted" }), 1);
    // Not public until an administrator approves it.
    expectError(await as(null).get("/api/stores/cedar-candles"), 404, "STORE_UNAVAILABLE");
  });

  test("blocks a website that is already listed and says if it can be claimed", async () => {
    const file = await upload("faisal");
    const res = await faisal
      .post("/api/portal/stores")
      .send({ store: newStore({ name: "Loom Linen Shop", websiteUrl: "https://www.loomlinen.sa/shop" }), evidence: { method: "registration", regNumber: "1010999888", fileId: file.id }, confirmed: true });
    const error = expectError(res, 409, "DUPLICATE_STORE");
    assert.equal(error.details[0].storeId, "loom-linen");
    assert.equal(error.details[0].claimable, true);
  });

  test("validates the details, the evidence and the confirmation", async () => {
    const res = await faisal
      .post("/api/portal/stores")
      .send({ store: newStore({ websiteUrl: "http://cedar.sa", description: "too short", keywords: "" }), evidence: { method: "registration", regNumber: "123" }, confirmed: false });
    expectError(res, 400, "VALIDATION_ERROR");
    const f = fields(res);
    for (const name of ["store.websiteUrl", "store.description", "store.keywords", "evidence.regNumber", "evidence.fileId", "confirmed"]) assert.ok(f.includes(name), name);
  });

  test("a certificate uploaded by someone else cannot be used", async () => {
    const file = await upload("layla");
    const res = await faisal.post("/api/portal/stores").send({ store: newStore(), evidence: { method: "registration", regNumber: "1010999888", fileId: file.id }, confirmed: true });
    expectError(res, 400, "VALIDATION_ERROR");
    assert.deepEqual(fields(res), ["evidence.fileId"]);
  });

  test("email evidence must be on the store's domain", async () => {
    const wrong = await faisal.post("/api/portal/stores").send({ store: newStore(), evidence: { method: "email", emailVerified: "me@gmail.com" }, confirmed: true });
    expectError(wrong, 400, "VALIDATION_ERROR");
    await faisal.post("/api/portal/stores").send({ store: newStore(), evidence: { method: "email", emailVerified: "Owner@CedarCandles.sa" }, confirmed: true }).expect(201);
  });

  test("DNS evidence is checked against the real TXT record", async () => {
    const body = { store: newStore(), evidence: { method: "dns" }, confirmed: true };
    setTxtResolver(async () => [["some-other-record"]]);
    expectError(await faisal.post("/api/portal/stores").send(body), 400, "VALIDATION_ERROR");

    const token = await faisal.get("/api/portal/evidence/dns-token?websiteUrl=https://cedarcandles.sa").expect(200);
    assert.equal(token.body.value, dnsToken("u-faisal", "cedarcandles.sa"));
    setTxtResolver(async (host) => (host === "cedarcandles.sa" ? [[token.body.value]] : []));
    const check = await faisal.post("/api/portal/evidence/dns-check").send({ websiteUrl: "https://cedarcandles.sa" }).expect(200);
    assert.equal(check.body.verified, true);
    const res = await faisal.post("/api/portal/stores").send(body).expect(201);
    assert.equal(res.body.application.evidence.dnsVerified, true);
  });
});

describe("POST /api/portal/claims (FR11)", () => {
  const claim = (storeId) => ({
    storeId,
    phone: "+966 50 123 4567",
    position: "Owner",
    evidence: { method: "email", emailVerified: "faisal@stridelab.example" },
    confirmed: true,
  });

  test("sends a claim for an unowned public listing, once", async () => {
    const res = await faisal.post("/api/portal/claims").send(claim("stridelab")).expect(201);
    assert.equal(res.body.application.type, "claim");
    assert.match(res.body.application.evidence.notes, /Role: Owner/);
    const again = expectError(await faisal.post("/api/portal/claims").send(claim("stridelab")), 409, "CLAIM_PENDING");
    assert.equal(again.details.applicationId, res.body.application.id);
  });

  test("cannot claim an owned, own or non-public listing", async () => {
    expectError(await faisal.post("/api/portal/claims").send(claim("urban-nest")), 409, "ALREADY_OWNER");
    expectError(await faisal.post("/api/portal/claims").send(claim("cloudnexus")), 409, "ALREADY_CLAIMED");
    expectError(await faisal.post("/api/portal/claims").send(claim("pixelvault")), 404, "STORE_NOT_FOUND"); // closed
    expectError(await faisal.post("/api/portal/claims").send(claim("nope")), 404, "STORE_NOT_FOUND");
    expectError(await faisal.post("/api/portal/claims").send({ ...claim("stridelab"), phone: "call me" }), 400, "VALIDATION_ERROR");
  });
});

describe("applications (FR13)", () => {
  test("lists the owner's applications with filter counts", async () => {
    const res = await faisal.get("/api/portal/applications?status=closed").expect(200);
    assert.deepEqual(res.body.items.map((a) => a.ref), ["APP-1031"]);
    assert.equal(res.body.items[0].store.name, "Dune Pop-up");
    assert.deepEqual(res.body.counts, { all: 4, review: 1, changes: 1, approved: 1, closed: 1 });
    expectError(await faisal.get("/api/portal/applications?status=weird"), 400, "VALIDATION_ERROR");
  });

  test("needs-changes: every requested change must be ticked before resubmitting", async () => {
    const details = newStore({ name: "Aroma Lane", websiteUrl: "https://aromalane.sa", categoryId: "beauty" });
    const evidence = { method: "email", emailVerified: "faisal@aromalane.sa" };
    expectError(await faisal.post("/api/portal/applications/a-1038/resubmit").send({ store: details, evidence }), 409, "FEEDBACK_OPEN");

    await faisal.patch("/api/portal/applications/a-1038/feedback/f1").send({ done: true }).expect(200);
    await faisal.patch("/api/portal/applications/a-1038/feedback/f2").send({ done: true }).expect(200);
    expectError(await faisal.patch("/api/portal/applications/a-1038/feedback/f9").send({ done: true }), 404, "NOT_FOUND");

    const res = await faisal.post("/api/portal/applications/a-1038/resubmit").send({ store: details, evidence }).expect(200);
    assert.equal(res.body.application.ref, "APP-1038");
    assert.equal(res.body.application.status, "pending");
    assert.equal((await Store.findById("aroma-lane").lean()).approval, "pending");
  });

  test("rejected: resubmitting creates a new application number", async () => {
    const details = newStore({ name: "Dune Pop-up", websiteUrl: "https://duneshop.co", categoryId: "fashion" });
    const res = await faisal
      .post("/api/portal/applications/a-1031/resubmit")
      .send({ store: details, evidence: { method: "email", emailVerified: "faisal@duneshop.co" } })
      .expect(200);
    assert.notEqual(res.body.application.ref, "APP-1031");
    assert.equal((await Application.findById("a-1031").lean()).status, "rejected");
    // The old one can no longer be resubmitted.
    const old = await faisal.get("/api/portal/applications/a-1031").expect(200);
    assert.equal(old.body.canResubmit, false);
    assert.deepEqual(old.body.newerApplication, { id: res.body.application.id, ref: res.body.application.ref });
    expectError(
      await faisal.post("/api/portal/applications/a-1031/resubmit").send({ store: details, evidence: { method: "email", emailVerified: "faisal@duneshop.co" } }),
      409,
      "CANNOT_RESUBMIT",
    );
  });

  test("withdrawing a pending new store removes the store", async () => {
    const res = await faisal.post("/api/portal/applications/a-1042/withdraw").expect(200);
    assert.equal(res.body.application.status, "withdrawn");
    assert.equal(await Store.exists({ _id: "nest-kids" }), null);
    expectError(await faisal.post("/api/portal/applications/a-1042/withdraw"), 409, "CANNOT_WITHDRAW");
    expectError(await faisal.post("/api/portal/applications/a-1001/withdraw"), 409, "CANNOT_WITHDRAW");
  });
});

describe("coupons (FR14)", () => {
  const coupon = (overrides = {}) => ({
    storeId: "urban-nest",
    code: "rugs20",
    title: "20% off all rugs",
    kind: "percent",
    value: 20,
    expiresAt: addDays(today(), 30),
    ...overrides,
  });

  test("creates, pauses, edits and deletes a coupon", async () => {
    const created = await faisal.post("/api/portal/coupons").send(coupon()).expect(201);
    assert.equal(created.body.coupon.code, "RUGS20");
    assert.equal(created.body.coupon.state, "live");
    const id = created.body.coupon.id;

    const paused = await faisal.patch(`/api/portal/coupons/${id}`).send({ active: false }).expect(200);
    assert.equal(paused.body.coupon.state, "paused");
    const details = await as(null).get("/api/stores/urban-nest").expect(200);
    assert.ok(!details.body.coupons.some((c) => c.code === "RUGS20"), "paused coupons are not public");

    const edited = await faisal.patch(`/api/portal/coupons/${id}`).send({ value: 25, title: "25% off all rugs" }).expect(200);
    assert.equal(edited.body.coupon.value, 25);
    assert.equal(edited.body.coupon.active, false, "fields that were not sent keep their value");

    await faisal.delete(`/api/portal/coupons/${id}`).expect(204);
    expectError(await faisal.delete(`/api/portal/coupons/${id}`), 404, "COUPON_NOT_FOUND");
  });

  test("lists coupons by state", async () => {
    const res = await faisal.get("/api/portal/coupons?storeId=urban-nest").expect(200);
    assert.deepEqual(res.body.items.map((c) => c.state), ["live", "paused", "expired"]);
    assert.deepEqual(res.body.counts, { all: 3, live: 1, paused: 1, expired: 1 });
    expectError(await faisal.get("/api/portal/coupons?storeId=velvet-vine"), 404, "STORE_NOT_FOUND");
  });

  test("enforces the coupon rules", async () => {
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ code: "NEST15" })), 409, "DUPLICATE_CODE");
    const bad = await faisal.post("/api/portal/coupons").send(coupon({ code: "a b", value: 95, title: "x" }));
    expectError(bad, 400, "VALIDATION_ERROR");
    assert.deepEqual(fields(bad).sort(), ["code", "title", "value"]);
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ kind: "fixed", value: 20000 })), 400, "VALIDATION_ERROR");
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ expiresAt: addDays(today(), -1) })), 400, "VALIDATION_ERROR");
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ expiresAt: addDays(today(), 400) })), 400, "VALIDATION_ERROR");
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ storeId: "nest-kids" })), 409, "NOT_APPROVED");
    expectError(await faisal.post("/api/portal/coupons").send(coupon({ storeId: "pureglow" })), 404, "STORE_NOT_FOUND");
    expectError(await faisal.patch("/api/portal/coupons/c3").send({ kind: "fixed", value: 50000 }), 400, "VALIDATION_ERROR");
    expectError(await faisal.patch("/api/portal/coupons/c3").send({ code: "SPRING50" }), 409, "DUPLICATE_CODE");
  });

  test("deleting a coupon removes it from featured schedules", async () => {
    await FeaturedSlot.create({ kind: "coupon", storeId: "urban-nest", couponId: "c3", location: "home", start: today(), end: addDays(today(), 3) });
    await faisal.delete("/api/portal/coupons/c3").expect(204);
    assert.equal(await FeaturedSlot.countDocuments({ couponId: "c3" }), 0);
    assert.equal(await Coupon.exists({ _id: "c3" }), null);
  });
});

describe("reviews: replies and reports", () => {
  // A visible review Faisal has not reported yet (the demo data already has one he reported).
  const firstReviewId = async () => (await Review.findOne({ storeId: "urban-nest", status: "visible", "flags.by": { $ne: "u-faisal" } }).lean())._id;

  test("lists visible reviews of the owner's stores without moderation data", async () => {
    const res = await faisal.get("/api/portal/reviews").expect(200);
    assert.ok(res.body.items.length > 0);
    assert.ok(res.body.items.every((r) => r.storeId === "urban-nest" && r.status === "visible" && !("flags" in r)));
  });

  test("posts, edits and deletes a reply", async () => {
    const id = await firstReviewId();
    await faisal.put(`/api/portal/reviews/${id}/reply`).send({ text: "Thank you for shopping with us!" }).expect(200);
    const res = await faisal.put(`/api/portal/reviews/${id}/reply`).send({ text: "Thanks a lot, see you again soon." }).expect(200);
    assert.equal(res.body.reply.text, "Thanks a lot, see you again soon.");
    await faisal.delete(`/api/portal/reviews/${id}/reply`).expect(204);
    expectError(await faisal.delete(`/api/portal/reviews/${id}/reply`), 404, "REPLY_NOT_FOUND");
  });

  test("rejects contact details and other owners' reviews", async () => {
    const id = await firstReviewId();
    expectError(await faisal.put(`/api/portal/reviews/${id}/reply`).send({ text: "Call us on +966 50 123 4567" }), 400, "VALIDATION_ERROR");
    expectError(await layla.put(`/api/portal/reviews/${id}/reply`).send({ text: "Not my store but hello" }), 404, "REVIEW_NOT_FOUND");
  });

  test("reports a review once and notifies the moderators", async () => {
    const id = await firstReviewId();
    await faisal.post(`/api/portal/reviews/${id}/flags`).send({ reason: "Spam or fake" }).expect(201);
    expectError(await faisal.post(`/api/portal/reviews/${id}/flags`).send({ reason: "Spam or fake" }), 409, "ALREADY_REPORTED");
    expectError(await faisal.post(`/api/portal/reviews/${id}/flags`).send({ reason: "I do not like it" }), 400, "VALIDATION_ERROR");
    assert.ok(await Notification.exists({ userId: "u-mahdi", text: "A review was reported" }));
  });
});

describe("GET /api/portal/analytics", () => {
  test("returns one point per day and compares with the previous period", async () => {
    const res = await faisal.get("/api/portal/analytics?days=7").expect(200);
    assert.equal(res.body.series.length, 7);
    assert.equal(res.body.series[6].date, today());
    assert.equal(res.body.total, res.body.series.reduce((s, p) => s + p.value, 0));
    assert.ok(res.body.coupons.some((c) => c.code === "NEST15"));
    assert.equal(res.body.visitsByStore["urban-nest"], res.body.total);
    expectError(await faisal.get("/api/portal/analytics?days=10"), 400, "VALIDATION_ERROR");
    expectError(await faisal.get("/api/portal/analytics?storeId=nest-kids"), 404, "STORE_NOT_FOUND");
  });
});

describe("support tickets (FR16, owner side)", () => {
  test("opens a request and notifies administrators", async () => {
    const res = await faisal
      .post("/api/portal/support")
      .send({ topic: "Coupons", storeId: "urban-nest", subject: "Coupon not showing", message: "My NEST15 coupon does not appear on the store page." })
      .expect(201);
    assert.match(res.body.ticket.ref, /^SUP-\d+$/);
    assert.equal(res.body.ticket.adminUnread, true);
    assert.equal(res.body.ticket.messages[0].name, "Faisal Al-Mutairi");
    assert.ok(await Notification.exists({ userId: "u-sara", text: "New support request" }));
  });

  test("validates the request", async () => {
    const res = await faisal.post("/api/portal/support").send({ topic: "Other", subject: "Hi", message: "short" });
    expectError(res, 400, "VALIDATION_ERROR");
    assert.deepEqual(fields(res).sort(), ["message", "subject"]);
    expectError(
      await faisal.post("/api/portal/support").send({ topic: "Other", storeId: "velvet-vine", subject: "About Velvet", message: "This store is not mine but I am asking anyway." }),
      404,
      "STORE_NOT_FOUND",
    );
  });

  test("opening marks the reply as read; replying reopens a closed request", async () => {
    const opened = await faisal.get("/api/portal/support/t-2201").expect(200);
    assert.equal(opened.body.ticket.ownerUnread, false);
    assert.equal(opened.body.store.name, "Nest Kids");

    await faisal.post("/api/portal/support/t-2201/close").expect(200);
    expectError(await faisal.post("/api/portal/support/t-2201/close"), 409, "ALREADY_CLOSED");

    const reply = await faisal.post("/api/portal/support/t-2201/messages").send({ text: "One more question please." }).expect(201);
    assert.equal(reply.body.reopened, true);
    assert.equal(reply.body.ticket.status, "open");
    assert.equal((await SupportTicket.findById("t-2201").lean()).adminUnread, true);
  });

  test("lists requests with counts", async () => {
    const res = await faisal.get("/api/portal/support").expect(200);
    assert.equal(res.body.counts.all, res.body.items.length);
    assert.ok(res.body.items.every((t) => t.ownerId === "u-faisal" && !("messages" in t)));
  });
});
