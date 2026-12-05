/**
 * Authentication and permissions. OWNER: Member 2 (Naser) - FR01, FR09.
 *
 * How the other members use it:
 *
 *   router.get("/portal/stores", requireRole("owner"), controller.myStores);
 *   router.post("/admin/categories", requireRole("admin"), controller.create);
 *
 * Inside a handler, `req.user` is the signed-in user: { id, name, email, role }.
 * Ownership checks (e.g. "is this the owner's store?") stay in each member's service.
 */
import { ApiError } from "../utils/ApiError.js";
import { clearSessionCookie, findSessionUser, readSessionCookie } from "../services/session.service.js";

/** Runs on every /api request: sets `req.user` when the session cookie is valid. */
export async function loadUser(req, res, next) {
  const token = readSessionCookie(req);
  const user = token && (await findSessionUser(token));
  if (user) req.user = { id: user._id, name: user.name, email: user.email, role: user.role };
  else if (token) clearSessionCookie(res); // expired or unknown session
  next();
}

/** Allows signed-in users only (401 otherwise). */
export function requireAuth(req, _res, next) {
  if (!req.user) throw ApiError.unauthorized();
  next();
}

/** Allows signed-in users with one of the given roles (401 for guests, 403 for other roles). */
export function requireRole(...roles) {
  return function checkRole(req, _res, next) {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
}
