/**
 * Reviews and ratings (Member 2, FR07). Moderation (hide/restore) is Member 4 (FR22).
 * After every change the store's average rating is recalculated.
 */
import { PUBLIC_STORE_FILTER, Review, Store } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { recalculateStoreRating } from "./rating.service.js";
import { toClientWithout } from "../utils/toClient.js";

/** A review as its author sees it: without who reported it. */
const forAuthor = (review) => review && toClientWithout(review.toObject(), ["flags"]);

/** The user's own review, or 404 (also when it belongs to someone else). */
async function findOwnReview(reviewId, userId) {
  const review = await Review.findById(reviewId);
  if (!review || review.userId !== userId) throw ApiError.notFound("Review not found.", "REVIEW_NOT_FOUND");
  return review;
}

/** One review per shopper per store, only for public stores. */
export async function createReview(user, storeId, { rating, comment }) {
  if (!(await Store.exists({ _id: storeId, ...PUBLIC_STORE_FILTER }))) {
    throw ApiError.notFound("This store is not available.", "STORE_NOT_FOUND");
  }
  if (await Review.exists({ storeId, userId: user.id })) {
    throw new ApiError(409, "REVIEW_EXISTS", "You already reviewed this store. Edit your review instead.");
  }
  const review = await Review.create({ storeId, userId: user.id, userName: user.name, rating, comment });
  return { review: forAuthor(review), rating: await recalculateStoreRating(storeId) };
}

/** The signed-in user's review of a store (for the edit page), or null. */
export async function findMyReview(userId, storeId) {
  return forAuthor(await Review.findOne({ storeId, userId }));
}

export async function updateReview(userId, reviewId, changes) {
  const review = await findOwnReview(reviewId, userId);
  Object.assign(review, changes);
  await review.save();
  return { review: forAuthor(review), rating: await recalculateStoreRating(review.storeId) };
}

export async function deleteReview(userId, reviewId) {
  const review = await findOwnReview(reviewId, userId);
  await review.deleteOne();
  await recalculateStoreRating(review.storeId);
}

/** Saves a report for the moderators (FR22). Each user can report a review once. */
export async function reportReview(user, reviewId, { reason, note }) {
  const review = await Review.findById(reviewId);
  if (!review) throw ApiError.notFound("Review not found.", "REVIEW_NOT_FOUND");
  if (review.userId === user.id) throw ApiError.forbidden("You cannot report your own review.");
  if (review.flags.some((f) => f.by === user.id)) {
    throw new ApiError(409, "ALREADY_REPORTED", "You already reported this review.");
  }
  review.flags.push({ by: user.id, byRole: user.role, reason, note });
  await review.save();
}
