/**
 * Ratings and written reviews. Owner: Member 2 (FR07); moderated by Member 4 (FR22).
 * After creating, editing, hiding, restoring or deleting a review, call
 * `recalculateStoreRating(storeId)` so the store's cached rating stays correct.
 */
import mongoose from "mongoose";
import { ROLES, schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const flagSchema = new mongoose.Schema(
  {
    by: { type: String, required: true },
    byRole: { type: String, enum: ROLES, required: true },
    reason: { type: String, required: true, maxlength: 100 },
    note: { type: String, maxlength: 500 },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const reviewSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("rev") },
    storeId: { type: String, required: true, ref: "Store" },
    /** null for reviews imported with the store's rating history. */
    userId: { type: String, default: null, ref: "User" },
    userName: { type: String, required: true, trim: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["visible", "hidden"], default: "visible" },
    /** true when this rating is already counted in the store's baseRating/baseCount. */
    inBase: { type: Boolean, default: false },
    flags: { type: [flagSchema], default: [] },
    reply: {
      type: new mongoose.Schema({ text: { type: String, maxlength: 1000 }, at: Date }, { _id: false }),
      default: undefined,
    },
    modNote: { type: String, maxlength: 500 },
  },
  schemaOptions(),
);

// Store page: visible reviews, newest first (FR05).
reviewSchema.index({ storeId: 1, status: 1, createdAt: -1 });
// One review per shopper per store (FR07). Imported reviews (userId null) are not limited.
reviewSchema.index(
  { storeId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "string" } } },
);

export const Review = mongoose.model("Review", reviewSchema);
