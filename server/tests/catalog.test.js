/**
 * API tests for the public catalog (Member 1): FR02-FR05, FR08, FR23 display,
 * validation and error handling.
 *
 *   npm run db:up      (local MongoDB must be running)
 *   npm run test:api
 */
import "./setup.js";
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { Coupon, FeaturedSlot, Notification, Review, Store, StoreActivity } from "../models/index.js";
import { recalculateStoreRating } from "../services/rating.service.js";
import { addDays, today } from "../utils/dates.js";

const api = request(app);

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await seedDatabase({ log: () => {} });
});

after(async () => {
  await disconnectDB();
});

/** Checks the standard error shape and returns the error object. */
function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error?.code, code);
  assert.equal(typeof res.body.error.message, "string");
  return res.body.error;
}

describe("GET /api/health", () => {
  test("reports that the server and database are up", async () => {
    const res = await api.get("/api/health").expect(200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.db, "connected");
  });
});

describe("GET /api/categories", () => {
  test("lists visible categories with their number of public stores", async () => {
    const res = await api.get("/api/categories").expect(200);
    const counts = Object.fromEntries(res.body.items.map((c) => [c.id, c.storeCount]));
    assert.deepEqual(counts, { electronics: 4, fashion: 2, home: 6, beauty: 2, sports: 2, digital: 1 });
  });

  test("hides categories an administrator hid", async () => {
    const { Category } = await import("../models/index.js");
    await Category.updateOne({ _id: "digital" }, { hidden: true });
    const res = await api.get("/api/categories").expect(200);
    assert.ok(!res.body.items.some((c) => c.id === "digital"));
  });
});

describe("GET /api/home", () => {
  test("returns the stats, categories and today's featured stores and coupons", async () => {
    const res = await api.get("/api/home").expect(200);
    assert.deepEqual(res.body.stats, { publicStores: 17, verifiedStores: 15, communityReviews: 24 });
    assert.equal(res.body.categories.length, 6);
    // urban-nest's slot starts in 5 days, so only two stores are featured today.
    assert.deepEqual(res.body.featuredStores.map((s) => s.id), ["velvet-vine", "cloudnexus"]);
    assert.deepEqual(res.body.featuredCoupons.map((f) => f.coupon.code), ["THREADS15", "CLOUD20"]);
  });
});

describe("GET /api/stores (FR02-FR04)", () => {
  test("returns only active, approved, enabled stores, highest rating first", async () => {
    const res = await api.get("/api/stores?limit=50").expect(200);
    assert.equal(res.body.total, 17);
    assert.equal(res.body.totalPublic, 17);
    const ids = res.body.items.map((s) => s.id);
    for (const hidden of ["pixelvault", "nest-kids", "aroma-lane", "dune-popup", "henna-house"]) assert.ok(!ids.includes(hidden), hidden);
    assert.equal(ids[0], "velvet-vine");
    const ratings = res.body.items.filter((s) => s.rating.average !== null).map((s) => s.rating.average);
    assert.deepEqual(ratings, [...ratings].sort((a, b) => b - a));
  });

  test("keeps stores without ratings last, also when sorting by lowest rating", async () => {
    for (const sort of ["rating-desc", "rating-asc", "reviews"]) {
      const res = await api.get(`/api/stores?sort=${sort}&limit=50`).expect(200);
      const last = res.body.items.at(-1);
      assert.equal(last.id, "fresh-pantry", sort);
      assert.deepEqual(last.rating, { average: null, count: 0 });
    }
  });

  test("sorts by lowest rating and by number of reviews", async () => {
    const low = await api.get("/api/stores?sort=rating-asc&limit=3").expect(200);
    assert.equal(low.body.items[0].id, "palm-pine");
    const most = await api.get("/api/stores?sort=reviews&limit=3").expect(200);
    assert.equal(most.body.items[0].id, "velvet-vine");
  });

  test("filters by category, price level and verified status together", async () => {
    const res = await api.get("/api/stores?category=home&price=2&verified=1").expect(200);
    assert.deepEqual(res.body.items.map((s) => s.id).sort(), ["loom-linen", "urban-nest", "urban-nest-kids"]);
    for (const s of res.body.items) {
      assert.equal(s.categoryId, "home");
      assert.equal(s.priceLevel, 2);
      assert.equal(s.verified, true);
    }
  });

  test("searches names, descriptions, keywords and category names, including partial words", async () => {
    const partial = await api.get("/api/stores?q=skin").expect(200);
    assert.deepEqual(partial.body.items.map((s) => s.id), ["pureglow"]);
    const byCategory = await api.get("/api/stores?q=garden&limit=50").expect(200);
    assert.equal(byCategory.body.total, 6);
    const twoWords = await api.get("/api/stores?q=urban%20kids").expect(200);
    assert.deepEqual(twoWords.body.items.map((s) => s.id), ["urban-nest-kids"]);
  });

  test("treats special characters in a search as plain text", async () => {
    const res = await api.get("/api/stores?q=%5B.*%2B").expect(200);
    assert.equal(res.body.total, 0);
  });

  test("suggests a close word when nothing matches (W03-2)", async () => {
    const res = await api.get("/api/stores?q=parfume").expect(200);
    assert.equal(res.body.total, 0);
    assert.equal(res.body.suggestion, "perfume");
  });

  test("pages through results", async () => {
    const first = await api.get("/api/stores?limit=6").expect(200);
    const third = await api.get("/api/stores?limit=6&page=3").expect(200);
    assert.equal(first.body.items.length, 6);
    assert.equal(first.body.hasMore, true);
    assert.equal(third.body.items.length, 5);
    assert.equal(third.body.hasMore, false);
    const seen = new Set([...first.body.items, ...third.body.items].map((s) => s.id));
    assert.equal(seen.size, 11);
  });

  test("sends rating, category and featured flag, and keeps private fields on the server", async () => {
    const res = await api.get("/api/stores?q=velvet").expect(200);
    const store = res.body.items[0];
    assert.deepEqual(store.rating, { average: 4.9, count: 2100 });
    assert.deepEqual(store.category, { id: "fashion", name: "Fashion & Apparel", icon: "Shirt" });
    assert.equal(store.featured, true);
    for (const field of ["_id", "__v", "brokenReports", "contactEmail", "websiteDown", "baseRating", "baseCount", "ratingAverage", "rated"]) {
      assert.ok(!(field in store), `${field} should not be sent`);
    }
  });

  test("rejects invalid filters with field errors", async () => {
    const res = await api.get("/api/stores?price=7&sort=cheapest&page=0&limit=500&verified=maybe");
    const error = expectError(res, 400, "VALIDATION_ERROR");
    const fields = error.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ["limit", "page", "price", "sort", "verified"]);
  });

  test("rejects a category that does not exist (FR02)", async () => {
    expectError(await api.get("/api/stores?category=cars"), 400, "INVALID_CATEGORY");
  });

  test("ignores MongoDB operators sent in the query string", async () => {
    // Express 5 does not turn "category[$ne]=home" into an object, so it is just an unknown parameter.
    const res = await api.get("/api/stores?category[$ne]=home&limit=50").expect(200);
    assert.equal(res.body.total, 17); // no filter was applied
  });
});

