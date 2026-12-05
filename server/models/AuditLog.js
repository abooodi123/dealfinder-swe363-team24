/** Administrator activity log (who did what, when). Owner: Member 4. */
import mongoose from "mongoose";
import { schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const auditLogSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("log") },
    at: { type: Date, default: Date.now },
    /** Name of the person who acted. */
    actor: { type: String, required: true },
    /** User id of the person who acted, when known. */
    actorId: { type: String, ref: "User" },
    text: { type: String, required: true, maxlength: 300 },
  },
  schemaOptions(),
);

auditLogSchema.index({ at: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
