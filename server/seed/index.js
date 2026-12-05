/**
 * Loads the demo data into MongoDB, replacing what is there.
 *
 *   npm run seed            the database in MONGODB_URI (.env)
 *   npm run seed -- --yes   required when MONGODB_URI is not on this computer (e.g. MongoDB Atlas)
 *
 * Demo accounts are listed in README.md.
 */
import { DEMO_ACCOUNTS } from "../../src/lib/seed.ts";
import { connectDB, disconnectDB } from "../config/db.js";
import { env } from "../config/env.js";
import { seedDatabase } from "./seedDatabase.js";

/** Host and database name only, never the password. */
function describeTarget(uri) {
  try {
    const u = new URL(uri);
    return {
      host: u.hostname,
      db: u.pathname.replace("/", "") || "(default)",
      local: ["127.0.0.1", "localhost", "::1"].includes(u.hostname),
    };
  } catch {
    return { host: "(unknown)", db: "(unknown)", local: false };
  }
}

const target = describeTarget(env.MONGODB_URI);
if (!env.MONGODB_URI) {
  console.error("[seed] MONGODB_URI is not set. Copy .env.example to .env first.");
  process.exit(1);
}
if (!target.local && !process.argv.includes("--yes")) {
  console.error(`[seed] This will DELETE all DealFinder data in database "${target.db}" on ${target.host}.`);
  console.error("[seed] To continue, run:  npm run seed -- --yes");
  process.exit(1);
}

try {
  await connectDB();
  console.log(`[seed] Seeding database "${target.db}" on ${target.host} ...`);
  await seedDatabase();
  console.log("[seed] Done. Demo accounts (passwords in README.md):");
  for (const a of Object.values(DEMO_ACCOUNTS)) console.log(`        ${a.label.padEnd(13)} ${a.email}`);
} catch (error) {
  console.error("[seed] Failed:", error.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
