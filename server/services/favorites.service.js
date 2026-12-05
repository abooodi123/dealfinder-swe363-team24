/**
 * Saved stores of a shopper (Member 2, FR06).
 */
import { Category, PUBLIC_STORE_FILTER, Store, User, isPublicStore } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { storeSummary } from "./catalog.service.js";

/** Saved stores, newest first. Stores that are no longer public are listed separately. */
export async function listFavorites(userId) {
  const { favorites } = await User.findById(userId).lean();
  const stores = new Map((await Store.find({ _id: { $in: favorites } }).lean()).map((s) => [s._id, s]));
  const categories = new Map((await Category.find().lean()).map((c) => [c._id, c]));
  const ids = [...favorites].reverse();
  return {
    items: ids.filter((id) => isPublicStore(stores.get(id))).map((id) => storeSummary(stores.get(id), categories, new Set())),
    unavailable: ids.filter((id) => !isPublicStore(stores.get(id))).map((id) => ({ id, name: stores.get(id)?.name ?? null })),
  };
}

/** Saves a public store. Saving it twice changes nothing ($addToSet). */
export async function addFavorite(userId, storeId) {
  if (!(await Store.exists({ _id: storeId, ...PUBLIC_STORE_FILTER }))) {
    throw ApiError.notFound("This store is not available.", "STORE_NOT_FOUND");
  }
  const user = await User.findByIdAndUpdate(userId, { $addToSet: { favorites: storeId } }, { returnDocument: "after" });
  return user.favorites;
}

/** Removes a store (also works for stores that are no longer public). */
export async function removeFavorite(userId, storeId) {
  const user = await User.findByIdAndUpdate(userId, { $pull: { favorites: storeId } }, { returnDocument: "after" });
  return user.favorites;
}
