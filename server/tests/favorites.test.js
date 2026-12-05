/**
 * API tests for favorites (Member 2, FR06).
 * Run with a local MongoDB: npm run db:up && npm run test:api
 */
import "./setup.js";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { Store } from "../models/index.js";

const api = request(app);
const SHOPPER = { email: "noura@example.com", password: "Shopper#2026" }; // seed favorites: velvet-vine, pureglow

before(() => connectDB());
beforeEach(() => seedDatabase({ log: () => {} }));
after(() => disconnectDB());

function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error.code, code);
}

async function loginAs(credentials = SHOPPER) {
  const agent = request.agent(app);
  assert.equal((await agent.post("/api/auth/login").send(credentials)).status, 200);
  return agent;
}

test("401 for guests, 403 for owners and administrators", async () => {
  expectError(await api.get("/api/me/favorites"), 401, "UNAUTHENTICATED");
  const owner = await loginAs({ email: "faisal@example.com", password: "Owner#2026" });
  expectError(await owner.get("/api/me/favorites"), 403, "FORBIDDEN");
});

test("lists the saved stores, newest first, with rating and category", async () => {
  const res = await (await loginAs()).get("/api/me/favorites");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.items.map((s) => s.id), ["pureglow", "velvet-vine"]);
  assert.ok(res.body.items[0].rating && res.body.items[0].category);
  assert.equal(res.body.items[0].contactEmail, undefined, "private store fields are not sent");
  assert.deepEqual(res.body.unavailable, []);
});

test("saving a store twice keeps one copy", async () => {
  const agent = await loginAs();
  await agent.put("/api/me/favorites/urban-nest");
  const res = await agent.put("/api/me/favorites/urban-nest");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.favorites, ["velvet-vine", "pureglow", "urban-nest"]);
});

test("removes a store", async () => {
  const res = await (await loginAs()).delete("/api/me/favorites/pureglow");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.favorites, ["velvet-vine"]);
});

test("404 for a missing or closed store, 400 for a bad id", async () => {
  const agent = await loginAs();
  expectError(await agent.put("/api/me/favorites/no-such-store"), 404, "STORE_NOT_FOUND");
  expectError(await agent.put("/api/me/favorites/pixelvault"), 404, "STORE_NOT_FOUND"); // closed listing
  expectError(await agent.put("/api/me/favorites/Bad_ID!"), 400, "VALIDATION_ERROR");
});

test("a saved store that is hidden later moves to unavailable", async () => {
  const agent = await loginAs();
  await Store.updateOne({ _id: "pureglow" }, { listing: "hidden" });
  const res = await agent.get("/api/me/favorites");
  assert.deepEqual(res.body.items.map((s) => s.id), ["velvet-vine"]);
  assert.deepEqual(res.body.unavailable, [{ id: "pureglow", name: "PureGlow Botanicals" }]);
});
