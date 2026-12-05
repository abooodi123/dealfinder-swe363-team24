/** Member 4: FR16-FR24. Every route is protected on the SERVER by administrator role. */
import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import * as c from "../controllers/admin.controller.js";
import * as v from "../validators/admin.validators.js";

const router = Router();
router.use("/admin", requireRole("admin"));
const read = (path, query, handler) =>
  router.get(`/admin${path}`, validate({ query }), handler);
const one = (method, path, body, handler) =>
  router[method](
    `/admin${path}`,
    validate({ params: v.recordParams, ...(body ? { body } : {}) }),
    handler,
  );
read("/dashboard", v.emptyQuery, c.overview);
read("/applications", v.applicationQuery, c.applicationList);
one("get", "/applications/:id", null, c.application);
one("post", "/applications/:id/decision", v.decisionBody, c.decision);
read("/stores", v.catalogQuery, c.stores);
router.post("/admin/stores", validate({ body: v.storeBody }), c.createStore);
one("get", "/stores/:id", null, c.store);
one("patch", "/stores/:id", v.storeBody, c.updateStore);
one("post", "/stores/:id/status", v.storeActionBody, c.storeStatus);
one("delete", "/stores/:id", v.deleteStoreBody, c.deleteStore);
read("/categories", v.emptyQuery, c.categories);
router.post(
  "/admin/categories",
  validate({ body: v.categoryBody }),
  c.createCategory,
);
one("patch", "/categories/:id", v.categoryPatch, c.updateCategory);
one("delete", "/categories/:id", v.deleteCategoryBody, c.deleteCategory);
read("/reviews", v.reviewQuery, c.reviewList);
one("post", "/reviews/:id/moderate", v.moderationBody, c.moderation);
read("/featured/options", v.featuredOptionsQuery, c.featuredChoices);
read("/featured", v.featuredQuery, c.featuredList);
router.post(
  "/admin/featured",
  validate({ body: v.featuredBody }),
  c.createFeatured,
);
one("post", "/featured/:id/action", v.featuredActionBody, c.changeFeatured);
read("/analytics", v.analyticsQuery, c.reports);
read("/analytics.csv", v.analyticsQuery, c.csv);
read("/support", v.supportQuery, c.tickets);
one("get", "/support/:id", null, c.ticket);
one("post", "/support/:id/messages", v.supportReplyBody, c.reply);
one("patch", "/support/:id/status", v.supportStatusBody, c.changeTicket);
export default router;
