/**
 * Request validation with Zod schemas.
 *
 *   router.get("/stores", validate({ query: listStoresQuery }), controller.list);
 *
 * Checks `req.params`, `req.query` and `req.body` against the schemas. Invalid input
 * stops the request with 400 VALIDATION_ERROR and a list of field errors:
 *
 *   { "error": { "code": "VALIDATION_ERROR", "message": "Some fields are not valid.",
 *                "details": [{ "field": "price", "message": "Use 1, 2 or 3." }] } }
 *
 * Valid, cleaned-up values (trimmed, converted to numbers ...) are put in `req.valid`:
 *   const { q, page } = req.valid.query;
 */
import { ApiError } from "../utils/ApiError.js";

/** Turns Zod issues into [{ field, message }]. */
export function zodDetails(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.path.join(".") || "(request)",
    message: issue.message,
  }));
}

/**
 * @param {{ params?: import("zod").ZodType, query?: import("zod").ZodType, body?: import("zod").ZodType }} schemas
 */
export function validate(schemas) {
  return function validateRequest(req, _res, next) {
    const valid = {};
    const details = [];
    for (const part of ["params", "query", "body"]) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
      } else {
        for (const d of zodDetails(result.error)) details.push({ ...d, in: part });
      }
    }
    if (details.length) throw new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", details);
    req.valid = valid;
    next();
  };
}
