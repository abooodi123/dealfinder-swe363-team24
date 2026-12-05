/**
 * Accounts (Member 2): register, log in, log out, current user.
 */
import * as auth from "../services/auth.service.js";
import { endSession, startSession } from "../services/session.service.js";
import { User } from "../models/index.js";

/** POST /api/auth/register -> 201 { user, activationLink } */
export async function register(req, res) {
  res.status(201).json(await auth.register(req.valid.body));
}

/** POST /api/auth/activate -> 204 */
export async function activate(req, res) {
  await auth.activate(req.valid.body.token);
  res.status(204).end();
}

/** POST /api/auth/forgot-password -> 200 { resetLink } (null for unknown emails or in production) */
export async function forgotPassword(req, res) {
  res.json({ resetLink: await auth.forgotPassword(req.valid.body.email) });
}

/** POST /api/auth/reset-password -> 204 */
export async function resetPassword(req, res) {
  await auth.resetPassword(req.valid.body.token, req.valid.body.password);
  res.status(204).end();
}

/** POST /api/auth/login -> 200 { user } and the session cookie */
export async function login(req, res) {
  const user = await auth.login(req.valid.body.email, req.valid.body.password);
  await startSession(res, user._id);
  res.json({ user });
}

/** POST /api/auth/logout -> 204 */
export async function logout(req, res) {
  await endSession(req, res);
  res.status(204).end();
}

/** GET /api/me -> 200 { user } */
export async function me(req, res) {
  res.json({ user: await User.findById(req.user.id) });
}