describe("GET /api/stores/:id (FR05)", () => {
  test("returns the store, active coupons, visible reviews, star breakdown and related stores", async () => {
    const res = await api.get("/api/stores/urban-nest").expect(200);
    assert.equal(res.body.store.name, "Urban Nest");
    // c4 expired and c5 is paused: only c3 is shown.
    assert.deepEqual(res.body.coupons.map((c) => c.code), ["NEST15"]);
    // One review on Urban Nest is hidden by moderation.
    assert.equal(res.body.reviews.length, 4);
    for (const r of res.body.reviews) {
      assert.equal(r.status, "visible");
      assert.ok(!("flags" in r) && !("modNote" in r));
      assert.equal(typeof r.createdAt, "number");
    }
    assert.deepEqual(res.body.ratingDistribution, { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2 });
    assert.ok(res.body.related.length <= 4);
    assert.ok(res.body.related.every((s) => s.categoryId === "home" && s.id !== "urban-nest"));
  });

  test("closed, pending and disabled listings are not available", async () => {
    expectError(await api.get("/api/stores/pixelvault"), 404, "STORE_UNAVAILABLE"); // closed
    expectError(await api.get("/api/stores/nest-kids"), 404, "STORE_UNAVAILABLE"); // pending
    await Store.updateOne({ _id: "urban-nest" }, { disabled: true, disabledReason: "Test" });
    expectError(await api.get("/api/stores/urban-nest"), 404, "STORE_UNAVAILABLE");
  });

  test("unknown and malformed store ids", async () => {
    expectError(await api.get("/api/stores/no-such-store"), 404, "STORE_NOT_FOUND");
    expectError(await api.get("/api/stores/Not%20A%20Slug"), 400, "VALIDATION_ERROR");
  });
});

describe("Ratings (FR04, FR07, FR22)", () => {
  test("a new visible review changes the rating, and hiding it changes it back", async () => {
    await Store.updateOne({ _id: "fresh-pantry" }, { baseRating: 0, baseCount: 0 });
    const review = await Review.create({ storeId: "fresh-pantry", userId: "u-noura", userName: "Noura", rating: 4, comment: "Fresh and quick." });
    assert.deepEqual(await recalculateStoreRating("fresh-pantry"), { average: 4, count: 1 });

    let res = await api.get("/api/stores/fresh-pantry").expect(200);
    assert.deepEqual(res.body.store.rating, { average: 4, count: 1 });

    await Review.updateOne({ _id: review._id }, { status: "hidden" });
    await recalculateStoreRating("fresh-pantry");
    res = await api.get("/api/stores/fresh-pantry").expect(200);
    assert.deepEqual(res.body.store.rating, { average: null, count: 0 });
  });

  test("one review per shopper per store (database rule)", async () => {
    await Review.create({ storeId: "saffron", userId: "u-noura", userName: "Noura", rating: 5, comment: "Lovely." });
    await assert.rejects(
      Review.create({ storeId: "saffron", userId: "u-noura", userName: "Noura", rating: 3, comment: "Again." }),
      (err) => err.code === 11000,
    );
  });
});

