/**
 * Store coupons. Owner: Member 3 (FR14). Shown publicly by Member 1 (FR05).
 * A coupon is public only while `active` is true and `expiresAt` is today or later.
 */
import mongoose from "mongoose";
import { dayString, schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const couponSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("cpn") },
    storeId: { type: String, required: true, ref: "Store" },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    kind: { type: String, enum: ["percent", "fixed"], required: true },
    /** Percent off (1-100) or SAR off. */
    value: { type: Number, required: true, min: 1 },
    /** Last valid day, "YYYY-MM-DD". */
    expiresAt: dayString({ required: true }),
    active: { type: Boolean, default: true },
    /** How many times shoppers copied the code. */
    copies: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  schemaOptions(),
);

// No duplicate codes within one store (FR14).
couponSchema.index({ storeId: 1, code: 1 }, { unique: true });
couponSchema.index({ storeId: 1, active: 1, expiresAt: 1 });

export const Coupon = mongoose.model("Coupon", couponSchema);
