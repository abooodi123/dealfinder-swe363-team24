/** Member 4 integration tests: real MongoDB, real session cookies and shared owner/public APIs. */
import "./setup.js";
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import {
  Application,
  AuditLog,
  Category,
  Coupon,
  FeaturedSlot,
  Notification,
  Review,
  Store,
  StoreActivity,
  SupportTicket,
  User,
} from "../models/index.js";
import { addDays, today } from "../utils/dates.js";

let admin;
async function login(email, password) {
  const agent = request.agent(app);
  await agent.post("/api/auth/login").send({ email, password }).expect(200);
  return agent;
}
before(async () => {
  await connectDB();
});
beforeEach(async () => {
  await seedDatabase({ log: () => {} });
  admin = await login("admin@dealfinder.app", "Admin#2026");
});
after(disconnectDB);
const validStore = (changes) => ({
  name: "Cedar Admin Store",
  websiteUrl: "https://cedar-admin.example",
  description: "Carefully made home products and gifts for every occasion.",
  categoryId: "home",
  priceLevel: 2,
  keywords: ["gifts"],
  ownerEmail: "",
  contactEmail: "",
  verified: true,
  ...changes,
});
const assertError = (res, status, code) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  if (code) assert.equal(res.body.error.code, code);
};

describe("administrator permissions and paging", () => {
  test("accepts Vercel rewrite path metadata on no-input GET endpoints", async () => {
    const overview = await admin
      .get("/api/admin/dashboard?path=admin%2Fdashboard")
      .expect(200);
    assert.equal(typeof overview.body.counts.pending, "number");
    const categories = await admin
      .get("/api/admin/categories?path=admin%2Fcategories")
      .expect(200);
    assert.ok(Array.isArray(categories.body.items));
  });
  test("every admin area denies guests, shoppers and owners", async () => {
    const shopper = await login("noura@example.com", "Shopper#2026");
    const owner = await login("faisal@example.com", "Owner#2026");
    for (const endpoint of [
      "dashboard",
      "applications",
      "stores",
      "categories",
      "reviews",
      "featured",
      "analytics",
      "support",
    ]) {
      await request(app).get(`/api/admin/${endpoint}`).expect(401);
      await shopper.get(`/api/admin/${endpoint}`).expect(403);
      await owner.get(`/api/admin/${endpoint}`).expect(403);
    }
    await owner
      .post("/api/admin/categories")
      .send({ name: "Forbidden" })
      .expect(403);
  });
  test("dashboard is live, lists paginate and search, invalid paging is 400", async () => {
    const d = await admin.get("/api/admin/dashboard").expect(200);
    assert.equal(
      d.body.counts.pending,
      await Application.countDocuments({ status: "pending" }),
    );
    const p = await admin.get("/api/admin/stores?limit=2&page=2").expect(200);
    assert.equal(p.body.items.length, 2);
    assert.ok(p.body.total > 2);
    assert.equal(p.body.page, 2);
    const s = await admin.get("/api/admin/stores?q=Urban%20Nest").expect(200);
    assert.ok(s.body.items.some((item) => item.id === "urban-nest"));
    await admin.get("/api/admin/stores?limit=1000").expect(400);
    await admin.get("/api/admin/stores/missing-record").expect(404);
    assert.ok(!JSON.stringify(d.body).includes("passwordHash"));
  });
});

