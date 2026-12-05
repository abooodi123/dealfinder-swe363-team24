import {
  Application,
  AuditLog,
  FeaturedSlot,
  Review,
  Store,
  StoreActivity,
  SupportTicket,
  PUBLIC_STORE_FILTER,
} from "../models/index.js";
import { addDays, today } from "../utils/dates.js";
import { toClient } from "../utils/toClient.js";

export async function dashboard() {
  const day = today();
  const [
    pending,
    reported,
    support,
    liveStores,
    featured,
    visits,
    applications,
    tickets,
    log,
  ] = await Promise.all([
    Application.countDocuments({ status: "pending" }),
    Review.countDocuments({ status: "visible", "flags.0": { $exists: true } }),
    SupportTicket.countDocuments({ adminUnread: true }),
    Store.countDocuments(PUBLIC_STORE_FILTER),
    FeaturedSlot.countDocuments({ start: { $lte: day }, end: { $gte: day } }),
    StoreActivity.aggregate([
      { $match: { day: { $gte: addDays(day, -29), $lte: day } } },
      { $group: { _id: null, count: { $sum: "$referrals" } } },
    ]),
    Application.find({ status: "pending" })
      .sort({ submittedAt: 1 })
      .limit(5)
      .lean(),
    SupportTicket.find({ adminUnread: true })
      .sort({ updatedAt: 1 })
      .limit(5)
      .lean(),
    AuditLog.find({}).sort({ at: -1 }).limit(20).lean(),
  ]);
  return {
    counts: {
      pending,
      reported,
      support,
      liveStores,
      featured,
      visits30: visits[0]?.count ?? 0,
    },
    applications: toClient(applications),
    tickets: toClient(tickets),
    log: toClient(log),
  };
}
