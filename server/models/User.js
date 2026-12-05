/**
 * Shoppers, store owners and administrators. Owner: Member 2 (FR01, FR09).
 * Passwords are stored only as a hash (`passwordHash`), never in plain text,
 * and the hash is never sent to the browser.
 */
import mongoose from "mongoose";
import { ROLES, schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("usr") },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    /** Hash of the password (e.g. bcrypt). Not returned by queries unless selected with "+passwordHash". */
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, default: "shopper" },
    activated: { type: Boolean, default: false },
    suspended: { type: Boolean, default: false },
    /** Store ids saved by a shopper (FR06). */
    favorites: { type: [String], default: [] },
    phone: { type: String, trim: true, maxlength: 30 },
    businessName: { type: String, trim: true, maxlength: 120 },
  },
  { ...schemaOptions(["passwordHash"]), timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1 });

export const User = mongoose.model("User", userSchema);
