/**
 * Store listings. Owner: Member 1 (shared model).
 * Members 3 and 4 update listings through their own routes (FR10-FR20).
 *
 * The id is a readable slug ("urban-nest") so store pages have clean URLs.
 * `ratingAverage`, `ratingCount` and `rated` are a cache of the store's rating:
 * call `recalculateStoreRating(storeId)` (services/rating.service.js) after any
 * review is added, edited, hidden, restored or deleted.
 */
import mongoose from "mongoose";
import { APPROVAL_STATUSES, LISTING_STATUSES, schemaOptions } from "./shared.js";

const storeSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    categoryId: { type: String, required: true, ref: "Category" },
    /** 1 = $, 2 = $$, 3 = $$$ (FR03). */
    priceLevel: { type: Number, required: true, enum: [1, 2, 3] },
    websiteUrl: {
      type: String,
      required: true,
      trim: true,
      match: [/^https?:\/\/[^\s/$.?#].[^\s]*$/i, "Enter a full website address starting with https://"],
    },
    keywords: { type: [{ type: String, trim: true, maxlength: 30 }], default: [] },
    /** User id of the owner who manages the listing, or null when unclaimed (FR11). */
    ownerId: { type: String, default: null, ref: "User" },
    /** Hue (0-359) used to draw the logo tile. */
    hue: { type: Number, min: 0, max: 359, default: 210 },
    approval: { type: String, enum: APPROVAL_STATUSES, default: "pending" },
    listing: { type: String, enum: LISTING_STATUSES, default: "active" },
    verified: { type: Boolean, default: false },
    /** Disabled by an administrator (FR20): never shown in public. */
    disabled: { type: Boolean, default: false },
    disabledReason: { type: String, maxlength: 500 },
    /** Rating history imported before DealFinder's own reviews. */
    baseRating: { type: Number, min: 0, max: 5, default: 0 },
    baseCount: { type: Number, min: 0, default: 0 },
    /** Cached rating (base history + visible reviews). null = no ratings yet. */
    ratingAverage: { type: Number, default: null },
    ratingCount: { type: Number, default: 0 },
    /** true when the store has at least one rating (unrated stores sort last, FR04). */
    rated: { type: Boolean, default: false },
    addedBy: { type: String, enum: ["owner", "admin"], default: "owner" },
    /** Number of "website did not open" reports from shoppers (FR08). */
    brokenReports: { type: Number, default: 0 },
    /** Demo data only: simulates a retailer website that does not respond (W04-4). */
    websiteDown: { type: Boolean, default: false },
    contactEmail: { type: String, trim: true, lowercase: true },
  },
  { ...schemaOptions(), timestamps: true },
);

// Public discovery: active, approved, enabled stores filtered by category and price (FR02, FR03).
storeSchema.index({ approval: 1, disabled: 1, listing: 1, categoryId: 1, priceLevel: 1 });
// Rating sort (FR04).
storeSchema.index({ rated: -1, ratingAverage: -1, ratingCount: -1 });
// "My listings" for owners.
storeSchema.index({ ownerId: 1 });

export const Store = mongoose.model("Store", storeSchema);

/** MongoDB filter for listings shoppers can see (Phase 3: only active, approved listings). */
export const PUBLIC_STORE_FILTER = Object.freeze({ approval: "approved", disabled: false, listing: "active" });

/** Same rule as PUBLIC_STORE_FILTER, for a store already loaded in memory. */
export const isPublicStore = (s) => Boolean(s) && s.approval === "approved" && !s.disabled && s.listing === "active";
