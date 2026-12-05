/**
 * Store ratings (FR04, FR07, FR22).
 *
 * A store's rating = its imported rating history (baseRating x baseCount)
 * + every visible DealFinder review that is not already part of that history.
 * Hidden reviews never count (Phase 3: "Calculate averages using visible ratings only").
 *
 * The result is cached on the store (ratingAverage, ratingCount, rated) so search
 * and sorting stay fast. Member 2 and Member 4: call recalculateStoreRating(storeId)
 * after creating, editing, hiding, restoring or deleting a review.
 */
import { Review, Store } from "../models/index.js";

/** Average rounded to one decimal, or null when there are no ratings. */
export function computeRating(baseRating, baseCount, extraSum, extraCount) {
  const count = (baseCount || 0) + (extraCount || 0);
  if (count === 0) return { average: null, count: 0 };
  const total = (baseRating || 0) * (baseCount || 0) + (extraSum || 0);
  return { average: Math.round((total / count) * 10) / 10, count };
}

/** Recalculates and saves one store's rating. Returns { average, count } or null if the store does not exist. */
export async function recalculateStoreRating(storeId) {
  const store = await Store.findById(storeId, { baseRating: 1, baseCount: 1 }).lean();
  if (!store) return null;

  const [extra] = await Review.aggregate([
    { $match: { storeId, status: "visible", inBase: false } },
    { $group: { _id: null, sum: { $sum: "$rating" }, count: { $sum: 1 } } },
  ]);

  const rating = computeRating(store.baseRating, store.baseCount, extra?.sum, extra?.count);
  await Store.updateOne(
    { _id: storeId },
    { $set: { ratingAverage: rating.average, ratingCount: rating.count, rated: rating.count > 0 } },
  );
  return rating;
}

/** Recalculates every store (used by the seed script). */
export async function recalculateAllRatings() {
  const ids = await Store.distinct("_id");
  for (const id of ids) await recalculateStoreRating(id);
  return ids.length;
}
