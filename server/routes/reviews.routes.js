/**
 * Review routes (Member 2: FR07, reports for FR22). Mounted under /api.
 *
 *   POST   /stores/:id/reviews        write a review              (shoppers)
 *   GET    /stores/:id/reviews/mine   your review of this store   (shoppers)
 *   PATCH  /reviews/:id               edit your review            (shoppers)
 *   DELETE /reviews/:id               delete your review          (shoppers)
 *   POST   /reviews/:id/reports       report a review             (any signed-in user)
 */
import { Router } from "express";
import * as reviews from "../controllers/reviews.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { storeIdParams } from "../validators/catalog.validators.js";
import { createReviewBody, reportBody, reviewIdParams, updateReviewBody } from "../validators/review.validators.js";

const router = Router();
const shopper = requireRole("shopper");

router.post("/stores/:id/reviews", shopper, validate({ params: storeIdParams, body: createReviewBody }), reviews.create);
router.get("/stores/:id/reviews/mine", shopper, validate({ params: storeIdParams }), reviews.mine);
router.patch("/reviews/:id", shopper, validate({ params: reviewIdParams, body: updateReviewBody }), reviews.update);
router.delete("/reviews/:id", shopper, validate({ params: reviewIdParams }), reviews.remove);
router.post("/reviews/:id/reports", requireAuth, validate({ params: reviewIdParams, body: reportBody }), reviews.report);

export default router;
