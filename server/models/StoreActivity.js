/**
 * Daily activity counters per store. Owner: Member 1. Read by analytics (Member 4, FR24)
 * and the owner dashboard (Member 3).
 *
 * One document per store per day ("urban-nest:2026-12-05"). Events only increment a
 * counter, so the collection stays small and analytics is a simple range query:
 *   StoreActivity.find({ storeId, day: { $gte: from, $lte: to } })
 */
import mongoose from "mongoose";
import { dayString, schemaOptions } from "./shared.js";

const storeActivitySchema = new mongoose.Schema(
  {
    /** "<storeId>:<YYYY-MM-DD>" */
    _id: { type: String, required: true },
    storeId: { type: String, required: true, ref: "Store" },
    day: dayString({ required: true }),
    /** Visits sent to the store's official website (FR08). */
    referrals: { type: Number, default: 0 },
    /** Coupon codes copied on the store's coupons. */
    couponCopies: { type: Number, default: 0 },
    /** "Website did not open" reports. */
    brokenReports: { type: Number, default: 0 },
  },
  schemaOptions(),
);

storeActivitySchema.index({ storeId: 1, day: 1 }, { unique: true });
storeActivitySchema.index({ day: 1 });

export const StoreActivity = mongoose.model("StoreActivity", storeActivitySchema);

export const activityId = (storeId, day) => `${storeId}:${day}`;
