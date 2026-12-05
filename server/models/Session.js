/**
 * Login sessions. Owner: Member 2 (FR01).
 * `_id` is the hash of the token in the session cookie. MongoDB deletes a session
 * automatically when `expiresAt` has passed.
 */
import mongoose from "mongoose";
import { schemaOptions } from "./shared.js";

const sessionSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, ref: "User" },
    expiresAt: { type: Date, required: true },
  },
  schemaOptions(),
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1 });

export const Session = mongoose.model("Session", sessionSchema);
