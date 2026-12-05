/**
 * Counters for readable reference numbers (APP-1051, SUP-1052 ...).
 * Use `nextNumber()` from services/counter.service.js.
 */
import mongoose from "mongoose";

const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    value: { type: Number, default: 0 },
  },
  { versionKey: false },
);

export const Counter = mongoose.model("Counter", counterSchema);
