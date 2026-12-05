/**
 * Public routes (Member 1): no login needed. Mounted under /api.
 *
 *   GET  /home                        Home page data
 *   GET  /categories                  visible categories with store counts
 *   GET  /stores                      search, filter, sort and page through stores
 *   GET  /stores/:id                  store details, coupons, reviews, related stores
 *   GET  /stores/:id/website          is the official website reachable?
 *   POST /stores/:id/referrals        count a visit to the official website
 *   POST /stores/:id/broken-reports   report that the website did not open
 *   GET  /featured?location=          featured stores and coupons for today
 *   POST /coupons/:id/copies          count a coupon code copy
 */
import { Router } from "express";
import * as catalog from "../controllers/catalog.controller.js";
import * as activity from "../controllers/activity.controller.js";
import { validate } from "../middleware/validate.js";
import { eventRateLimit } from "../middleware/security.js";
import { couponIdParams, featuredQuery, listStoresQuery, storeIdParams } from "../validators/catalog.validators.js";

const router = Router();

router.get("/home", catalog.home);
router.get("/categories", catalog.categories);
router.get("/featured", validate({ query: featuredQuery }), catalog.featured);

router.get("/stores", validate({ query: listStoresQuery }), catalog.listStores);
router.get("/stores/:id", validate({ params: storeIdParams }), catalog.storeDetails);
router.get("/stores/:id/website", validate({ params: storeIdParams }), activity.websiteStatus);
router.post("/stores/:id/referrals", eventRateLimit, validate({ params: storeIdParams }), activity.referral);
router.post("/stores/:id/broken-reports", eventRateLimit, validate({ params: storeIdParams }), activity.brokenReport);

router.post("/coupons/:id/copies", eventRateLimit, validate({ params: couponIdParams }), activity.couponCopy);

export default router;
