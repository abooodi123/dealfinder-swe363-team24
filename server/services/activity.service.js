/**
 * Shopper activity counted for owners and analytics (FR08, FR24). Owner: Member 1.
 *
 * Each event adds 1 to today's counter for the store (StoreActivity), so analytics
 * can read totals for any date range without storing one document per click.
 */
import { Coupon, Notification, Store, StoreActivity, activityId, isPublicStore } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { today } from "../utils/dates.js";
import { isCouponLive } from "./catalog.service.js";

/** Adds `amount` to one of today's counters for a store. */
export async function countActivity(storeId, field, amount = 1) {
  const day = today();
  await StoreActivity.updateOne(
    { _id: activityId(storeId, day) },
    { $inc: { [field]: amount }, $setOnInsert: { storeId, day } },
    { upsert: true },
  );
}

async function loadPublicStore(storeId) {
  const store = await Store.findById(storeId).lean();
  if (!isPublicStore(store)) throw ApiError.notFound("This store is not available.", "STORE_UNAVAILABLE");
  return store;
}

/**
 * Checks the official website before the shopper leaves DealFinder (FR08, W04-3, W04-4).
 * Only listings that are public get a link (Phase 3: "Do not open a link for an unavailable listing").
 */
export async function getWebsiteStatus(storeId) {
  const store = await loadPublicStore(storeId);
  const host = new URL(store.websiteUrl).hostname.replace(/^www\./, "");
  return { storeId: store._id, url: store.websiteUrl, host, reachable: !store.websiteDown };
}

/** The shopper continued to the official website: count one referral (FR08). */
export async function recordReferral(storeId) {
  const status = await getWebsiteStatus(storeId);
  if (!status.reachable) {
    throw new ApiError(503, "WEBSITE_UNREACHABLE", `${status.host} is not responding right now.`);
  }
  await countActivity(storeId, "referrals");
  return { recorded: true, url: status.url };
}

/** A shopper reports that the website did not open (W04-4). The owner is notified. */
export async function reportBrokenLink(storeId) {
  const store = await loadPublicStore(storeId);
  await Promise.all([
    Store.updateOne({ _id: storeId }, { $inc: { brokenReports: 1 } }),
    countActivity(storeId, "brokenReports"),
    store.ownerId
      ? Notification.create({
          userId: store.ownerId,
          text: "Broken link reported",
          sub: `A shopper could not open ${store.name}’s website`,
          link: `/portal/stores/${store._id}`,
        })
      : null,
  ]);
  return { reported: true };
}

/** A shopper copied a coupon code. Counted only for live coupons on public stores. */
export async function recordCouponCopy(couponId) {
  const coupon = await Coupon.findById(couponId).lean();
  if (!coupon || !isCouponLive(coupon)) throw ApiError.notFound("This coupon is no longer available.", "COUPON_UNAVAILABLE");
  await loadPublicStore(coupon.storeId);
  const updated = await Coupon.findByIdAndUpdate(couponId, { $inc: { copies: 1 } }, { returnDocument: "after", lean: true });
  await countActivity(coupon.storeId, "couponCopies");
  return { copies: updated.copies };
}
