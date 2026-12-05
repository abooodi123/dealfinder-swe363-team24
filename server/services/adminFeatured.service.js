/** FR23: real date windows, valid content and three concurrent items per place. */
import {
  Coupon,
  FeaturedSlot,
  FEATURED_PLACE_CAPACITY,
  Store,
  isPublicStore,
} from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { addDays, today } from "../utils/dates.js";
import { toClient } from "../utils/toClient.js";
import {
  attachStores,
  audit,
  mustFind,
  paged,
  regex,
} from "./adminCommon.service.js";

export async function listFeatured(query) {
  const day = today();
  const filter =
    query.status === "running"
      ? { start: { $lte: day }, end: { $gte: day } }
      : query.status === "scheduled"
        ? { start: { $gt: day } }
        : query.status === "ended"
          ? { end: { $lt: day } }
          : {};
  const result = await attachStores(
    await paged(FeaturedSlot, filter, query, { start: -1 }),
  );
  const coupons = await Coupon.find({
    _id: { $in: result.items.map((x) => x.couponId).filter(Boolean) },
  }).lean();
  result.items = result.items.map((x) => ({
    ...x,
    coupon: toClient(coupons.find((c) => c._id === x.couponId)) ?? null,
  }));
  return { ...result, capacity: FEATURED_PLACE_CAPACITY };
}
export async function featuredOptions(query = {}) {
  const stores = await Store.find({
    approval: "approved",
    listing: "active",
    disabled: false,
    verified: true,
    ...(query.q ? { name: regex(query.q) } : {}),
  })
    .sort({ name: 1 })
    .limit(100)
    .lean();
  const coupons = await Coupon.find({
    storeId: {
      $in: query.storeId ? [query.storeId] : stores.map((x) => x._id),
    },
    active: true,
    expiresAt: { $gte: today() },
  })
    .sort({ expiresAt: 1 })
    .limit(100)
    .lean();
  return { stores: toClient(stores), coupons: toClient(coupons) };
}
export async function scheduleFeatured(user, input) {
  const day = today();
  if (
    input.start < day ||
    input.end < input.start ||
    input.end > addDays(input.start, 89)
  )
    throw ApiError.badRequest(
      "Choose a future or current start and an end within a 90-day window.",
    );
  const store = await mustFind(Store, input.storeId, "Store");
  if (!isPublicStore(store) || !store.verified)
    throw ApiError.conflict(
      "Only verified, active, approved stores can be featured.",
      "INELIGIBLE_CONTENT",
    );
  if (input.kind === "coupon") {
    const coupon = await mustFind(Coupon, input.couponId, "Coupon");
    if (
      coupon.storeId !== input.storeId ||
      !coupon.active ||
      coupon.expiresAt < input.end
    )
      throw ApiError.conflict(
        "The coupon must belong to this store and stay valid for the entire schedule.",
        "INELIGIBLE_CONTENT",
      );
  }
  const overlapping = await FeaturedSlot.find({
    kind: input.kind,
    location: input.location,
    start: { $lte: input.end },
    end: { $gte: input.start },
  }).lean();
  if (
    overlapping.some((x) =>
      input.kind === "store"
        ? x.storeId === input.storeId
        : x.couponId === input.couponId,
    )
  )
    throw ApiError.conflict(
      "This item already has an overlapping feature in this place.",
      "DUPLICATE_FEATURE",
    );
  for (let d = input.start; d <= input.end; d = addDays(d, 1)) {
    if (
      overlapping.filter((x) => x.start <= d && x.end >= d).length >=
      FEATURED_PLACE_CAPACITY
    )
      throw ApiError.conflict(
        `All three places are taken on ${d}. Choose other dates or end a feature.`,
        "FEATURE_CAPACITY",
      );
  }
  const slot = await FeaturedSlot.create({
    ...input,
    couponId: input.kind === "coupon" ? input.couponId : undefined,
  });
  await audit(
    user,
    `Featured ${input.kind}: ${store.name} (${input.start} to ${input.end})`,
  );
  return { slot: slot.toJSON() };
}
export async function endFeatured(user, id, input) {
  const slot = await mustFind(FeaturedSlot, id, "Featured item");
  const yesterday = addDays(today(), -1);
  if (input.action === "remove" || slot.start > yesterday)
    await FeaturedSlot.deleteOne({ _id: id });
  else await FeaturedSlot.updateOne({ _id: id }, { $set: { end: yesterday } });
  await audit(
    user,
    `${input.action === "remove" ? "Removed" : "Ended"} featured item ${id}`,
  );
}
