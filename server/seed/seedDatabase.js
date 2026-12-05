/**
 * Replaces the DealFinder collections with the demo data.
 * Used by `npm run seed` (seed/index.js) and by the API tests.
 *
 * The data comes from src/lib/seed.ts, the same fictional stores, people and
 * reviews the front-end prototype used, so the screens look the same.
 * Passwords are hashed before saving.
 */
import { createSeed } from "../../src/lib/seed.ts";
import {
  AccountToken,
  Application,
  AuditLog,
  Category,
  Counter,
  Coupon,
  FeaturedSlot,
  Notification,
  Review,
  Session,
  Store,
  StoreActivity,
  SupportTicket,
  User,
  activityId,
} from "../models/index.js";
import { hashPassword } from "../utils/password.js";
import { recalculateAllRatings } from "../services/rating.service.js";

const ALL_MODELS = [User, Session, AccountToken, Category, Store, Review, Coupon, FeaturedSlot, Application, SupportTicket, Notification, AuditLog, StoreActivity, Counter];

/** Copies a front-end record into a MongoDB document: `id` becomes `_id`. */
const withId = ({ id, ...rest }) => ({ _id: id, ...rest });

export async function seedDatabase({ now = Date.now(), log = console.log } = {}) {
  const data = createSeed(now);

  for (const model of ALL_MODELS) await model.deleteMany({});
  for (const model of ALL_MODELS) await model.syncIndexes();

  // Hash each distinct password once (several demo users share a password).
  const hashes = new Map();
  for (const u of data.users) if (!hashes.has(u.password)) hashes.set(u.password, await hashPassword(u.password));

  await User.insertMany(
    data.users.map(({ password, ...u }) => ({ ...withId(u), passwordHash: hashes.get(password) })),
  );
  await Category.insertMany(data.categories.map((c, i) => ({ ...withId(c), createdAt: new Date(now - (100 - i) * 1000) })));
  await Store.insertMany(data.stores.map(withId));
  await Review.insertMany(data.reviews.map(withId));
  await Coupon.insertMany(data.coupons.map(withId));
  await FeaturedSlot.insertMany(data.featured.map(withId));
  await Application.insertMany(data.applications.map(withId));
  await SupportTicket.insertMany(data.tickets.map(withId));
  await Notification.insertMany(data.notifications.map(withId));
  await AuditLog.insertMany(data.log.map((entry) => ({ ...entry })));

  const activity = [];
  for (const [storeId, days] of Object.entries(data.clicks)) {
    for (const [day, referrals] of Object.entries(days)) {
      activity.push({ _id: activityId(storeId, day), storeId, day, referrals, couponCopies: 0, brokenReports: 0 });
    }
  }
  await StoreActivity.insertMany(activity);
  await Counter.create({ _id: "seq", value: data.seq });

  const rated = await recalculateAllRatings();

  const counts = {
    users: data.users.length,
    categories: data.categories.length,
    stores: data.stores.length,
    reviews: data.reviews.length,
    coupons: data.coupons.length,
    featured: data.featured.length,
    applications: data.applications.length,
    tickets: data.tickets.length,
    notifications: data.notifications.length,
    activityDays: activity.length,
    ratingsCalculated: rated,
  };
  log("[seed] Inserted:", counts);
  return counts;
}
