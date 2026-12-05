/**
 * Public catalog endpoints (Member 1). Controllers only read the validated input,
 * call a service and send the result; the logic lives in services/.
 */
import * as catalog from "../services/catalog.service.js";

/** GET /api/home */
export async function home(_req, res) {
  res.json(await catalog.getHome());
}

/** GET /api/categories */
export async function categories(_req, res) {
  res.json({ items: await catalog.listCategories() });
}

/** GET /api/stores */
export async function listStores(req, res) {
  res.json(await catalog.searchStores(req.valid.query));
}

/** GET /api/stores/:id */
export async function storeDetails(req, res) {
  res.json(await catalog.getStoreDetails(req.valid.params.id));
}

/** GET /api/featured?location=home|explore */
export async function featured(req, res) {
  res.json(await catalog.getFeatured(req.valid.query.location));
}
