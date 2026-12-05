/**
 * Store owner support requests (FR16).
 * Owner: Member 3 (owner side); Member 4 answers them (admin side).
 */
import mongoose from "mongoose";
import { schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const messageSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => newId("msg") },
    from: { type: String, enum: ["owner", "admin"], required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 2000 },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const supportTicketSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("tkt") },
    /** Readable reference, e.g. "SUP-2203". */
    ref: { type: String, required: true },
    ownerId: { type: String, required: true, ref: "User" },
    storeId: { type: String, ref: "Store" },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    topic: { type: String, required: true, trim: true, maxlength: 60 },
    status: { type: String, enum: ["open", "answered", "closed"], default: "open" },
    messages: { type: [messageSchema], default: [] },
    ownerUnread: { type: Boolean, default: false },
    adminUnread: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  schemaOptions(),
);

supportTicketSchema.index({ ref: 1 }, { unique: true });
supportTicketSchema.index({ ownerId: 1, updatedAt: -1 });
supportTicketSchema.index({ status: 1, updatedAt: -1 });

export const SupportTicket = mongoose.model("SupportTicket", supportTicketSchema);
