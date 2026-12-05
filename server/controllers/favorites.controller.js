/**
 * Favorites of the signed-in shopper (Member 2, FR06).
 */
import * as favorites from "../services/favorites.service.js";

/** GET /api/me/favorites -> 200 { items, unavailable } */
export async function list(req, res) {
  res.json(await favorites.listFavorites(req.user.id));
}

/** PUT /api/me/favorites/:id -> 200 { favorites } */
export async function add(req, res) {
  res.json({ favorites: await favorites.addFavorite(req.user.id, req.valid.params.id) });
}

/** DELETE /api/me/favorites/:id -> 200 { favorites } */
export async function remove(req, res) {
  res.json({ favorites: await favorites.removeFavorite(req.user.id, req.valid.params.id) });
}
