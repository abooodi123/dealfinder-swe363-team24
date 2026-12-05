/**
 * Readable sequential numbers for references such as APP-1051 and SUP-1052.
 * Safe when two requests arrive at the same time (one atomic $inc in MongoDB).
 *
 *   const ref = `APP-${await nextNumber()}`;
 */
import { Counter } from "../models/index.js";

export async function nextNumber(name = "seq") {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after", lean: true },
  );
  return counter.value;
}
