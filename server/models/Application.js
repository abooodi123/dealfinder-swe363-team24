/**
 * New-store submissions (FR10) and listing claims (FR11).
 * Owner: Member 3 (creates and corrects them); Member 4 approves or rejects them (FR17).
 *
 * Evidence files: store the uploaded file itself in MongoDB (GridFS) or another
 * protected store and keep its id in `evidence.fileId`. Do not save uploads to
 * the server's disk: Vercel deletes local files between requests.
 */
import mongoose from "mongoose";
import { APPROVAL_STATUSES, schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const evidenceSchema = new mongoose.Schema(
  {
    method: { type: String, enum: ["registration", "email", "dns"], default: "registration" },
    regNumber: { type: String, default: "" },
    fileName: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    /** Id of the stored evidence file (GridFS), when one was uploaded. */
    fileId: { type: String },
    dnsVerified: { type: Boolean, default: false },
    emailVerified: { type: String, default: "" },
    notes: { type: String, default: "", maxlength: 1000 },
  },
  { _id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("app") },
    /** Readable reference shown to users, e.g. "APP-1051" (see services/counter.service.js). */
    ref: { type: String, required: true },
    type: { type: String, enum: ["new", "claim"], required: true },
    storeId: { type: String, required: true, ref: "Store" },
    ownerId: { type: String, required: true, ref: "User" },
    status: { type: String, enum: [...APPROVAL_STATUSES, "withdrawn"], default: "pending" },
    evidence: { type: evidenceSchema, default: () => ({}) },
    createdAt: { type: Date, default: Date.now },
    submittedAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    decidedAt: Date,
    decidedBy: String,
    rejectionReason: { type: String, maxlength: 500 },
    feedback: {
      type: [new mongoose.Schema({ id: String, text: String, done: Boolean }, { _id: false })],
      default: [],
    },
    history: {
      type: [new mongoose.Schema({ at: Date, actor: String, text: String }, { _id: false })],
      default: [],
    },
  },
  schemaOptions(),
);

applicationSchema.index({ ref: 1 }, { unique: true });
applicationSchema.index({ ownerId: 1, updatedAt: -1 });
applicationSchema.index({ status: 1, submittedAt: 1 });
applicationSchema.index({ storeId: 1 });

export const Application = mongoose.model("Application", applicationSchema);
