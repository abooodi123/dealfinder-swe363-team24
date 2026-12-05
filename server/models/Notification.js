/** In-app notifications shown in the navbar bell (any member can create them). */
import mongoose from "mongoose";
import { schemaOptions } from "./shared.js";
import { newId } from "../utils/ids.js";

const notificationSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => newId("ntf") },
    userId: { type: String, required: true, ref: "User" },
    text: { type: String, required: true, maxlength: 160 },
    sub: { type: String, default: "", maxlength: 200 },
    /** Front-end path to open, e.g. "/portal/stores/urban-nest". */
    link: { type: String, default: "/" },
    at: { type: Date, default: Date.now },
    read: { type: Boolean, default: false },
  },
  schemaOptions(),
);

notificationSchema.index({ userId: 1, at: -1 });

export const Notification = mongoose.model("Notification", notificationSchema);
