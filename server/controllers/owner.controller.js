/**
 * Store owner portal endpoints (Member 3). Controllers read the validated input,
 * call a service and send the result; rules and ownership checks live in the services.
 */
import * as stores from "../services/ownerStores.service.js";
import * as tools from "../services/ownerTools.service.js";
import * as evidence from "../services/evidence.service.js";
import { hostOf } from "../validators/owner.validators.js";

/* Dashboard and listings -------------------------------------------------- */

export async function dashboard(req, res) {
  res.json(await stores.getDashboard(req.user));
}

export async function badges(req, res) {
  res.json(await stores.getBadges(req.user));
}

export async function listStores(req, res) {
  res.json(await stores.listStores(req.user, { approvedOnly: req.query.approved === "1" }));
}

export async function getStore(req, res) {
  res.json(await stores.getStore(req.user, req.valid.params.id));
}

export async function updateStore(req, res) {
  res.json(await stores.updateStore(req.user, req.valid.params.id, req.valid.body));
}

export async function setListing(req, res) {
  res.json(await stores.setListingStatus(req.user, req.valid.params.id, req.valid.body.listing));
}

export async function clearBrokenReports(req, res) {
  await stores.clearBrokenReports(req.user, req.valid.params.id);
  res.status(204).end();
}

export async function submitStore(req, res) {
  res.status(201).json(await stores.submitNewStore(req.user, req.valid.body));
}

export async function submitClaim(req, res) {
  res.status(201).json(await stores.submitClaim(req.user, req.valid.body));
}

/* Applications ----------------------------------------------------------- */

export async function listApplications(req, res) {
  res.json(await stores.listApplications(req.user, req.valid.query));
}

export async function getApplication(req, res) {
  res.json(await stores.getApplication(req.user, req.valid.params.id));
}

export async function setFeedback(req, res) {
  const { id, feedbackId } = req.valid.params;
  res.json(await stores.setFeedbackDone(req.user, id, feedbackId, req.valid.body.done));
}

export async function resubmit(req, res) {
  res.json(await stores.resubmitApplication(req.user, req.valid.params.id, req.valid.body));
}

export async function withdraw(req, res) {
  res.json(await stores.withdrawApplication(req.user, req.valid.params.id));
}

/* Evidence ---------------------------------------------------------------- */

/** POST /portal/evidence - the raw file is the request body; its name is in the X-File-Name header. */
export async function uploadEvidence(req, res) {
  const name = decodeURIComponent(String(req.get("x-file-name") ?? ""));
  res.status(201).json({ file: await evidence.saveEvidenceFile(req.user, req.body, name) });
}

/** GET /evidence/:id - download for the uploading owner or an administrator. */
export async function downloadEvidence(req, res) {
  const file = await evidence.openEvidenceFile(req.user, req.valid.params.id);
  res.set({
    "Content-Type": file.contentType,
    "Content-Length": String(file.size),
    "Content-Disposition": `attachment; filename="${file.fileName.replace(/"/g, "")}"`,
    "Cache-Control": "private, no-store",
  });
  await new Promise((resolve, reject) => {
    file.stream.once("error", reject);
    file.stream.once("end", resolve);
    file.stream.pipe(res);
  });
}

/** GET /portal/evidence/dns-token?websiteUrl= - the TXT record the owner must add. */
export async function dnsToken(req, res) {
  const host = hostOf(req.valid.query.websiteUrl);
  res.json({ host, name: host, type: "TXT", value: evidence.dnsToken(req.user.id, host) });
}

/** POST /portal/evidence/dns-check - is the TXT record there yet? */
export async function dnsCheck(req, res) {
  const host = hostOf(req.valid.body.websiteUrl);
  res.json({ host, verified: await evidence.checkDnsRecord(req.user.id, host) });
}

/* Coupons ---------------------------------------------------------------- */

export async function listCoupons(req, res) {
  res.json(await tools.listCoupons(req.user, req.valid.query));
}

export async function createCoupon(req, res) {
  res.status(201).json(await tools.createCoupon(req.user, req.valid.body));
}

export async function updateCoupon(req, res) {
  res.json(await tools.updateCoupon(req.user, req.valid.params.id, req.valid.body));
}

export async function deleteCoupon(req, res) {
  await tools.deleteCoupon(req.user, req.valid.params.id);
  res.status(204).end();
}

/* Reviews ------------------------------------------------------------------ */

export async function listReviews(req, res) {
  res.json(await tools.listReviews(req.user, req.valid.query));
}

export async function reply(req, res) {
  res.json(await tools.replyToReview(req.user, req.valid.params.id, req.valid.body.text));
}

export async function deleteReply(req, res) {
  await tools.deleteReply(req.user, req.valid.params.id);
  res.status(204).end();
}

export async function report(req, res) {
  await tools.reportReview(req.user, req.valid.params.id, req.valid.body);
  res.status(201).json({ reported: true });
}

/* Analytics ---------------------------------------------------------------- */

export async function analytics(req, res) {
  res.json(await tools.getAnalytics(req.user, req.valid.query));
}

/* Support ------------------------------------------------------------------ */

export async function listTickets(req, res) {
  res.json(await tools.listTickets(req.user, req.valid.query));
}

export async function createTicket(req, res) {
  res.status(201).json(await tools.createTicket(req.user, req.valid.body));
}

export async function getTicket(req, res) {
  res.json(await tools.getTicket(req.user, req.valid.params.id));
}

export async function addMessage(req, res) {
  res.status(201).json(await tools.addTicketMessage(req.user, req.valid.params.id, req.valid.body.text));
}

export async function closeTicket(req, res) {
  res.json(await tools.closeTicket(req.user, req.valid.params.id));
}
