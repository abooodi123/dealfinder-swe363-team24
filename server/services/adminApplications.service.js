/** FR17: review applications against the same records created by the owner portal. */
import { Application, Store } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { newId } from "../utils/ids.js";
import { toClient } from "../utils/toClient.js";
import {
  attachStores,
  audit,
  mustFind,
  notify,
  paged,
  regex,
  relatedStoreIds,
  safeOwner,
} from "./adminCommon.service.js";

export async function listApplications(query) {
  const filter = {};
  if (query.status === "decided")
    filter.status = { $in: ["approved", "rejected", "withdrawn"] };
  else if (query.status !== "all") filter.status = query.status;
  if (query.type !== "all") filter.type = query.type;
  if (query.q)
    filter.$or = [
      { ref: regex(query.q) },
      { storeId: { $in: await relatedStoreIds(query.q) } },
    ];
  const result = await attachStores(
    await paged(Application, filter, query, { submittedAt: 1 }),
  );
  const claims = await Application.aggregate([
    { $match: { type: "claim", status: "pending" } },
    { $group: { _id: "$storeId", count: { $sum: 1 } } },
  ]);
  const conflicts = new Map(claims.map((x) => [x._id, x.count]));
  result.items = result.items.map((x) => ({
    ...x,
    competingCount:
      x.type === "claim" ? Math.max(0, (conflicts.get(x.storeId) ?? 0) - 1) : 0,
  }));
  return result;
}
export async function applicationDetail(id) {
  const item = await mustFind(Application, id, "Application");
  const [store, owner, competitors] = await Promise.all([
    Store.findById(item.storeId).lean(),
    safeOwner(item.ownerId),
    Application.find({
      _id: { $ne: id },
      storeId: item.storeId,
      type: "claim",
      status: "pending",
    }).lean(),
  ]);
  return {
    application: toClient(item),
    store: toClient(store),
    owner,
    competitors: toClient(competitors),
  };
}
export async function decideApplication(user, id, input) {
  const application = await mustFind(Application, id, "Application");
  if (application.status !== "pending")
    throw ApiError.conflict(
      "This application has already been decided or changed. Refresh it.",
      "APPLICATION_DECIDED",
    );
  const store = await mustFind(Store, application.storeId, "Store");
  const now = new Date();
  const status = {
    approve: "approved",
    reject: "rejected",
    request_changes: "needs_changes",
  }[input.action];
  const patch = { status, updatedAt: now, decidedBy: user.id, decidedAt: now };
  if (input.action === "request_changes") {
    patch.feedback = input.items.map((text) => ({
      id: newId("fb"),
      text,
      done: false,
    }));
    patch.decidedAt = null;
  }
  if (input.action === "reject") patch.rejectionReason = input.reason;
  if (input.action === "approve") {
    if (store.disabled)
      throw ApiError.conflict(
        "Restore this disabled store before approving it.",
      );
    const owner = await safeOwner(application.ownerId);
    if (!owner || owner.role !== "owner")
      throw ApiError.conflict("The applicant is no longer a store owner.");
    const match = { _id: store._id };
    if (application.type === "claim") {
      match.ownerId = null;
      match.approval = "approved";
      match.disabled = false;
    }
    const assigned = await Store.findOneAndUpdate(
      match,
      {
        $set: {
          approval: "approved",
          verified: true,
          ownerId: application.ownerId,
          listing: "active",
        },
      },
      { returnDocument: "after" },
    );
    if (!assigned)
      throw ApiError.conflict(
        "This listing has already been assigned or changed.",
        "CLAIM_CONFLICT",
      );
  } else if (application.type === "new") {
    await Store.updateOne({ _id: store._id }, { $set: { approval: status } });
  }
  const updated = await Application.findOneAndUpdate(
    { _id: id, status: "pending" },
    {
      $set: patch,
      $push: {
        history: {
          at: now,
          actor: user.name,
          text:
            input.action === "approve"
              ? "Application approved."
              : input.action === "reject"
                ? `Rejected: ${input.reason}`
                : `Changes requested: ${input.items.join("; ")}`,
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!updated)
    throw ApiError.conflict(
      "This application changed. Refresh it.",
      "APPLICATION_DECIDED",
    );
  if (input.action === "approve" && application.type === "claim") {
    const rivals = await Application.find({
      _id: { $ne: id },
      storeId: store._id,
      type: "claim",
      status: { $in: ["pending", "needs_changes"] },
    }).lean();
    for (const rival of rivals) {
      const reason =
        "Another ownership claim for this listing was approved. Contact support to dispute it.";
      await Application.updateOne(
        { _id: rival._id },
        {
          $set: {
            status: "rejected",
            rejectionReason: reason,
            decidedBy: user.id,
            decidedAt: now,
            updatedAt: now,
          },
          $push: { history: { at: now, actor: user.name, text: reason } },
        },
      );
      await notify(
        rival.ownerId,
        "Ownership claim closed",
        reason,
        `/portal/applications/${rival._id}`,
      );
    }
  }
  await notify(
    application.ownerId,
    `Application ${status.replaceAll("_", " ")}`,
    `${application.ref}: ${store.name}`,
    `/portal/applications/${id}`,
  );
  await audit(
    user,
    `${input.action.replaceAll("_", " ")}: ${application.ref} (${store.name})`,
  );
  return { application: updated.toJSON() };
}
