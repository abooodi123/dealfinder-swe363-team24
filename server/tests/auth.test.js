/**
 * API tests for accounts (Member 2): register, log in, log out, sessions and /me.
 * Run with a local MongoDB: npm run db:up && npm run test:api
 */
import "./setup.js";
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { AccountToken, Session, User } from "../models/index.js";

const api = request(app);
const SHOPPER = { email: "noura@example.com", password: "Shopper#2026" };
const NEW_USER = { name: "Sara Ali", email: "Sara@Example.com", password: "Strong#Pass1", acceptTerms: true };

before(() => connectDB());
beforeEach(() => seedDatabase({ log: () => {} }));
after(() => disconnectDB());

function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error.code, code);
  return res.body.error;
}

/** A Supertest agent that keeps the session cookie. */
async function loginAs(credentials = SHOPPER) {
  const agent = request.agent(app);
  assert.equal((await agent.post("/api/auth/login").send(credentials)).status, 200);
  return agent;
}

describe("POST /api/auth/register", () => {
  test("creates an inactive shopper with a hashed password", async () => {
    const res = await api.post("/api/auth/register").send(NEW_USER);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.user.email, "sara@example.com");
    assert.equal(res.body.user.role, "shopper");
    assert.equal(res.body.user.activated, false);
    assert.equal(res.body.user.passwordHash, undefined);
    assert.match(res.body.activationLink, /^\/activate\?token=/);
    const saved = await User.findOne({ email: "sara@example.com" }).select("+passwordHash");
    assert.notEqual(saved.passwordHash, NEW_USER.password);
  });

  test("creates a store owner with business name and phone (FR09)", async () => {
    const res = await api
      .post("/api/auth/register")
      .send({ ...NEW_USER, role: "owner", businessName: "Sara Gifts", phone: "+966 50 123 4567" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.user.businessName, "Sara Gifts");
  });

  test("400 for invalid fields", async () => {
    const err = expectError(
      await api.post("/api/auth/register").send({ name: "S", email: "nope", password: "weak", acceptTerms: false }),
      400,
      "VALIDATION_ERROR",
    );
    const fields = err.details.map((d) => d.field);
    for (const f of ["name", "email", "password", "acceptTerms"]) assert.ok(fields.includes(f), f);
  });

  test("400 when an owner has no business name or phone", async () => {
    const err = expectError(await api.post("/api/auth/register").send({ ...NEW_USER, role: "owner" }), 400, "VALIDATION_ERROR");
    assert.deepEqual(err.details.map((d) => d.field).sort(), ["businessName", "phone"]);
  });

  test("400 for role admin", async () => {
    expectError(await api.post("/api/auth/register").send({ ...NEW_USER, role: "admin" }), 400, "VALIDATION_ERROR");
  });

  test("409 when the email is already used", async () => {
    expectError(await api.post("/api/auth/register").send({ ...NEW_USER, email: "NOURA@example.com" }), 409, "EMAIL_TAKEN");
  });
});

describe("POST /api/auth/login", () => {
  test("sets an httpOnly session cookie; only the token's hash is stored", async () => {
    const res = await api.post("/api/auth/login").send(SHOPPER);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, SHOPPER.email);
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("df_session="));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    const token = cookie.split(";")[0].split("=")[1];
    assert.equal(await Session.countDocuments({ _id: token }), 0);
    assert.equal(await Session.countDocuments({ userId: res.body.user.id }), 1);
  });

  test("401 with the same message for a wrong password and an unknown email", async () => {
    const a = expectError(await api.post("/api/auth/login").send({ ...SHOPPER, password: "Wrong#2026" }), 401, "INVALID_CREDENTIALS");
    const b = expectError(await api.post("/api/auth/login").send({ email: "x@example.com", password: "Wrong#2026" }), 401, "INVALID_CREDENTIALS");
    assert.equal(a.message, b.message);
  });

  test("403 for inactive and suspended accounts", async () => {
    const err = expectError(await api.post("/api/auth/login").send({ email: "pending@example.com", password: "Shopper#2026" }), 403, "ACCOUNT_NOT_ACTIVATED");
    assert.match(err.details.activationLink, /^\/activate\?token=/);
    expectError(await api.post("/api/auth/login").send({ email: "blocked@example.com", password: "Shopper#2026" }), 403, "ACCOUNT_SUSPENDED");
  });

  test("400 for missing fields or MongoDB operators", async () => {
    expectError(await api.post("/api/auth/login").send({}), 400, "VALIDATION_ERROR");
    expectError(await api.post("/api/auth/login").send({ email: { $ne: null }, password: { $ne: null } }), 400, "VALIDATION_ERROR");
  });
});

