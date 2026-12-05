/** FR22: moderate reviews and keep cached public ratings correct. */
import { Review, Store } from "../models/index.js";
import { recalculateStoreRating } from "./rating.service.js";
import {
  attachStores,
  audit,
  mustFind,
  notify,
  paged,
  regex,
  relatedStoreIds,
} from "./adminCommon.service.js";

export async function listReviews(query) {
  const filter = {};
  if (query.status === "reported")
    Object.assign(filter, { status: "visible", "flags.0": { $exists: true } });
  if (query.status === "hidden") filter.status = "hidden";
  if (query.q)
    filter.$or = [
      { comment: regex(query.q) },
      { userName: regex(query.q) },
      { storeId: { $in: await relatedStoreIds(query.q) } },
    ];
  return attachStores(await paged(Review, filter, query));
}
async function detachImportedRating(review) {
  if (!review.inBase) return;
  const store = await mustFind(Store, review.storeId, "Store");
  const count = Math.max(0, store.baseCount - 1);
  const sum = Math.max(0, store.baseRating * store.baseCount - review.rating);
  await Store.updateOne(
    { _id: store._id },
    {
      $set: {
        baseCount: count,
        baseRating: count ? Math.min(5, sum / count) : 0,
      },
    },
  );
}
export async function moderateReview(user, id, input) {
  const review = await mustFind(Review, id, "Review");
  if (["hide", "delete"].includes(input.action))
    await detachImportedRating(review);
  if (input.action === "delete") await Review.deleteOne({ _id: id });
  else {
    const patch =
      input.action === "keep"
        ? { flags: [] }
        : input.action === "hide"
          ? { status: "hidden", inBase: false, modNote: input.reason }
          : { status: "visible", modNote: "", flags: [] };
    await Review.updateOne({ _id: id }, { $set: patch });
  }
  const rating = await recalculateStoreRating(review.storeId);
  if (["hide", "delete", "restore"].includes(input.action))
    await notify(
      review.userId,
      `Review ${input.action === "hide" ? "hidden" : input.action === "delete" ? "deleted" : "restored"}`,
      input.reason ?? "Your review was moderated by DealFinder.",
      `/stores/${review.storeId}`,
    );
  await audit(user, `${input.action} review ${id}`);
  return { rating };
}
