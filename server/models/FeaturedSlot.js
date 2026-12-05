/**
 * Featured stores and coupons scheduled by administrators. Owner: Member 4 (FR23).
 * Displayed on Home and at the top of Explore by Member 1.
 * Phase 3 (W18): each place (location + kind) holds at most 3 items on any day.
 */
import mongoose from "mongoose";
import { dayString, schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

export const FEATURED_PLACE_CAPACITY = 3;

const featuredSlotSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("fea") },
    kind: { type: String, enum: ["store", "coupon"], required: true },
    storeId: { type: String, required: true, ref: "Store" },
    couponId: { type: String, ref: "Coupon" },
    location: { type: String, enum: ["home", "explore"], required: true },
    /** First and last day shown, "YYYY-MM-DD". */
    start: dayString({ required: true }),
    end: dayString({ required: true }),
    createdAt: { type: Date, default: Date.now },
  },
  schemaOptions(),
);

featuredSlotSchema.index({ location: 1, kind: 1, start: 1, end: 1 });

export const FeaturedSlot = mongoose.model("FeaturedSlot", featuredSlotSchema);