describe("Sessions, /me and logout", () => {
  test("GET /api/me: 401 for guests, the user when logged in", async () => {
    expectError(await api.get("/api/me"), 401, "UNAUTHENTICATED");
    const res = await (await loginAs()).get("/api/me");
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, SHOPPER.email);
  });

  test("an unknown cookie is treated as a guest", async () => {
    expectError(await api.get("/api/me").set("Cookie", "df_session=made-up"), 401, "UNAUTHENTICATED");
  });

  test("an expired session does not work", async () => {
    const agent = await loginAs();
    await Session.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expectError(await agent.get("/api/me"), 401, "UNAUTHENTICATED");
  });

  test("a suspended user is logged out on the next request", async () => {
    const agent = await loginAs();
    await User.updateOne({ email: SHOPPER.email }, { suspended: true });
    expectError(await agent.get("/api/me"), 401, "UNAUTHENTICATED");
  });

  test("logout deletes the session", async () => {
    const agent = await loginAs();
    assert.equal((await agent.post("/api/auth/logout")).status, 204);
    assert.equal(await Session.countDocuments(), 0);
    expectError(await agent.get("/api/me"), 401, "UNAUTHENTICATED");
  });
});

/** The token part of "/activate?token=abc". */
const tokenOf = (link) => link.split("token=")[1];

describe("Activation and password reset links", () => {
  test("the activation link works once, then the user can log in", async () => {
    const { body } = await api.post("/api/auth/register").send(NEW_USER);
    const token = tokenOf(body.activationLink);
    assert.equal((await api.post("/api/auth/activate").send({ token })).status, 204);
    assert.equal((await api.post("/api/auth/login").send(NEW_USER)).status, 200);
    expectError(await api.post("/api/auth/activate").send({ token }), 400, "INVALID_TOKEN");
  });

  test("an expired or unknown link is rejected", async () => {
    const { body } = await api.post("/api/auth/register").send(NEW_USER);
    await AccountToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expectError(await api.post("/api/auth/activate").send({ token: tokenOf(body.activationLink) }), 400, "INVALID_TOKEN");
    expectError(await api.post("/api/auth/activate").send({ token: "x".repeat(43) }), 400, "INVALID_TOKEN");
  });

  test("forgot password gives no link for an unknown email", async () => {
    const res = await api.post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
    assert.equal(res.status, 200);
    assert.equal(res.body.resetLink, null);
  });

  test("reset sets the new password and logs out every session", async () => {
    const agent = await loginAs();
    const { body } = await api.post("/api/auth/forgot-password").send({ email: SHOPPER.email });
    const token = tokenOf(body.resetLink);
    expectError(await api.post("/api/auth/reset-password").send({ token, password: "weak" }), 400, "VALIDATION_ERROR");
    assert.equal((await api.post("/api/auth/reset-password").send({ token, password: "Brand#New2027" })).status, 204);
    expectError(await agent.get("/api/me"), 401, "UNAUTHENTICATED");
    expectError(await api.post("/api/auth/login").send(SHOPPER), 401, "INVALID_CREDENTIALS");
    assert.equal((await api.post("/api/auth/login").send({ ...SHOPPER, password: "Brand#New2027" })).status, 200);
  });

  test("an activation link cannot reset a password", async () => {
    const { body } = await api.post("/api/auth/register").send(NEW_USER);
    const res = await api.post("/api/auth/reset-password").send({ token: tokenOf(body.activationLink), password: "Brand#New2027" });
    expectError(res, 400, "INVALID_TOKEN");
  });
});
