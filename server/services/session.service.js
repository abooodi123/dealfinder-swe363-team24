/**
 * Login sessions and the session cookie (Member 2, FR01).
 */
import { Session, User } from "../models/index.js";
import { env } from "../config/env.js";
import { hashToken, randomToken } from "../utils/tokens.js";

const COOKIE = "df_session";
const COOKIE_OPTIONS = { httpOnly: true, secure: env.isProduction, sameSite: "lax", path: "/" };

export function readSessionCookie(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)df_session=([\w-]+)/)?.[1] ?? null;
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, COOKIE_OPTIONS);
}

/** Creates a session for the user and sets the cookie. */
export async function startSession(res, userId) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + env.SESSION_HOURS * 3_600_000);
  await Session.create({ _id: hashToken(token), userId, expiresAt });
  res.cookie(COOKIE, token, { ...COOKIE_OPTIONS, expires: expiresAt });
}

/** Logs out: deletes the current session and clears the cookie. */
export async function endSession(req, res) {
  const token = readSessionCookie(req);
  if (token) await Session.deleteOne({ _id: hashToken(token) });
  clearSessionCookie(res);
}

/** Logs a user out everywhere (password reset or change, account deletion). */
export async function endAllSessions(userId) {
  await Session.deleteMany({ userId });
}

/** The user of a valid, unexpired session, or null. */
export async function findSessionUser(token) {
  const session = await Session.findById(hashToken(token)).lean();
  if (!session || session.expiresAt <= new Date()) return null;
  const user = await User.findById(session.userId).lean();
  if (!user || user.suspended || !user.activated) return null;
  return user;
}
