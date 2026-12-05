/**
 * API tests for profile settings (Member 2, FR01): details, email, password, delete account.
 * Run with a local MongoDB: npm run db:up && npm run test:api
 */
import "./setup.js";
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { Review, Session, User } from "../models/index.js";

const api = request(app);
const SHOPPER = { email: "noura@example.com", password: "Shopper#2026" };
const OWNER = { email: "faisal@example.com", password: "Owner#2026" };

before(() => connectDB());
beforeEach(() => seedDatabase({ log: () => {} }));
after(() => disconnectDB());

function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error.code, code);
  return res.body.error;
}

async function loginAs(credentials) {
  const agent = request.agent(app);
  assert.equal((await agent.post("/api/auth/login").send(credentials)).status, 200);
  return agent;
}

test("every profile route needs a login (401)", async () => {
  expectError(await api.patch("/api/me").send({ name: "X Y" }), 401, "UNAUTHENTICATED");
  expectError(await api.put("/api/me/email").send({}), 401, "UNAUTHENTICATED");
  expectError(await api.put("/api/me/password").send({}), 401, "UNAUTHENTICATED");
  expectError(await api.delete("/api/me").send({}), 401, "UNAUTHENTICATED");
});

describe("PATCH /api/me", () => {
  test("changes the name", async () => {
    const agent = await loginAs(SHOPPER);
    const res = await agent.patch("/api/me").send({ name: "Noura D." });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.name, "Noura D.");
  });

  test("owners can change business name and phone; shoppers cannot", async () => {
    const owner = await loginAs(OWNER);
    const res = await owner.patch("/api/me").send({ businessName: "Urban Nest Co", phone: "+966 55 000 1111" });
    assert.equal(res.body.user.businessName, "Urban Nest Co");
    const shopper = await loginAs(SHOPPER);
    const res2 = await shopper.patch("/api/me").send({ businessName: "Not Mine" });
    assert.equal(res2.body.user.businessName, undefined);
  });

  test("400 for an empty body or invalid values", async () => {
    const agent = await loginAs(OWNER);
    expectError(await agent.patch("/api/me").send({}), 400, "VALIDATION_ERROR");
    expectError(await agent.patch("/api/me").send({ name: "N", phone: "12" }), 400, "VALIDATION_ERROR");
  });
});

describe("PUT /api/me/email", () => {
  test("changes the email after the password is confirmed", async () => {
    const agent = await loginAs(SHOPPER);
    const res = await agent.put("/api/me/email").send({ email: "Noura.New@example.com", password: SHOPPER.password });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, "noura.new@example.com");
    assert.equal((await api.post("/api/auth/login").send({ ...SHOPPER, email: "noura.new@example.com" })).status, 200);
  });

  test("400 for a wrong password, 409 for an email in use", async () => {
    const agent = await loginAs(SHOPPER);
    expectError(await agent.put("/api/me/email").send({ email: "x@example.com", password: "Wrong#2026" }), 400, "WRONG_PASSWORD");
    expectError(await agent.put("/api/me/email").send({ email: OWNER.email, password: SHOPPER.password }), 409, "EMAIL_TAKEN");
  });
});

describe("PUT /api/me/password", () => {
  test("changes the password and logs out other browsers, not this one", async () => {
    const other = await loginAs(SHOPPER);
    const agent = await loginAs(SHOPPER);
    const res = await agent.put("/api/me/password").send({ currentPassword: SHOPPER.password, newPassword: "Fresh#Pass2027" });
    assert.equal(res.status, 204);
    assert.equal((await agent.get("/api/me")).status, 200);
    expectError(await other.get("/api/me"), 401, "UNAUTHENTICATED");
    assert.equal((await api.post("/api/auth/login").send({ ...SHOPPER, password: "Fresh#Pass2027" })).status, 200);
  });

  test("400 for a wrong current password or a weak new one", async () => {
    const agent = await loginAs(SHOPPER);
    expectError(await agent.put("/api/me/password").send({ currentPassword: "Wrong#2026", newPassword: "Fresh#Pass2027" }), 400, "WRONG_PASSWORD");
    expectError(await agent.put("/api/me/password").send({ currentPassword: SHOPPER.password, newPassword: "weak" }), 400, "VALIDATION_ERROR");
  });
});

describe("DELETE /api/me", () => {
  test("deletes the account, keeps reviews as Former member and ends sessions", async () => {
    const agent = await loginAs(SHOPPER);
    const { id } = (await agent.get("/api/me")).body.user;
    const review = await Review.create({ storeId: "urban-nest", userId: id, userName: "Noura", rating: 5, comment: "Great store." });

    expectError(await agent.delete("/api/me").send({ password: "Wrong#2026" }), 400, "WRONG_PASSWORD");
    assert.equal((await agent.delete("/api/me").send({ password: SHOPPER.password })).status, 204);

    assert.equal(await User.exists({ _id: id }), null);
    assert.equal(await Session.countDocuments({ userId: id }), 0);
    const kept = await Review.findById(review._id).lean();
    assert.equal(kept.userId, null);
    assert.equal(kept.userName, "Former member");
    expectError(await agent.get("/api/me"), 401, "UNAUTHENTICATED");
  });

  test("409 for an owner with a live store, 403 for administrators", async () => {
    expectError(await (await loginAs(OWNER)).delete("/api/me").send({ password: OWNER.password }), 409, "OWNER_HAS_STORES");
    const admin = await loginAs({ email: "admin@dealfinder.app", password: "Admin#2026" });
    expectError(await admin.delete("/api/me").send({ password: "Admin#2026" }), 403, "FORBIDDEN");
  });
});
