/** Shared admin helpers. Only explicit, safe projections of user records leave the server. */
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { AuditLog, Notification, Store, User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { toClient } from "../utils/toClient.js";

export const regex = (v) =>
  new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
export async function mustFind(model, id, label) {
  const item = await model.findById(id).lean();
  if (!item) throw ApiError.notFound(`${label} not found.`);
  return item;
}
export async function paged(model, filter, query, sort = { createdAt: -1 }) {
  const { page = 1, limit = 20 } = query;
  const [items, total] = await Promise.all([
    model
      .find(filter)
      .sort({ ...sort, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    model.countDocuments(filter),
  ]);
  return {
    items: toClient(items),
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}
export async function attachStores(result) {
  const ids = [...new Set(result.items.map((x) => x.storeId))];
  const stores = await Store.find({ _id: { $in: ids } }).lean();
  const map = new Map(stores.map((x) => [x._id, toClient(x)]));
  result.items = result.items.map((x) => ({
    ...x,
    store: map.get(x.storeId) ?? null,
  }));
  return result;
}
export async function relatedStoreIds(q) {
  return q
    ? Store.distinct("_id", {
        $or: [{ name: regex(q) }, { websiteUrl: regex(q) }],
      })
    : [];
}
export async function audit(user, text) {
  await AuditLog.create({
    actor: user.name,
    actorId: user.id,
    text: text.slice(0, 300),
  });
}
export async function notify(userId, text, sub, link) {
  if (userId)
    await Notification.create({ userId, text, sub: sub.slice(0, 200), link });
}
export async function safeOwner(id) {
  return id
    ? toClient(
        await User.findById(id)
          .select("name email role businessName phone")
          .lean(),
      )
    : null;
}

/**
 * A database-backed lease serializes admin writes across Vercel instances, including
 * competing claim decisions and feature-capacity checks. No transaction/replica-set
 * requirement is introduced for teammates running the supplied standalone MongoDB.
 * Requests wait at most 1.5 seconds; a busy writer returns a retryable 409.
 */
export async function adminWrite(work) {
  const locks = mongoose.connection.db.collection("admin_write_locks");
  const owner = randomUUID();
  const deadline = Date.now() + 1500;
  let acquired = false;
  do {
    await locks.deleteOne({ _id: "write", expiresAt: { $lt: new Date() } });
    try {
      await locks.insertOne({
        _id: "write",
        owner,
        expiresAt: new Date(Date.now() + 30000),
      });
      acquired = true;
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (Date.now() >= deadline)
        throw ApiError.conflict(
          "Another administrator is saving. Try again.",
          "ADMIN_BUSY",
        );
      await delay(25);
    }
  } while (!acquired);
  try {
    return await work();
  } finally {
    await locks.deleteOne({ _id: "write", owner });
  }
}
