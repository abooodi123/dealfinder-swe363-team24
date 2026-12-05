/**
 * One-time links for account activation and password reset. Owner: Member 2 (FR01).
 * `_id` is the hash of the token in the link. MongoDB deletes expired tokens.
 */
import mongoose from "mongoose";
import { schemaOptions } from "./shared.js";

const accountTokenSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, ref: "User" },
    purpose: { type: String, enum: ["activate", "reset"], required: true },
    expiresAt: { type: Date, required: true },
  },
  schemaOptions(),
);

accountTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
accountTokenSchema.index({ userId: 1, purpose: 1 });

export const AccountToken = mongoose.model("AccountToken", accountTokenSchema);
