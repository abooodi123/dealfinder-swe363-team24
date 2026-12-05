/**
 * All API routes, mounted under /api by app.js.
 *
 * Each member adds one router file and mounts it here:
 *
 *   Member 1  catalog.routes.js   public browsing (/home, /categories, /stores, /featured)
 *   Member 2  auth.routes.js      /auth/register, /auth/login, /auth/logout, /me, favorites, reviews
 *   Member 3  owner.routes.js     /portal/... (owner stores, applications, coupons, support)
 *   Member 4  admin.routes.js     /admin/... (queue, catalog, categories, moderation, featured, analytics)
 */
import { Router } from "express";
import { connectDB } from "../config/db.js";
import { loadUser } from "../middleware/auth.js";
import catalogRoutes from "./catalog.routes.js";
import authRoutes from "./auth.routes.js";
import meRoutes from "./me.routes.js";
import reviewRoutes from "./reviews.routes.js";
import ownerRoutes from "./owner.routes.js";
import adminRoutes from "./admin.routes.js";

const router = Router();

/** GET /api/health - is the server up, and can it reach the database? */
router.get("/health", async (_req, res) => {
  let db = "connected";
  try {
    await connectDB();
  } catch {
    db = "unreachable";
  }
  res.status(db === "connected" ? 200 : 503).json({ status: db === "connected" ? "ok" : "degraded", db, time: new Date().toISOString() });
});

// Every other route needs the database. connectDB() reuses the open connection.
router.use(async (_req, _res, next) => {
  await connectDB();
  next();
});

// Sets req.user when the visitor is signed in (Member 2).
router.use(loadUser);

router.use(catalogRoutes);
router.use(authRoutes);
router.use(meRoutes);
router.use(reviewRoutes);
router.use(ownerRoutes);
router.use(adminRoutes);

export default router;
