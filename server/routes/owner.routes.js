/**
 * Store owner portal (Member 3, FR10-FR16). Mounted under /api.
 * Every /portal route needs a signed-in store owner (401 guests, 403 other roles),
 * and every service checks that the record belongs to that owner (404 otherwise).
 *
 *   GET    /portal/dashboard                         Store Portal home
 *   GET    /portal/badges                            counters for the portal tabs
 *   GET    /portal/stores                            my listings (?approved=1)
 *   POST   /portal/stores                            submit a new store (FR10)
 *   GET    /portal/stores/:id                        one listing + latest application
 *   PATCH  /portal/stores/:id                        edit the profile (FR12)
 *   PATCH  /portal/stores/:id/listing                Active / Hidden / Closed (FR15)
 *   DELETE /portal/stores/:id/broken-reports         clear broken-link reports
 *   POST   /portal/claims                            claim a listing (FR11)
 *   GET    /portal/applications                      my applications (?status=) (FR13)
 *   GET    /portal/applications/:id                  application details
 *   PATCH  /portal/applications/:id/feedback/:fid    tick a requested change
 *   POST   /portal/applications/:id/resubmit         fix and resubmit
 *   POST   /portal/applications/:id/withdraw         withdraw
 *   POST   /portal/evidence                          upload a certificate (raw PDF/PNG/JPG body)
 *   GET    /portal/evidence/dns-token                TXT record to add (?websiteUrl=)
 *   POST   /portal/evidence/dns-check                is the TXT record there?
 *   GET    /evidence/:id                             download evidence (its owner or an admin)
 *   GET    /portal/coupons                           coupons (?storeId=&status=) (FR14)
 *   POST   /portal/coupons                           create
 *   PATCH  /portal/coupons/:id                       edit / pause / activate
 *   DELETE /portal/coupons/:id                       delete
 *   GET    /portal/reviews                           reviews of my stores (?storeId=)
 *   PUT    /portal/reviews/:id/reply                 post or edit a reply
 *   DELETE /portal/reviews/:id/reply                 delete the reply
 *   POST   /portal/reviews/:id/flags                 report a review
 *   GET    /portal/analytics                         visits (?storeId=&days=7|30|90)
 *   GET    /portal/support                           my support requests (?status=) (FR16)
 *   POST   /portal/support                           new request
 *   GET    /portal/support/:id                       conversation (marks it read)
 *   POST   /portal/support/:id/messages              reply (reopens a closed request)
 *   POST   /portal/support/:id/close                 close
 */
import express, { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import * as owner from "../controllers/owner.controller.js";
import { MAX_EVIDENCE_BYTES } from "../services/evidence.service.js";
import * as v from "../validators/owner.validators.js";

const router = Router();

// Evidence downloads are also used by administrators (Member 4) when they review an application.
router.get("/evidence/:id", requireRole("owner", "admin"), validate({ params: v.idParams }), owner.downloadEvidence);

router.use("/portal", requireRole("owner"));

router.get("/portal/dashboard", owner.dashboard);
router.get("/portal/badges", owner.badges);

router.get("/portal/stores", owner.listStores);
router.post("/portal/stores", validate({ body: v.newStoreBody }), owner.submitStore);
router.get("/portal/stores/:id", validate({ params: v.idParams }), owner.getStore);
router.patch("/portal/stores/:id", validate({ params: v.idParams, body: v.updateStoreBody }), owner.updateStore);
router.patch("/portal/stores/:id/listing", validate({ params: v.idParams, body: v.listingBody }), owner.setListing);
router.delete("/portal/stores/:id/broken-reports", validate({ params: v.idParams }), owner.clearBrokenReports);

router.post("/portal/claims", validate({ body: v.claimBody }), owner.submitClaim);

router.get("/portal/applications", validate({ query: v.applicationsQuery }), owner.listApplications);
router.get("/portal/applications/:id", validate({ params: v.idParams }), owner.getApplication);
router.patch("/portal/applications/:id/feedback/:feedbackId", validate({ params: v.feedbackParams, body: v.feedbackBody }), owner.setFeedback);
router.post("/portal/applications/:id/resubmit", validate({ params: v.idParams, body: v.resubmitBody }), owner.resubmit);
router.post("/portal/applications/:id/withdraw", validate({ params: v.idParams }), owner.withdraw);

// The certificate is sent as the raw request body (no multipart library needed).
router.post(
  "/portal/evidence",
  express.raw({ type: () => true, limit: MAX_EVIDENCE_BYTES }),
  owner.uploadEvidence,
);
router.get("/portal/evidence/dns-token", validate({ query: z.object({ websiteUrl: v.dnsCheckBody.shape.websiteUrl }) }), owner.dnsToken);
router.post("/portal/evidence/dns-check", validate({ body: v.dnsCheckBody }), owner.dnsCheck);

router.get("/portal/coupons", validate({ query: v.couponsQuery }), owner.listCoupons);
router.post("/portal/coupons", validate({ body: v.createCouponBody }), owner.createCoupon);
router.patch("/portal/coupons/:id", validate({ params: v.idParams, body: v.updateCouponBody }), owner.updateCoupon);
router.delete("/portal/coupons/:id", validate({ params: v.idParams }), owner.deleteCoupon);

router.get("/portal/reviews", validate({ query: v.reviewsQuery }), owner.listReviews);
router.put("/portal/reviews/:id/reply", validate({ params: v.idParams, body: v.replyBody }), owner.reply);
router.delete("/portal/reviews/:id/reply", validate({ params: v.idParams }), owner.deleteReply);
router.post("/portal/reviews/:id/flags", validate({ params: v.idParams, body: v.reportBody }), owner.report);

router.get("/portal/analytics", validate({ query: v.analyticsQuery }), owner.analytics);

router.get("/portal/support", validate({ query: v.ticketsQuery }), owner.listTickets);
router.post("/portal/support", validate({ body: v.createTicketBody }), owner.createTicket);
router.get("/portal/support/:id", validate({ params: v.idParams }), owner.getTicket);
router.post("/portal/support/:id/messages", validate({ params: v.idParams, body: v.ticketMessageBody }), owner.addMessage);
router.post("/portal/support/:id/close", validate({ params: v.idParams }), owner.closeTicket);

export default router;
