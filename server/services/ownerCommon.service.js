/**
 * Helpers shared by the store owner services (Member 3).
 */
import { Notification, Store, User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { toClient } from "../utils/toClient.js";
import { hostOf } from "../validators/owner.validators.js";

/** A store as the owner sees it: every field (contact email, broken reports ...) plus its rating. */
export function ownerStore(store) {
  if (!store) return store;
  const out = toClient(store);
  out.rating = { average: store.ratingAverage ?? null, count: store.ratingCount ?? 0 };
  delete out.websiteDown;
  return out;
}

/**
 * Loads a store the user manages. Another owner's store answers 404 (not 403),
 * so owners cannot find out which store ids exist.
 */
export async function getOwnedStore(user, storeId) {
  const store = await Store.findById(storeId).lean();
  if (!store || store.ownerId !== user.id) throw ApiError.notFound("Store not found.", "STORE_NOT_FOUND");
  return store;
}

/** Ids of every store the owner manages. */
export async function ownedStoreIds(user) {
  const stores = await Store.find({ ownerId: user.id }, { _id: 1 }).lean();
  return stores.map((s) => s._id);
}

/** Sends an in-app notification to every administrator. */
export async function notifyAdmins(text, sub, link) {
  const admins = await User.find({ role: "admin", suspended: { $ne: true } }, { _id: 1 }).lean();
  if (!admins.length) return;
  await Notification.insertMany(admins.map((a) => ({ userId: a._id, text, sub: sub.slice(0, 200), link })));
}

/** The owner's display name for histories and ticket messages. */
export async function displayName(user) {
  if (user.name) return user.name;
  const u = await User.findById(user.id, { name: 1 }).lean();
  return u?.name ?? "Store owner";
}

/**
 * Another listing that already uses this website or name (the duplicate rule of FR10).
 * Rejected listings do not count. `ignoreStoreId` skips the store being edited.
 */
export async function findDuplicateStore({ name, websiteUrl }, ignoreStoreId) {
  const host = websiteUrl ? hostOf(websiteUrl) : "";
  const wanted = name ? name.trim().toLowerCase() : "";
  const others = await Store.find(
    { _id: { $ne: ignoreStoreId ?? null }, approval: { $ne: "rejected" } },
    { name: 1, websiteUrl: 1, ownerId: 1, approval: 1, listing: 1, disabled: 1 },
  ).lean();
  return {
    byHost: host ? others.find((s) => hostOf(s.websiteUrl) === host) : undefined,
    byName: wanted ? others.find((s) => s.name.trim().toLowerCase() === wanted) : undefined,
  };
}

/** Throws 409 DUPLICATE_STORE with field details when the name or website is already listed. */
export async function assertNoDuplicate(values, ignoreStoreId) {
  const { byHost, byName } = await findDuplicateStore(values, ignoreStoreId);
  const details = [];
  if (byHost) {
    details.push({
      field: "websiteUrl",
      message: `${hostOf(values.websiteUrl)} is already listed as "${byHost.name}". If it is yours, claim that listing instead.`,
      storeId: byHost._id,
      claimable: byHost.ownerId === null && byHost.approval === "approved" && !byHost.disabled,
    });
  }
  if (byName) details.push({ field: "name", message: `A store called "${byName.name}" is already listed. Use your store's exact public name.` });
  if (details.length) throw new ApiError(409, "DUPLICATE_STORE", "This store is already listed on DealFinder.", details);
}