describe("GET /api/featured (FR23)", () => {
  test("shows at most 3 items per place and skips unavailable stores", async () => {
    const day = today();
    const slot = (storeId) => ({ kind: "store", storeId, location: "explore", start: day, end: addDays(day, 3) });
    await FeaturedSlot.insertMany([slot("bluesky"), slot("techhaven"), slot("voltix"), slot("pixelvault")]);
    const res = await api.get("/api/featured?location=explore").expect(200);
    assert.equal(res.body.stores.length, 3);
    assert.ok(!res.body.stores.some((s) => s.id === "pixelvault"));
    assert.equal(res.body.stores[0].id, "oasis"); // scheduled first
  });

  test("stops showing a coupon once it expires", async () => {
    await Coupon.updateOne({ _id: "c2" }, { expiresAt: addDays(today(), -1) });
    const res = await api.get("/api/featured?location=home").expect(200);
    assert.deepEqual(res.body.coupons.map((f) => f.coupon.code), ["CLOUD20"]);
  });

  test("needs a valid location", async () => {
    expectError(await api.get("/api/featured"), 400, "VALIDATION_ERROR");
    expectError(await api.get("/api/featured?location=checkout"), 400, "VALIDATION_ERROR");
  });
});

describe("Official website visits (FR08)", () => {
  const todaysActivity = (storeId) => StoreActivity.findById(`${storeId}:${today()}`).lean();

  test("checks the website and counts a referral", async () => {
    const before = (await todaysActivity("urban-nest"))?.referrals ?? 0;
    const status = await api.get("/api/stores/urban-nest/website").expect(200);
    assert.deepEqual(status.body, { storeId: "urban-nest", url: "https://urbannest.sa", host: "urbannest.sa", reachable: true });
    const res = await api.post("/api/stores/urban-nest/referrals").expect(201);
    assert.equal(res.body.recorded, true);
    assert.equal((await todaysActivity("urban-nest")).referrals, before + 1);
  });

  test("does not count a referral when the website is down", async () => {
    const status = await api.get("/api/stores/palm-pine/website").expect(200);
    assert.equal(status.body.reachable, false);
    expectError(await api.post("/api/stores/palm-pine/referrals"), 503, "WEBSITE_UNREACHABLE");
  });

  test("does not give a link for an unavailable listing", async () => {
    expectError(await api.get("/api/stores/pixelvault/website"), 404, "STORE_UNAVAILABLE");
    expectError(await api.post("/api/stores/pixelvault/referrals"), 404, "STORE_UNAVAILABLE");
  });

  test("a broken-link report is counted and the owner is notified", async () => {
    await api.post("/api/stores/urban-nest/broken-reports").expect(201);
    const store = await Store.findById("urban-nest").lean();
    assert.equal(store.brokenReports, 1);
    assert.equal((await todaysActivity("urban-nest")).brokenReports, 1);
    const note = await Notification.findOne({ userId: "u-faisal", text: "Broken link reported" }).sort({ at: -1 }).lean();
    assert.match(note.sub, /Urban Nest/);
  });
});

describe("POST /api/coupons/:id/copies", () => {
  test("counts copies of live coupons only", async () => {
    const res = await api.post("/api/coupons/c3/copies").expect(201);
    const coupon = await Coupon.findById("c3").lean();
    assert.equal(res.body.copies, coupon.copies);
    expectError(await api.post("/api/coupons/c4/copies"), 404, "COUPON_UNAVAILABLE"); // expired
    expectError(await api.post("/api/coupons/c5/copies"), 404, "COUPON_UNAVAILABLE"); // paused
    expectError(await api.post("/api/coupons/nope/copies"), 404, "COUPON_UNAVAILABLE");
  });
});

describe("Error handling", () => {
  test("unknown API routes return a JSON 404", async () => {
    expectError(await api.get("/api/does-not-exist"), 404, "ROUTE_NOT_FOUND");
  });

  test("broken JSON returns 400", async () => {
    const res = await api.post("/api/stores/urban-nest/referrals").set("Content-Type", "application/json").send("{oops");
    expectError(res, 400, "INVALID_JSON");
  });

  test("bodies that are too large return 413", async () => {
    const res = await api
      .post("/api/stores/urban-nest/referrals")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ text: "x".repeat(300_000) }));
    expectError(res, 413, "PAYLOAD_TOO_LARGE");
  });

  test("security headers are set and the API is never cached", async () => {
    const res = await api.get("/api/categories").expect(200);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["cache-control"], "no-store");
    assert.ok(!("x-powered-by" in res.headers));
  });

  test("CORS: unknown websites get no permission to read the API", async () => {
    const res = await api.get("/api/categories").set("Origin", "https://evil.example").expect(200);
    assert.ok(!("access-control-allow-origin" in res.headers));
  });
});
