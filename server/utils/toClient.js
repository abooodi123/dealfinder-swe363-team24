/**
 * Converts a MongoDB document into the JSON shape the React front end expects
 * (the interfaces in src/lib/types.ts):
 *
 *   - `_id` becomes `id`, and Mongoose's `__v` is removed
 *   - Date values become numbers (milliseconds since 1970), like `Date.now()`
 *   - nested objects and arrays are converted the same way
 *
 * Every model uses it for `toJSON`, and services call it on `.lean()` results.
 */
export function toClient(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.getTime();
  if (Array.isArray(value)) return value.map(toClient);
  if (typeof value === "object") {
    // ObjectId, Decimal128 and Buffer values: keep their string form.
    if (typeof value.toHexString === "function") return value.toHexString();
    if (value._bsontype) return String(value);
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (key === "__v") continue;
      if (key === "_id") {
        if (!("id" in value)) out.id = toClient(v);
        continue;
      }
      out[key] = toClient(v);
    }
    return out;
  }
  return value;
}

/** Same as toClient, then removes the listed fields (e.g. password hashes). */
export function toClientWithout(value, fields) {
  const out = toClient(value);
  if (out && typeof out === "object") for (const f of fields) delete out[f];
  return out;
}
