/** FR16 administrator side: replies/status changes persist for the owner portal. */
import { SupportTicket } from "../models/index.js";
import { toClient } from "../utils/toClient.js";
import {
  attachStores,
  audit,
  mustFind,
  notify,
  paged,
  regex,
  safeOwner,
} from "./adminCommon.service.js";

export async function listTickets(query) {
  const filter = {};
  if (query.status !== "all") filter.status = query.status;
  if (query.q)
    filter.$or = [
      { subject: regex(query.q) },
      { ref: regex(query.q) },
      { topic: regex(query.q) },
    ];
  return attachStores(
    await paged(SupportTicket, filter, query, { updatedAt: -1 }),
  );
}
export async function ticketDetail(id) {
  const ticket = await SupportTicket.findByIdAndUpdate(
    id,
    { $set: { adminUnread: false } },
    { returnDocument: "after" },
  ).lean();
  if (!ticket) await mustFind(SupportTicket, id, "Support ticket");
  return { ticket: toClient(ticket), owner: await safeOwner(ticket.ownerId) };
}
export async function replyTicket(user, id, { text }) {
  const ticket = await mustFind(SupportTicket, id, "Support ticket");
  const updated = await SupportTicket.findByIdAndUpdate(
    id,
    {
      $push: {
        messages: { from: "admin", name: user.name, text, at: new Date() },
      },
      $set: {
        status: "answered",
        ownerUnread: true,
        adminUnread: false,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  await notify(
    ticket.ownerId,
    "Support replied to your request",
    `${ticket.ref}: ${ticket.subject}`,
    `/portal/support/${id}`,
  );
  await audit(user, `Replied to support request ${ticket.ref}`);
  return { ticket: updated.toJSON() };
}
export async function ticketStatus(user, id, { status }) {
  const ticket = await mustFind(SupportTicket, id, "Support ticket");
  const updated = await SupportTicket.findByIdAndUpdate(
    id,
    {
      $set: {
        status,
        ownerUnread: true,
        adminUnread: false,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
  await notify(
    ticket.ownerId,
    `Support request ${status}`,
    ticket.ref,
    `/portal/support/${id}`,
  );
  await audit(
    user,
    `${status === "closed" ? "Closed" : "Reopened"} support request ${ticket.ref}`,
  );
  return { ticket: updated.toJSON() };
}
