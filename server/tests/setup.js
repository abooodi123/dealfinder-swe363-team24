/**
 * Test environment. Import this FIRST in every test file:
 *   import "./setup.js";
 *
 * Tests use their own database ("dealfinder_test" on the local MongoDB by default),
 * which is wiped and re-seeded, so your development data is never touched.
 * Set TEST_MONGODB_URI to use another local database.
 */
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/dealfinder_test";

const host = new URL(process.env.MONGODB_URI).hostname;
if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
  throw new Error(`Refusing to run tests against a non-local database (${host}). Tests delete all data.`);
}
