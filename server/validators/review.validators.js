/**
 * Input rules for reviews (Member 2, FR07). Same rules as the Write a review page.
 */
import { z } from "zod";

/** Reviews may not contain links, email addresses or phone numbers (W05-2). */
const hasContactDetails = (text) =>
  /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|sa|biz|io|co)\b)/i.test(text) ||
  /[^\s@]+@[^\s@]+\.[^\s@]+/.test(text) ||
  /(\+?\d[\d\s().-]{7,}\d)/.test(text);

const rating = z.number().int().min(1, "Choose 1 to 5 stars.").max(5, "Choose 1 to 5 stars.");

const comment = z
  .string()
  .trim()
  .min(10, "Write at least 10 characters.")
  .max(1000, "Reviews can be at most 1,000 characters.")
  .refine((text) => !hasContactDetails(text), "Remove links, email addresses and phone numbers.");

export const reviewIdParams = z.object({ id: z.string().regex(/^[\w-]{1,80}$/, "Not a valid review id.") });

/** POST /api/stores/:id/reviews */
export const createReviewBody = z.object({ rating, comment });

/** PATCH /api/reviews/:id */
export const updateReviewBody = createReviewBody
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Send a rating or a comment to change.");

/** POST /api/reviews/:id/reports */
export const reportBody = z
  .object({
    reason: z.enum(["Spam or fake", "Offensive or abusive", "Not about this store", "Contains personal information", "Other"]),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.reason !== "Other" || v.note, { path: ["note"], message: "Tell us briefly what is wrong." });
