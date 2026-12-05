/** Shopper activity endpoints (Member 1): official website visits, broken links, coupon copies. */
import * as activity from "../services/activity.service.js";

/** GET /api/stores/:id/website */
export async function websiteStatus(req, res) {
  res.json(await activity.getWebsiteStatus(req.valid.params.id));
}

/** POST /api/stores/:id/referrals */
export async function referral(req, res) {
  res.status(201).json(await activity.recordReferral(req.valid.params.id));
}

/** POST /api/stores/:id/broken-reports */
export async function brokenReport(req, res) {
  res.status(201).json(await activity.reportBrokenLink(req.valid.params.id));
}

/** POST /api/coupons/:id/copies */
export async function couponCopy(req, res) {
  res.status(201).json(await activity.recordCouponCopy(req.valid.params.id));
}
