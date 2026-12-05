/** FR18-FR21: administrator catalog and category management. */
import {
  Application,
  Category,
  Coupon,
  FeaturedSlot,
  Review,
  Store,
  StoreActivity,
  SupportTicket,
  User,
} from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { uniqueSlug } from "../utils/ids.js";
import { toClient } from "../utils/toClient.js";
import { assertNoDuplicate } from "./ownerCommon.service.js";
import {
  audit,
  mustFind,
  notify,
  paged,
  regex,
  safeOwner,
} from "./adminCommon.service.js";

export async function listStores(query) {
  const filter = {};
  if (query.q)
    filter.$or = [{ name: regex(query.q) }, { websiteUrl: regex(query.q) }];
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.status === "disabled") filter.disabled = true;
  else if (query.status === "pending") filter.approval = "pending";
  else if (query.status !== "all")
    Object.assign(filter, {
      listing: query.status,
      approval: "approved",
      disabled: false,
    });
  return paged(Store, filter, query, { createdAt: -1 });
}
export async function storeDetail(id) {
  const store = await mustFind(Store, id, "Store");
  return { store: toClient(store), owner: await safeOwner(store.ownerId) };
}
export async function saveStore(user, id, input) {
  const before = id ? await mustFind(Store, id, "Store") : null;
  await mustFind(Category, input.categoryId, "Category");
  await assertNoDuplicate(input, id);
  let ownerId = null;
  if (input.ownerEmail) {
    const owner = await User.findOne({
      email: input.ownerEmail.toLowerCase(),
      role: "owner",
      suspended: { $ne: true },
    }).lean();
    if (!owner)
      throw new ApiError(
        400,
        "INVALID_OWNER",
        "Choose the email of an existing store owner.",
        [
          {
            field: "ownerEmail",
            message: "No active store owner has this email.",
          },
        ],
      );
    ownerId = owner._id;
  }
  const { ownerEmail: _email, ...values } = input;
  const fields = { ...values, ownerId };
  let store;
  if (before) {
    store = await Store.findByIdAndUpdate(
      id,
      { $set: fields },
      { returnDocument: "after", runValidators: true },
    );
    await notify(
      before.ownerId,
      "Store updated by DealFinder",
      input.name,
      `/portal/stores/${id}`,
    );
    if (ownerId !== before.ownerId)
      await notify(
        ownerId,
        "Store assigned to your account",
        input.name,
        `/portal/stores/${id}`,
      );
  } else {
    const slug = await uniqueSlug(input.name, (candidate) =>
      Store.exists({ _id: candidate }),
    );
    store = await Store.create({
      _id: slug,
      ...fields,
      approval: "approved",
      listing: "active",
      addedBy: "admin",
    });
    await notify(
      ownerId,
      "Store created by DealFinder",
      input.name,
      `/portal/stores/${slug}`,
    );
  }
  await audit(user, `${before ? "Updated" : "Created"} store: ${store.name}`);
  return { store: store.toJSON() };
}
export async function setStoreStatus(user, id, input) {
  const store = await mustFind(Store, id, "Store");
  const disable = input.action === "disable";
  const updated = await Store.findByIdAndUpdate(
    id,
    {
      $set: { disabled: disable, disabledReason: disable ? input.reason : "" },
    },
    { returnDocument: "after" },
  );
  if (disable) await FeaturedSlot.deleteMany({ storeId: id });
  await notify(
    store.ownerId,
    disable ? "Store disabled" : "Store restored",
    disable ? input.reason : store.name,
    `/portal/stores/${id}`,
  );
  await audit(
    user,
    `${disable ? "Disabled" : "Restored"} ${store.name}${disable ? `: ${input.reason}` : ""}`,
  );
  return { store: updated.toJSON() };
}
export async function removeStore(user, id, { confirmName }) {
  const store = await mustFind(Store, id, "Store");
  if (confirmName !== store.name)
    throw ApiError.badRequest(
      "Type the exact store name to confirm deletion.",
      [{ field: "confirmName", message: `Type ${store.name}.` }],
    );
  await Store.deleteOne({ _id: id });
  await Promise.all([
    Review.deleteMany({ storeId: id }),
    Coupon.deleteMany({ storeId: id }),
    FeaturedSlot.deleteMany({ storeId: id }),
    Application.deleteMany({ storeId: id }),
    StoreActivity.deleteMany({ storeId: id }),
    User.updateMany({ favorites: id }, { $pull: { favorites: id } }),
    SupportTicket.updateMany({ storeId: id }, { $unset: { storeId: "" } }),
  ]);
  await notify(
    store.ownerId,
    "Store removed from DealFinder",
    store.name,
    "/portal/support",
  );
  await audit(user, `Deleted store: ${store.name}`);
}
export async function listCategories() {
  const [categories, counts] = await Promise.all([
    Category.find({}).sort({ order: 1, createdAt: 1, _id: 1 }).lean(),
    Store.aggregate([{ $group: { _id: "$categoryId", count: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((x) => [x._id, x.count]));
  return {
    items: toClient(categories).map((x) => ({
      ...x,
      storeCount: byId.get(x.id) ?? 0,
    })),
  };
}
async function uniqueCategoryName(name, id) {
  const match = await Category.findOne({ name })
    .collation({ locale: "en", strength: 2 })
    .lean();
  if (match && match._id !== id)
    throw ApiError.conflict(
      "A category with this name already exists.",
      "DUPLICATE_CATEGORY",
    );
}
export async function createCategory(user, input) {
  await uniqueCategoryName(input.name);
  const last = await Category.findOne({}).sort({ order: -1 }).lean();
  const id = await uniqueSlug(input.name, (candidate) =>
    Category.exists({ _id: candidate }),
  );
  const category = await Category.create({
    _id: id,
    ...input,
    order: (last?.order ?? 0) + 1,
  });
  await audit(user, `Created category: ${category.name}`);
  return { category: category.toJSON() };
}
export async function updateCategory(user, id, input) {
  const category = await mustFind(Category, id, "Category");
  if (input.name) await uniqueCategoryName(input.name, id);
  if (input.direction) {
    const list = await Category.find({})
      .sort({ order: 1, createdAt: 1, _id: 1 })
      .lean();
    const index = list.findIndex((x) => x._id === id);
    const next = index + (input.direction === "up" ? -1 : 1);
    if (next >= 0 && next < list.length)
      [list[index], list[next]] = [list[next], list[index]];
    await Category.bulkWrite(
      list.map((item, i) => ({
        updateOne: {
          filter: { _id: item._id },
          update: { $set: { order: i } },
        },
      })),
    );
  }
  const { direction: _direction, ...changes } = input;
  if (Object.keys(changes).length)
    await Category.updateOne(
      { _id: id },
      { $set: changes },
      { runValidators: true },
    );
  await audit(user, `Updated category: ${category.name}`);
  return { category: toClient(await Category.findById(id).lean()) };
}
export async function removeCategory(user, id, { replacementId }) {
  const category = await mustFind(Category, id, "Category");
  const count = await Store.countDocuments({ categoryId: id });
  if (replacementId === id)
    throw ApiError.badRequest("Choose a different replacement category.");
  if (count && !replacementId)
    throw ApiError.conflict(
      "Move this category's stores to another category before deleting it.",
      "CATEGORY_IN_USE",
    );
  if (replacementId) {
    await mustFind(Category, replacementId, "Replacement category");
    await Store.updateMany(
      { categoryId: id },
      { $set: { categoryId: replacementId } },
    );
  }
  await Category.deleteOne({ _id: id });
  await audit(
    user,
    `Deleted category: ${category.name}; reassigned ${count} stores`,
  );
}
