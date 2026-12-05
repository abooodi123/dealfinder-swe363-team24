/**
 * Reviews (Member 2, FR07): write, read your own, edit, delete, report.
 */
import * as reviews from "../services/reviews.service.js";

/** POST /api/stores/:id/reviews -> 201 { review, rating } */
export async function create(req, res) {
  res.status(201).json(await reviews.createReview(req.user, req.valid.params.id, req.valid.body));
}

/** GET /api/stores/:id/reviews/mine -> 200 { review } (null when there is none) */
export async function mine(req, res) {
  res.json({ review: await reviews.findMyReview(req.user.id, req.valid.params.id) });
}

/** PATCH /api/reviews/:id -> 200 { review, rating } */
export async function update(req, res) {
  res.json(await reviews.updateReview(req.user.id, req.valid.params.id, req.valid.body));
}

/** DELETE /api/reviews/:id -> 204 */
export async function remove(req, res) {
  await reviews.deleteReview(req.user.id, req.valid.params.id);
  res.status(204).end();
}

/** POST /api/reviews/:id/reports -> 201 { reported: true } */
export async function report(req, res) {
  await reviews.reportReview(req.user, req.valid.params.id, req.valid.body);
  res.status(201).json({ reported: true });
}
