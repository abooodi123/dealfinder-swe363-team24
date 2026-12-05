/**
 * Profile routes for the signed-in user (Member 2: FR01). Mounted under /api.
 *
 *   PATCH  /me            change name (owners: business name, phone)
 *   PUT    /me/email      change email (needs the password)
 *   PUT    /me/password   change password (needs the current password)
 *   DELETE /me            delete the account (needs the password)
 *   GET    /me/favorites        saved stores                 (shoppers)
 *   PUT    /me/favorites/:id    save a store                 (shoppers)
 *   DELETE /me/favorites/:id    remove a saved store         (shoppers)
 */
import { Router } from "express";
import * as me from "../controllers/me.controller.js";
import * as favorites from "../controllers/favorites.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { changeEmailBody, changePasswordBody, deleteAccountBody, updateProfileBody } from "../validators/auth.validators.js";
import { storeIdParams } from "../validators/catalog.validators.js";

const router = Router();

router.patch("/me", requireAuth, validate({ body: updateProfileBody }), me.update);
router.put("/me/email", requireAuth, validate({ body: changeEmailBody }), me.changeEmail);
router.put("/me/password", requireAuth, validate({ body: changePasswordBody }), me.changePassword);
router.delete("/me", requireAuth, validate({ body: deleteAccountBody }), me.remove);

router.get("/me/favorites", requireRole("shopper"), favorites.list);
router.put("/me/favorites/:id", requireRole("shopper"), validate({ params: storeIdParams }), favorites.add);
router.delete("/me/favorites/:id", requireRole("shopper"), validate({ params: storeIdParams }), favorites.remove);

export default router;
