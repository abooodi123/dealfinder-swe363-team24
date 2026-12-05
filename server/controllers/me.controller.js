/**
 * Profile settings of the signed-in user (Member 2, FR01).
 */
import * as profile from "../services/profile.service.js";
import { clearSessionCookie, startSession } from "../services/session.service.js";

/** PATCH /api/me -> 200 { user } */
export async function update(req, res) {
  res.json({ user: await profile.updateProfile(req.user.id, req.valid.body) });
}

/** PUT /api/me/email -> 200 { user } */
export async function changeEmail(req, res) {
  const { email, password } = req.valid.body;
  res.json({ user: await profile.changeEmail(req.user.id, email, password) });
}

/** PUT /api/me/password -> 204 (other browsers are logged out; this one gets a new session) */
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.valid.body;
  await profile.changePassword(req.user.id, currentPassword, newPassword);
  await startSession(res, req.user.id);
  res.status(204).end();
}

/** DELETE /api/me -> 204 */
export async function remove(req, res) {
  await profile.deleteAccount(req.user.id, req.valid.body.password);
  clearSessionCookie(res);
  res.status(204).end();
}
