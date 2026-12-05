/** FR24: filtered analytics calculated from recorded MongoDB activity, never fake counters. */
import { Category, Review, Store, StoreActivity } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { addDays, today } from "../utils/dates.js";

export function analyticsRange(query) {
  const to = query.to ?? today();
  const from = query.from ?? addDays(to, -(query.period - 1));
  if (Boolean(query.from) !== Boolean(query.to))
    throw ApiError.badRequest("Choose both From and To dates.");
  if (
    from > to ||
    to > today() ||
    new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`) > 365 * 86400000
  )
    throw ApiError.badRequest(
      "Choose dates in order, no future dates, and a range of at most one year.",
    );
  return { from, to };
}
export async function analytics(query) {
  const { from, to } = analyticsRange(query);
  const filter = {};
  if (query.storeId) filter._id = query.storeId;
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.storeId && !(await Store.exists({ _id: query.storeId })))
    throw ApiError.notFound("Store not found.");
  if (query.categoryId && !(await Category.exists({ _id: query.categoryId })))
    throw ApiError.notFound("Category not found.");
  const stores = await Store.find(filter).select("name categoryId").lean();
  const ids = stores.map((x) => x._id);
  const activityMatch = {
    storeId: { $in: ids },
    day: { $gte: from, $lte: to },
  };
  const reviewMatch = {
    storeId: { $in: ids },
    createdAt: {
      $gte: new Date(`${from}T00:00:00+03:00`),
      $lt: new Date(`${addDays(to, 1)}T00:00:00+03:00`),
    },
  };
  const [activity, reviews, daily, categories] = await Promise.all([
    StoreActivity.aggregate([
      { $match: activityMatch },
      {
        $group: {
          _id: "$storeId",
          visits: { $sum: "$referrals" },
          couponCopies: { $sum: "$couponCopies" },
        },
      },
    ]),
    Review.aggregate([
      { $match: reviewMatch },
      { $group: { _id: "$storeId", count: { $sum: 1 } } },
    ]),
    StoreActivity.aggregate([
      { $match: activityMatch },
      { $group: { _id: "$day", value: { $sum: "$referrals" } } },
      { $sort: { _id: 1 } },
    ]),
    Category.find({}).select("name").lean(),
  ]);
  const activityMap = new Map(activity.map((x) => [x._id, x]));
  const reviewMap = new Map(reviews.map((x) => [x._id, x.count]));
  const categoryMap = new Map(categories.map((x) => [x._id, x.name]));
  const rows = stores
    .map((s) => ({
      id: s._id,
      name: s.name,
      categoryId: s.categoryId,
      category: categoryMap.get(s.categoryId) ?? "Uncategorized",
      visits: activityMap.get(s._id)?.visits ?? 0,
      couponCopies: activityMap.get(s._id)?.couponCopies ?? 0,
      newReviews: reviewMap.get(s._id) ?? 0,
    }))
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  const totals = rows.reduce(
    (a, r) => ({
      visits: a.visits + r.visits,
      couponCopies: a.couponCopies + r.couponCopies,
      newReviews: a.newReviews + r.newReviews,
      storesWithVisits: a.storesWithVisits + Number(r.visits > 0),
    }),
    { visits: 0, couponCopies: 0, newReviews: 0, storesWithVisits: 0 },
  );
  const byCategory = new Map();
  for (const row of rows)
    byCategory.set(
      row.category,
      (byCategory.get(row.category) ?? 0) + row.visits,
    );
  const values = new Map(daily.map((x) => [x._id, x.value]));
  const points = [];
  for (let d = from; d <= to; d = addDays(d, 1))
    points.push({ day: d, visits: values.get(d) ?? 0 });
  return {
    from,
    to,
    totals,
    stores: rows,
    categories: [...byCategory].map(([name, visits]) => ({ name, visits })),
    points,
  };
}
/** Escape delimiters/quotes and spreadsheet formula prefixes in user-controlled names. */
const csvCell = (value) =>
  `"${String(value)
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replaceAll('"', '""')}"`;
export function analyticsCsv(result) {
  return (
    [
      "Store,Category,Visits,Coupon copies",
      ...result.stores.map((r) =>
        [r.name, r.category, r.visits, r.couponCopies].map(csvCell).join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
