/**
 * Account routes (Member 2: FR01, FR09). Mounted under /api.
 *
 *   POST /auth/register    create a shopper or store owner account
 *   POST /auth/login       start a session (cookie)
 *   POST /auth/logout      end the session
 *   GET  /me               the signed-in user
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import * as auth from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { env } from "../config/env.js";
import { loginBody, registerBody } from "../validators/auth.validators.js";

/** Against password guessing: at most 10 failed attempts per IP address every 15 minutes. */
const authLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  skip: () => env.isTest,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait 15 minutes." } },
});

const router = Router();

router.post("/auth/register", authLimit, validate({ body: registerBody }), auth.register);
router.post("/auth/login", authLimit, validate({ body: loginBody }), auth.login);
router.post("/auth/logout", auth.logout);
router.get("/me", requireAuth, auth.me);

export default router;
