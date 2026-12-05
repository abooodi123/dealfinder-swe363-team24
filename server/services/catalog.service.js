/**
 * Public catalog queries: categories, store search, store details, featured content
 * and the Home page summary. Owner: Member 1 (FR02-FR05, FR23 display).
 *
 * Phase 3 rules applied here:
 *   - Shoppers only see active, approved listings that an administrator has not disabled.
 *   - Hidden reviews are excluded, and ratings use visible ratings only.
 *   - Only active coupons that have not expired are shown.
 *   - Stores without ratings are always listed last when sorting by rating.
 *   - Each featured place shows at most 3 items per day.
 */
import {
  Category,
  Coupon,
  FEATURED_PLACE_CAPACITY,
  FeaturedSlot,
  PUBLIC_STORE_FILTER,
  Review,
  Store,
  isPublicStore,
} from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { today } from "../utils/dates.js";
import { toClient } from "../utils/toClient.js";

/* ------------------------------------------------------------------ */
/* Shapes sent to the browser                                           */
/* ------------------------------------------------------------------ */

/** Store fields that stay on the server (owner/admin data and internal counters). */
const PRIVATE_STORE_FIELDS = ["brokenReports", "disabledReason", "contactEmail", "websiteDown", "baseRating", "baseCount", "rated"];

/**
 * A store as shown in lists and on its page:
 * the public fields + { rating: { average, count }, category: { id, name, icon }, featured }.
 */
export function storeSummary(store, categoriesById, featuredIds) {
  const out = toClient(store);
  for (const f of PRIVATE_STORE_FIELDS) delete out[f];
  delete out.ratingAverage;
  delete out.ratingCount;
  const category = categoriesById.get(store.categoryId);
  out.rating = { average: store.ratingAverage ?? null, count: store.ratingCount ?? 0 };
  out.category = category ? { id: category._id, name: category.name, icon: category.icon } : null;
  out.featured = featuredIds.has(store._id);
  return out;
}

/** A review as shown in public: moderation flags and notes are removed. */
function publicReview(review) {
  const out = toClient(review);
  delete out.flags;
  delete out.modNote;
  return out;
}

