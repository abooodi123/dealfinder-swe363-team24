/**
 * API tests for reviews (Member 2, FR07) and review reports (FR22).
 * Run with a local MongoDB: npm run db:up && npm run test:api
 */
import "./setup.js";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { seedDatabase } from "../seed/seedDatabase.js";
import { Review, Store } from "../models/index.js";

const api = request(app);
const SHOPPER = { email: "noura@example.com", password: "Shopper#2026" };
const OWNER = { email: "faisal@example.com", password: "Owner#2026" };
const GOOD = { rating: 5, comment: "Fast delivery and the lamp looks great." };

before(() => connectDB());
beforeEach(() => seedDatabase({ log: () => {} }));
after(() => disconnectDB());

function expectError(res, status, code) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  assert.equal(res.body.error.code, code);
  return res.body.error;
}

async function loginAs(credentials = SHOPPER) {
  const agent = request.agent(app);
  assert.equal((await agent.post("/api/auth/login").send(credentials)).status, 200);
  return agent;
}

const storeRating = async (id) => (await Store.findById(id).lean()).ratingCount;

test("only shoppers can write reviews", async () => {
  expectError(await api.post("/api/stores/urban-nest/reviews").send(GOOD), 401, "UNAUTHENTICATED");
  expectError(await (await loginAs(OWNER)).post("/api/stores/urban-nest/reviews").send(GOOD), 403, "FORBIDDEN");
});

test("writing a review saves it and updates the store rating", async () => {
  const before = await storeRating("urban-nest");
  const res = await (await loginAs()).post("/api/stores/urban-nest/reviews").send(GOOD);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.review.userName, "Noura Al-Dosari");
  assert.equal(res.body.review.status, "visible");
  assert.equal(res.body.rating.count, before + 1);
  assert.equal(await storeRating("urban-nest"), before + 1);
});

test("one review per shopper per store (409)", async () => {
  const agent = await loginAs();
  await agent.post("/api/stores/urban-nest/reviews").send(GOOD);
  expectError(await agent.post("/api/stores/urban-nest/reviews").send(GOOD), 409, "REVIEW_EXISTS");
});

test("400 for a bad rating, short text or contact details; 404 for a closed store", async () => {
  const agent = await loginAs();
  expectError(await agent.post("/api/stores/urban-nest/reviews").send({ rating: 6, comment: "short" }), 400, "VALIDATION_ERROR");
  const err = expectError(await agent.post("/api/stores/urban-nest/reviews").send({ rating: 4, comment: "Call me on +966 50 123 4567" }), 400, "VALIDATION_ERROR");
  assert.equal(err.details[0].field, "comment");
  expectError(await agent.post("/api/stores/pixelvault/reviews").send(GOOD), 404, "STORE_NOT_FOUND");
});

test("the author can read, edit and delete their review", async () => {
  const agent = await loginAs();
  const { body } = await agent.post("/api/stores/urban-nest/reviews").send(GOOD);
  const id = body.review.id;

  const mine = await agent.get("/api/stores/urban-nest/reviews/mine");
  assert.equal(mine.body.review.id, id);

  const edited = await agent.patch(`/api/reviews/${id}`).send({ rating: 2 });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.review.rating, 2);
  assert.equal(edited.body.review.comment, GOOD.comment);

  const count = await storeRating("urban-nest");
  assert.equal((await agent.delete(`/api/reviews/${id}`)).status, 204);
  assert.equal(await storeRating("urban-nest"), count - 1);
  assert.equal((await agent.get("/api/stores/urban-nest/reviews/mine")).body.review, null);
});

test("nobody else can edit or delete a review (404)", async () => {
  const seedReview = await Review.findOne({ storeId: "urban-nest" }).lean();
  const agent = await loginAs();
  expectError(await agent.patch(`/api/reviews/${seedReview._id}`).send({ rating: 1 }), 404, "REVIEW_NOT_FOUND");
  expectError(await agent.delete(`/api/reviews/${seedReview._id}`), 404, "REVIEW_NOT_FOUND");
});

test("reporting a review: once per user, not your own, Other needs a note", async () => {
  // Select a fixture this owner has not reported; MongoDB does not promise findOne order.
  const seedReview = await Review.findOne({ storeId: "urban-nest", "flags.by": { $ne: "u-faisal" } }).lean();
  const owner = await loginAs(OWNER);
  const url = `/api/reviews/${seedReview._id}/reports`;

  expectError(await api.post(url).send({ reason: "Spam or fake" }), 401, "UNAUTHENTICATED");
  expectError(await owner.post(url).send({ reason: "Other" }), 400, "VALIDATION_ERROR");
  assert.equal((await owner.post(url).send({ reason: "Spam or fake" })).status, 201);
  expectError(await owner.post(url).send({ reason: "Spam or fake" }), 409, "ALREADY_REPORTED");
  const saved = await Review.findById(seedReview._id).lean();
  assert.ok(saved.flags.some((f) => f.by === "u-faisal" && f.reason === "Spam or fake"));

  const shopper = await loginAs();
  const { body } = await shopper.post("/api/stores/urban-nest/reviews").send(GOOD);
  expectError(await shopper.post(`/api/reviews/${body.review.id}/reports`).send({ reason: "Spam or fake" }), 403, "FORBIDDEN");
  expectError(await shopper.post("/api/reviews/no-such-review/reports").send({ reason: "Spam or fake" }), 404, "REVIEW_NOT_FOUND");
});
