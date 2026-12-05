/** Member 4: validate every administrator input before it reaches a service. */
import { z } from "zod";
import { CATEGORY_ICONS } from "../models/shared.js";
import { isDayString } from "../utils/dates.js";

const id = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid record id.");
const text = (min, max) => z.string().trim().min(min).max(max);
const day = z
  .string()
  .refine(isDayString, "Use a real date in YYYY-MM-DD format.");
const page = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const q = text(0, 100).default("");
export const recordParams = z.object({ id });
// Vercel forwards rewrite metadata such as ?path=admin/dashboard. These GET
// endpoints use no query inputs; discard extras, like our other GET schemas.
export const emptyQuery = z.object({});
export const emptyBody = z.object({}).strict();
export const listQuery = z.object({ ...page, q });
export const applicationQuery = listQuery.extend({
  status: z
    .enum(["all", "pending", "needs_changes", "decided"])
    .default("pending"),
  type: z.enum(["all", "new", "claim"]).default("all"),
});
export const catalogQuery = listQuery.extend({
  categoryId: id.optional(),
  status: z
    .enum(["all", "active", "hidden", "closed", "disabled", "pending"])
    .default("all"),
});
export const reviewQuery = listQuery.extend({
  status: z.enum(["all", "reported", "hidden"]).default("reported"),
});
export const supportQuery = listQuery.extend({
  status: z.enum(["all", "open", "answered", "closed"]).default("all"),
});
export const featuredQuery = listQuery.extend({
  status: z.enum(["all", "running", "scheduled", "ended"]).default("all"),
});
export const featuredOptionsQuery = listQuery.extend({
  storeId: id.optional(),
});
export const decisionBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }).strict(),
  z.object({ action: z.literal("reject"), reason: text(3, 500) }).strict(),
  z
    .object({
      action: z.literal("request_changes"),
      items: z.array(text(3, 300)).min(1).max(10),
    })
    .strict(),
]);
const website = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((v) => /^https:\/\//i.test(v), "Use an HTTPS website address.");
export const storeBody = z
  .object({
    name: text(2, 80),
    description: text(1, 300),
    websiteUrl: website,
    categoryId: id,
    priceLevel: z.number().int().min(1).max(3),
    keywords: z.array(text(1, 30)).max(8).default([]),
    ownerEmail: z.union([z.literal(""), z.email()]).default(""),
    contactEmail: z.union([z.literal(""), z.email()]).default(""),
    verified: z.boolean().default(true),
  })
  .strict();
export const storeActionBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("disable"), reason: text(3, 500) }).strict(),
  z.object({ action: z.literal("restore") }).strict(),
]);
export const deleteStoreBody = z.object({ confirmName: text(1, 80) }).strict();
export const categoryBody = z
  .object({ name: text(1, 30), icon: z.enum(CATEGORY_ICONS).default("Tag") })
  .strict();
export const categoryPatch = z
  .object({
    name: text(1, 30).optional(),
    icon: z.enum(CATEGORY_ICONS).optional(),
    hidden: z.boolean().optional(),
    direction: z.enum(["up", "down"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Specify a change.");
export const deleteCategoryBody = z
  .object({ replacementId: id.optional() })
  .strict();
export const moderationBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("keep") }).strict(),
  z.object({ action: z.literal("hide"), reason: text(3, 150) }).strict(),
  z.object({ action: z.literal("restore") }).strict(),
  z.object({ action: z.literal("delete"), confirm: z.literal(true) }).strict(),
]);
export const featuredBody = z
  .object({
    kind: z.enum(["store", "coupon"]),
    location: z.enum(["home", "explore"]),
    storeId: id,
    couponId: id.optional(),
    start: day,
    end: day,
  })
  .strict()
  .refine((v) => v.kind !== "coupon" || Boolean(v.couponId), {
    path: ["couponId"],
    message: "Choose a coupon.",
  });
export const featuredActionBody = z
  .object({ action: z.enum(["end", "remove"]) })
  .strict();
export const analyticsQuery = z.object({
  from: day.optional(),
  to: day.optional(),
  period: z.coerce
    .number()
    .pipe(z.union([z.literal(7), z.literal(30), z.literal(90)]))
    .default(30),
  storeId: id.optional(),
  categoryId: id.optional(),
});
export const supportReplyBody = z.object({ text: text(1, 2000) }).strict();
export const supportStatusBody = z
  .object({ status: z.enum(["open", "closed"]) })
  .strict();