describe("applications (FR17)", () => {
  test("approval is visible in the owner's application and public catalog, with audit/notification", async () => {
    await admin
      .post("/api/admin/applications/a-1047/decision")
      .send({ action: "approve" })
      .expect(200);
    await request(app).get("/api/stores/henna-house").expect(200);
    const owner = await login("layla@example.com", "Owner#2026");
    const result = await owner
      .get("/api/portal/applications/a-1047")
      .expect(200);
    assert.equal(result.body.application.status, "approved");
    assert.ok(
      await Notification.exists({ userId: "u-layla", text: /approved/ }),
    );
    assert.ok(await AuditLog.exists({ actorId: "u-mahdi", text: /APP-1047/ }));
    assertError(
      await admin
        .post("/api/admin/applications/a-1047/decision")
        .send({ action: "reject", reason: "Too late to decide twice." }),
      409,
      "APPLICATION_DECIDED",
    );
  });
  test("request changes requires feedback and is readable by the owner", async () => {
    await admin
      .post("/api/admin/applications/a-1047/decision")
      .send({ action: "request_changes", items: [] })
      .expect(400);
    const r = await admin
      .post("/api/admin/applications/a-1047/decision")
      .send({
        action: "request_changes",
        items: ["Upload a clearer certificate."],
      })
      .expect(200);
    assert.equal(r.body.application.status, "needs_changes");
    assert.equal(r.body.application.feedback[0].done, false);
    await request(app).get("/api/stores/henna-house").expect(404);
  });
  test("reject requires a reason; missing application is 404", async () => {
    await admin
      .post("/api/admin/applications/a-1047/decision")
      .send({ action: "reject", reason: "" })
      .expect(400);
    const r = await admin
      .post("/api/admin/applications/a-1047/decision")
      .send({ action: "reject", reason: "Ownership evidence is incomplete." })
      .expect(200);
    assert.equal(
      r.body.application.rejectionReason,
      "Ownership evidence is incomplete.",
    );
    await admin.get("/api/admin/applications/nonexistent").expect(404);
  });
  test("competing approvals have one winner and close the competing claim", async () => {
    const detail = await admin
      .get("/api/admin/applications/a-1044")
      .expect(200);
    assert.equal(detail.body.competitors.length, 1);
    assert.ok(!JSON.stringify(detail.body).includes("passwordHash"));
    const results = await Promise.all(
      [1044, 1045].map((n) =>
        admin
          .post(`/api/admin/applications/a-${n}/decision`)
          .send({ action: "approve" }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const decided = await Application.find({
      _id: { $in: ["a-1044", "a-1045"] },
    }).lean();
    assert.equal(decided.filter((a) => a.status === "approved").length, 1);
    assert.equal(decided.filter((a) => a.status === "rejected").length, 1);
    const store = await Store.findById("loom-linen").lean();
    assert.equal(
      store.ownerId,
      decided.find((a) => a.status === "approved").ownerId,
    );
  });
});

describe("stores (FR18-FR20)", () => {
  test("create, duplicate protection, edit and owner validation", async () => {
    await admin
      .post("/api/admin/stores")
      .send(validStore({ websiteUrl: "javascript:alert(1)" }))
      .expect(400);
    await admin
      .post("/api/admin/stores")
      .send(validStore({ categoryId: "missing" }))
      .expect(404);
    await admin
      .post("/api/admin/stores")
      .send(validStore({ ownerEmail: "noura@example.com" }))
      .expect(400);
    const r = await admin
      .post("/api/admin/stores")
      .send(validStore({}))
      .expect(201);
    const id = r.body.store.id;
    await request(app).get(`/api/stores/${id}`).expect(200);
    await admin
      .post("/api/admin/stores")
      .send(validStore({ name: "Different name" }))
      .expect(409);
    const edited = await admin
      .patch(`/api/admin/stores/${id}`)
      .send(
        validStore({
          description: "Updated store description.",
          ownerEmail: "faisal@example.com",
        }),
      )
      .expect(200);
    assert.equal(edited.body.store.ownerId, "u-faisal");
    assert.equal(
      (await admin.get(`/api/admin/stores/${id}`)).body.owner.email,
      "faisal@example.com",
    );
  });
  test("disable requires reason, hides listing/features, restore preserves owner status", async () => {
    await admin
      .post("/api/admin/stores/urban-nest/status")
      .send({ action: "disable", reason: "" })
      .expect(400);
    await admin
      .post("/api/admin/stores/urban-nest/status")
      .send({ action: "disable", reason: "Ownership dispute under review." })
      .expect(200);
    await request(app).get("/api/stores/urban-nest").expect(404);
    assert.equal(
      await FeaturedSlot.countDocuments({ storeId: "urban-nest" }),
      0,
    );
    const owner = await login("faisal@example.com", "Owner#2026");
    await owner
      .patch("/api/portal/stores/urban-nest/listing")
      .send({ listing: "active" })
      .expect(409);
    await admin
      .post("/api/admin/stores/urban-nest/status")
      .send({ action: "restore" })
      .expect(200);
    await request(app).get("/api/stores/urban-nest").expect(200);
  });
  test("delete requires exact name and cleans shared dependent records", async () => {
    await admin
      .delete("/api/admin/stores/urban-nest")
      .send({ confirmName: "wrong" })
      .expect(400);
    await admin
      .delete("/api/admin/stores/urban-nest")
      .send({ confirmName: "Urban Nest" })
      .expect(204);
    assert.equal(await Store.countDocuments({ _id: "urban-nest" }), 0);
    for (const m of [Review, Coupon, FeaturedSlot, Application, StoreActivity])
      assert.equal(await m.countDocuments({ storeId: "urban-nest" }), 0);
    assert.equal(await User.countDocuments({ favorites: "urban-nest" }), 0);
  });
});

describe("categories (FR21)", () => {
  test("case-insensitive duplicate validation, rename, hide, order and reassignment", async () => {
    await admin
      .post("/api/admin/categories")
      .send({ name: "electronics", icon: "Tag" })
      .expect(409);
    const r = await admin
      .post("/api/admin/categories")
      .send({ name: "Craft Supplies", icon: "Gift" })
      .expect(201);
    const id = r.body.category.id;
    await admin
      .patch(`/api/admin/categories/${id}`)
      .send({ name: "Handmade Crafts", hidden: true })
      .expect(200);
    const publicCats = await request(app).get("/api/categories").expect(200);
    assert.ok(!JSON.stringify(publicCats.body).includes("Handmade Crafts"));
    await admin
      .patch(`/api/admin/categories/${id}`)
      .send({ hidden: false, direction: "up" })
      .expect(200);
    const current = (await admin.get("/api/admin/categories")).body.items;
    const publicOrder = (await request(app).get("/api/categories")).body;
    assert.deepEqual(
      (Array.isArray(publicOrder)
        ? publicOrder
        : (publicOrder.items ?? publicOrder.categories)
      ).map((c) => c.id),
      current.filter((c) => !c.hidden).map((c) => c.id),
    );
    await admin.delete("/api/admin/categories/home").send({}).expect(409);
    const before = await Store.countDocuments({ categoryId: "home" });
    await admin
      .delete("/api/admin/categories/home")
      .send({ replacementId: id })
      .expect(204);
    assert.equal(await Store.countDocuments({ categoryId: "home" }), 0);
    assert.equal(await Store.countDocuments({ categoryId: id }), before);
    await admin
      .delete(`/api/admin/categories/${id}`)
      .send({ replacementId: id })
      .expect(400);
  });
});

describe("review moderation (FR22)", () => {
  test("hide/restore/delete imported reviews changes ratings exactly once", async () => {
    await Store.updateOne(
      { _id: "urban-nest" },
      { $set: { baseRating: 5, baseCount: 1 } },
    );
    await Review.deleteMany({ storeId: "urban-nest" });
    await Review.create({
      _id: "review-moderation-test",
      storeId: "urban-nest",
      userName: "Imported user",
      rating: 5,
      comment: "Imported rating for testing.",
      inBase: true,
    });
    await admin
      .post("/api/admin/reviews/review-moderation-test/moderate")
      .send({ action: "hide", reason: "" })
      .expect(400);
    const hidden = await admin
      .post("/api/admin/reviews/review-moderation-test/moderate")
      .send({ action: "hide", reason: "Advertising content." })
      .expect(200);
    assert.equal(hidden.body.rating.count, 0);
    const restored = await admin
      .post("/api/admin/reviews/review-moderation-test/moderate")
      .send({ action: "restore" })
      .expect(200);
    assert.deepEqual(restored.body.rating, { average: 5, count: 1 });
    await admin
      .post("/api/admin/reviews/review-moderation-test/moderate")
      .send({ action: "delete" })
      .expect(400);
    const removed = await admin
      .post("/api/admin/reviews/review-moderation-test/moderate")
      .send({ action: "delete", confirm: true })
      .expect(200);
    assert.equal(removed.body.rating.count, 0);
  });
  test("keep clears reports without hiding the review", async () => {
    const review = await Review.findOne({
      "flags.0": { $exists: true },
      status: "visible",
    }).lean();
    await admin
      .post(`/api/admin/reviews/${review._id}/moderate`)
      .send({ action: "keep" })
      .expect(200);
    const saved = await Review.findById(review._id).lean();
    assert.equal(saved.flags.length, 0);
    assert.equal(saved.status, "visible");
  });
});

describe("featured content (FR23)", () => {
  test("three places, overlapping duplicate check and immediate end", async () => {
    await FeaturedSlot.deleteMany({});
    const stores = await Store.find({
      approval: "approved",
      listing: "active",
      disabled: false,
      verified: true,
    })
      .limit(4)
      .lean();
    const input = (i) => ({
      kind: "store",
      location: "home",
      storeId: stores[i]._id,
      start: today(),
      end: addDays(today(), 3),
    });
    const created = await admin
      .post("/api/admin/featured")
      .send(input(0))
      .expect(201);
    await admin.post("/api/admin/featured").send(input(0)).expect(409);
    await admin.post("/api/admin/featured").send(input(1)).expect(201);
    await admin.post("/api/admin/featured").send(input(2)).expect(201);
    assertError(
      await admin.post("/api/admin/featured").send(input(3)),
      409,
      "FEATURE_CAPACITY",
    );
    await admin
      .post(`/api/admin/featured/${created.body.slot.id}/action`)
      .send({ action: "end" })
      .expect(204);
    await admin.post("/api/admin/featured").send(input(3)).expect(201);
  });
  test("rejects past/invalid/long dates, inactive stores and expired coupons", async () => {
    const base = {
      kind: "store",
      location: "explore",
      storeId: "urban-nest",
      start: today(),
      end: addDays(today(), 2),
    };
    await admin
      .post("/api/admin/featured")
      .send({ ...base, start: addDays(today(), -1) })
      .expect(400);
    await admin
      .post("/api/admin/featured")
      .send({ ...base, start: "2026-02-31" })
      .expect(400);
    await admin
      .post("/api/admin/featured")
      .send({ ...base, end: addDays(today(), 90) })
      .expect(400);
    await admin
      .post("/api/admin/featured")
      .send({ ...base, storeId: "henna-house" })
      .expect(409);
    const expired = await Coupon.findOne({
      storeId: "urban-nest",
      expiresAt: { $lt: today() },
    }).lean();
    await admin
      .post("/api/admin/featured")
      .send({ ...base, kind: "coupon", couponId: expired._id })
      .expect(409);
    await admin.get("/api/admin/featured/options").expect(200);
  });
});

describe("analytics (FR24)", () => {
  test("totals/daily rows and CSV follow the same category/date filters", async () => {
    await StoreActivity.deleteMany({});
    await StoreActivity.create([
      {
        _id: `urban-nest:${today()}`,
        storeId: "urban-nest",
        day: today(),
        referrals: 7,
        couponCopies: 2,
      },
      {
        _id: `cloudnexus:${today()}`,
        storeId: "cloudnexus",
        day: today(),
        referrals: 11,
        couponCopies: 4,
      },
    ]);
    const suffix = `from=${today()}&to=${today()}&categoryId=home`;
    const r = await admin.get(`/api/admin/analytics?${suffix}`).expect(200);
    assert.equal(r.body.totals.visits, 7);
    assert.equal(r.body.totals.couponCopies, 2);
    assert.equal(r.body.points[0].visits, 7);
    const csv = await admin
      .get(`/api/admin/analytics.csv?${suffix}`)
      .expect(200);
    assert.ok(csv.text.startsWith("Store,Category,Visits,Coupon copies"));
    assert.ok(csv.text.includes('"Urban Nest"'));
    assert.ok(!csv.text.includes("CloudNexus Hosting"));
    assert.match(csv.headers["content-disposition"], /attachment/);
  });
  test("rejects backwards, future, invalid and incomplete custom ranges", async () => {
    for (const q of [
      `from=${today()}&to=${addDays(today(), -1)}`,
      `to=${addDays(today(), 1)}&from=${today()}`,
      "from=2026-02-31&to=2026-03-01",
      `from=${today()}`,
    ])
      await admin.get(`/api/admin/analytics?${q}`).expect(400);
    await admin.get("/api/admin/analytics?storeId=missing-record").expect(404);
  });
});

describe("support (FR16)", () => {
  test("reading clears unread, reply is visible to owner, close/reopen and notifications persist", async () => {
    await admin.get("/api/admin/support/t-2201").expect(200);
    assert.equal(
      (await SupportTicket.findById("t-2201").lean()).adminUnread,
      false,
    );
    await admin
      .post("/api/admin/support/t-2201/messages")
      .send({ text: "" })
      .expect(400);
    await admin
      .post("/api/admin/support/t-2201/messages")
      .send({ text: "Please upload the corrected ownership evidence." })
      .expect(200);
    const owner = await login("faisal@example.com", "Owner#2026");
    const reply = await owner.get("/api/portal/support/t-2201").expect(200);
    assert.equal(reply.body.ticket.messages.at(-1).from, "admin");
    assert.equal(reply.body.ticket.status, "answered");
    await admin
      .patch("/api/admin/support/t-2201/status")
      .send({ status: "closed" })
      .expect(200);
    await admin
      .patch("/api/admin/support/t-2201/status")
      .send({ status: "open" })
      .expect(200);
    assert.ok(
      await Notification.exists({
        userId: "u-faisal",
        link: "/portal/support/t-2201",
      }),
    );
    await admin.get("/api/admin/support/missing-record").expect(404);
  });
});
