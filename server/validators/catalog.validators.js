/**
 * Input rules for the public catalog routes (Zod schemas, used with validate()).
 * Unknown query parameters are ignored; known ones must be valid.
 */
import { z } from "zod";

/** Store ids are slugs: lower-case letters, digits and dashes ("urban-nest"). */
export const storeId = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Store ids use lower-case letters, digits and dashes.");

const recordId = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[A-Za-z0-9_-]+$/, "Not a valid id.");

/** "1", "true" or "yes" -> true; "0", "false", "no" or nothing -> false. */
const booleanFlag = z
  .enum(["1", "0", "true", "false", "yes", "no", ""], { error: "Use 1 or 0." })
  .optional()
  .transform((v) => v === "1" || v === "true" || v === "yes");

export const storeIdParams = z.object({ id: storeId });
export const couponIdParams = z.object({ id: recordId });

/** GET /api/stores */
export const listStoresQuery = z.object({
  q: z.string().trim().max(100, "Search text can be at most 100 characters.").optional().default(""),
  category: storeId.optional().or(z.literal("").transform(() => undefined)),
  price: z
    .enum(["1", "2", "3", ""], { error: "Use 1 ($), 2 ($$) or 3 ($$$)." })
    .optional()
    .transform((v) => (v ? Number(v) : undefined)),
  verified: booleanFlag,
  sort: z
    .enum(["rating-desc", "rating-asc", "reviews"], { error: "Use rating-desc, rating-asc or reviews." })
    .optional()
    .default("rating-desc"),
  page: z.coerce.number({ error: "Use a whole number." }).int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number({ error: "Use a whole number." }).int().min(1).max(50).optional().default(12),
});

/** GET /api/featured */
export const featuredQuery = z.object({
  location: z.enum(["home", "explore"], { error: "Use home or explore." }),
});