/** A coupon as shown in public. */
function publicCoupon(coupon) {
  return toClient(coupon);
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                        */
/* ------------------------------------------------------------------ */

/** Active and not past its last valid day (FR05, FR14). */
export const isCouponLive = (coupon, day = today()) => Boolean(coupon?.active) && coupon.expiresAt >= day;

async function categoryMap() {
  const categories = await Category.find({}).lean();
  return new Map(categories.map((c) => [c._id, c]));
}

/** Featured slots running today for a place, oldest scheduled first (capacity: 3 per place). */
async function runningSlots(day, filter = {}) {
  return FeaturedSlot.find({ ...filter, start: { $lte: day }, end: { $gte: day } })
    .sort({ start: 1, createdAt: 1 })
    .lean();
}

/** Ids of stores featured anywhere today (for the FEATURED badge). */
async function featuredStoreIds(day = today()) {
  const slots = await runningSlots(day, { kind: "store" });
  return new Set(slots.map((s) => s.storeId));
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function editDistance(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/* ------------------------------------------------------------------ */
/* Categories                                                           */
/* ------------------------------------------------------------------ */

/** Categories shoppers can see, each with its number of public stores. */
export async function listCategories() {
  const [categories, counts] = await Promise.all([
    Category.find({ hidden: false }).sort({ order: 1, createdAt: 1, name: 1 }).lean(),
    Store.aggregate([{ $match: PUBLIC_STORE_FILTER }, { $group: { _id: "$categoryId", count: { $sum: 1 } } }]),
  ]);
  const countById = new Map(counts.map((c) => [c._id, c.count]));
  return categories.map((c) => ({ ...toClient(c), storeCount: countById.get(c._id) ?? 0 }));
}

/* ------------------------------------------------------------------ */
/* Store search (FR02, FR03, FR04)                                      */
/* ------------------------------------------------------------------ */

const SORTS = {
  // `rated: -1` keeps stores without ratings last in every order (FR04).
  "rating-desc": { rated: -1, ratingAverage: -1, ratingCount: -1, name: 1 },
  "rating-asc": { rated: -1, ratingAverage: 1, ratingCount: -1, name: 1 },
  reviews: { rated: -1, ratingCount: -1, ratingAverage: -1, name: 1 },
};

/**
 * Every word of the search must appear in the store's name, description,
 * keywords or category name (partial words count: "skin" finds "skincare").
 */
function searchConditions(q, categories) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  return words.map((word) => {
    const re = new RegExp(escapeRegex(word), "i");
    const categoryIds = categories.filter((c) => re.test(c.name)).map((c) => c._id);
    const or = [{ name: re }, { description: re }, { keywords: re }];
    if (categoryIds.length) or.push({ categoryId: { $in: categoryIds } });
    return { $or: or };
  });
}

/**
 * @param {{ q?: string, category?: string, price?: number, verified?: boolean,
 *           sort: keyof typeof SORTS, page: number, limit: number }} params
 */
export async function searchStores({ q = "", category, price, verified, sort = "rating-desc", page = 1, limit = 12 }) {
  const categoriesById = await categoryMap();
  const categories = [...categoriesById.values()];

  if (category) {
    const found = categoriesById.get(category);
    // FR02: the selected category must exist (and be visible to shoppers).
    if (!found || found.hidden) throw new ApiError(400, "INVALID_CATEGORY", "This category does not exist.");
  }

  const filter = { ...PUBLIC_STORE_FILTER };
  if (category) filter.categoryId = category;
  if (price) filter.priceLevel = price;
  if (verified) filter.verified = true;
  const conditions = q ? searchConditions(q, categories) : [];
  if (conditions.length) filter.$and = conditions;

  const [total, totalPublic, stores, featuredIds] = await Promise.all([
    Store.countDocuments(filter),
    Store.countDocuments(PUBLIC_STORE_FILTER),
    Store.find(filter)
      .sort(SORTS[sort] ?? SORTS["rating-desc"])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    featuredStoreIds(),
  ]);

  const result = {
    items: stores.map((s) => storeSummary(s, categoriesById, featuredIds)),
    page,
    limit,
    total,
    totalPublic,
    hasMore: page * limit < total,
  };
  // W03-2: when nothing matches, suggest the closest store name, keyword or category.
  if (total === 0 && q) result.suggestion = await suggestQuery(q, categories);
  return result;
}

/** "parfume" -> "perfume". Returns null when nothing is close enough. */
export async function suggestQuery(q, categories) {
  const query = q.trim().toLowerCase();
  if (query.length < 3) return null;
  const stores = await Store.find(PUBLIC_STORE_FILTER, { name: 1, keywords: 1 }).lean();
  const candidates = new Set();
  for (const s of stores) {
    candidates.add(s.name.toLowerCase());
    for (const k of s.keywords ?? []) candidates.add(k.toLowerCase());
  }
  for (const c of categories ?? (await Category.find({ hidden: false }).lean())) {
    if (!c.hidden) candidates.add(c.name.toLowerCase());
  }
  let best = null;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const score = editDistance(query, candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  const allowed = query.length <= 5 ? 1 : 2;
  return best && bestScore > 0 && bestScore <= allowed ? best : null;
}

/* ------------------------------------------------------------------ */
/* Store details (FR05)                                                 */
/* ------------------------------------------------------------------ */

/**
 * Everything the store page needs in one request: the store, its active coupons,
 * visible reviews with the star breakdown, and up to 4 related stores.
 */
export async function getStoreDetails(storeId) {
  const store = await Store.findById(storeId).lean();
  if (!store) throw ApiError.notFound("We could not find this store.", "STORE_NOT_FOUND");
  if (!isPublicStore(store)) {
    // W15-2: shoppers see "this store is not available" for hidden, closed, pending or disabled listings.
    throw ApiError.notFound("This store is not available right now.", "STORE_UNAVAILABLE");
  }

  const day = today();
  const [categoriesById, featuredIds, coupons, reviews, related] = await Promise.all([
    categoryMap(),
    featuredStoreIds(day),
    Coupon.find({ storeId, active: true, expiresAt: { $gte: day } }).sort({ expiresAt: 1 }).lean(),
    Review.find({ storeId, status: "visible" }).sort({ createdAt: -1 }).limit(200).lean(),
    Store.find({ ...PUBLIC_STORE_FILTER, categoryId: store.categoryId, _id: { $ne: storeId } })
      .sort(SORTS["rating-desc"])
      .limit(4)
      .lean(),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of reviews) distribution[Math.min(5, Math.max(1, Math.round(r.rating)))] += 1;

  return {
    store: storeSummary(store, categoriesById, featuredIds),
    coupons: coupons.map(publicCoupon),
    reviews: reviews.map(publicReview),
    ratingDistribution: distribution,
    related: related.map((s) => storeSummary(s, categoriesById, featuredIds)),
  };
}

/* ------------------------------------------------------------------ */
/* Featured content (FR23)                                              */
/* ------------------------------------------------------------------ */

/**
 * Stores and coupons an administrator scheduled for a place today.
 * Items whose store or coupon is no longer available are skipped (FR23: "Stop displaying
 * the feature when ... its content becomes unavailable"), and each place shows at most 3.
 */
export async function getFeatured(location) {
  const day = today();
  const slots = await runningSlots(day, { location });
  const storeIds = [...new Set(slots.map((s) => s.storeId))];
  const couponIds = slots.filter((s) => s.kind === "coupon" && s.couponId).map((s) => s.couponId);

  const [categoriesById, featuredIds, stores, coupons] = await Promise.all([
    categoryMap(),
    featuredStoreIds(day),
    Store.find({ _id: { $in: storeIds }, ...PUBLIC_STORE_FILTER }).lean(),
    Coupon.find({ _id: { $in: couponIds } }).lean(),
  ]);
  const storeById = new Map(stores.map((s) => [s._id, s]));
  const couponById = new Map(coupons.map((c) => [c._id, c]));

  const featuredStores = [];
  const featuredCoupons = [];
  for (const slot of slots) {
    const store = storeById.get(slot.storeId);
    if (!store) continue;
    if (slot.kind === "store") {
      if (featuredStores.length < FEATURED_PLACE_CAPACITY && !featuredStores.some((s) => s.id === store._id)) {
        featuredStores.push(storeSummary(store, categoriesById, featuredIds));
      }
    } else {
      const coupon = couponById.get(slot.couponId);
      if (coupon && coupon.storeId === store._id && isCouponLive(coupon, day) && featuredCoupons.length < FEATURED_PLACE_CAPACITY) {
        featuredCoupons.push({ coupon: publicCoupon(coupon), store: storeSummary(store, categoriesById, featuredIds) });
      }
    }
  }
  return { location, stores: featuredStores, coupons: featuredCoupons };
}

/* ------------------------------------------------------------------ */
/* Home page (W02)                                                      */
/* ------------------------------------------------------------------ */

/** Everything the Home page shows, in one request. */
export async function getHome() {
  const publicIds = await Store.distinct("_id", PUBLIC_STORE_FILTER);
  const [verifiedStores, communityReviews, categories, featured] = await Promise.all([
    Store.countDocuments({ ...PUBLIC_STORE_FILTER, verified: true }),
    Review.countDocuments({ status: "visible", storeId: { $in: publicIds } }),
    listCategories(),
    getFeatured("home"),
  ]);
  return {
    stats: { publicStores: publicIds.length, verifiedStores, communityReviews },
    categories,
    featuredStores: featured.stores,
    featuredCoupons: featured.coupons,
  };
}
