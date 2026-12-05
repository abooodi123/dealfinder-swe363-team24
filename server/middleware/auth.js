/**
 * Authentication and permissions. OWNER: Member 2 (Naser) - FR01, FR09.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ PLACEHOLDER from the server foundation. Member 2 replaces `loadUser` with │
 * │ the real session check (hashed passwords, session expiry) and keeps the   │
 * │ same exported names, so the other members' routes keep working.          │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * How the other members use it:
 *
 *   router.get("/portal/stores", requireRole("owner"), controller.myStores);
 *   router.post("/admin/categories", requireRole("admin"), controller.create);
 *   router.post("/stores/:id/reviews", requireRole("shopper"), controller.create);
 *
 * Inside a handler, `req.user` is the signed-in user: { id, name, email, role }.
 * Ownership checks (e.g. "is this the owner's store?") stay in each member's service.
 */
import { ApiError } from "../utils/ApiError.js";

/**
 * Runs on every /api request. Sets `req.user` when a valid session exists,
 * otherwise leaves it undefined (guest).
 * TODO (Member 2): read the session cookie / token, load the user, check expiry.
 */
export async function loadUser(_req, _res, next) {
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
