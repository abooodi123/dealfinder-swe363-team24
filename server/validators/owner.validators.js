/**
 * Input rules for the store owner portal (Member 3, FR10-FR16).
 * The limits match the forms in src/pages/owner.tsx, ownerParts.tsx and ownerTools.tsx,
 * so the server gives the same messages the pages show.
 */
import { z } from "zod";
import { isDayString } from "../utils/dates.js";

/* ------------------------------------------------------------------ */
/* Shared pieces                                                        */
/* ------------------------------------------------------------------ */

const id = z.string().trim().min(1, "Required.").max(80);

export const idParams = z.object({ id });
export const feedbackParams = z.object({ id, feedbackId: id });

/** The rules of src/lib/format.ts isValidWebsite(): https, a dot in the host, no spaces. */
export function isHttpsWebsite(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".") && !/\s/.test(value);
  } catch {
    return false;
  }
}

/** "https://www.Shop.sa/x" -> "shop.sa" ("" when it is not a URL). */
export function hostOf(url) {
  try {
    return new URL(String(url).trim()).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Links, emails and phone numbers are not allowed in public text (same rule as format.ts). */
export const containsContactDetails = (text) =>
  /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|sa|biz|io|co)\b)/i.test(text) ||
  /[^\s@]+@[^\s@]+\.[^\s@]+/.test(text) ||
  /(\+?\d[\d\s().-]{7,}\d)/.test(text);

/** Keywords arrive as a list or as "lamps, home decor"; they are stored lower-case without duplicates. */
const keywords = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => (Array.isArray(v) ? v : v.split(",")))
  .transform((list) => Array.from(new Set(list.map((k) => String(k).trim().toLowerCase()).filter(Boolean))))
  .refine((list) => list.length >= 1, "Add at least one keyword shoppers might search for.")
  .refine((list) => list.length <= 10, "Use at most 10 keywords.")
  .refine((list) => list.every((k) => k.length <= 30), "Each keyword must be under 30 characters.");

/** Store profile fields (FR10 submission, FR12 editing). */
const storeFields = {
  name: z.string().trim().min(2, "Enter the store name (at least 2 characters).").max(60, "Keep the name under 60 characters."),
  websiteUrl: z
    .string()
    .trim()
    .refine(isHttpsWebsite, "Enter the full website address starting with https://, e.g. https://mystore.sa"),
  description: z
    .string()
    .trim()
    .min(20, "Describe what you sell in at least 20 characters.")
    .max(300, "Keep the description under 300 characters."),
  categoryId: z.string().trim().min(1, "Choose the category that fits the store best.").max(40),
  priceLevel: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2), z.literal(3)], { error: "Use 1, 2 or 3." })),
  keywords,
  contactEmail: z
    .string()
    .trim()
    .max(254)
    .refine((v) => v === "" || EMAIL_RE.test(v), "Enter a valid email address or leave it empty."),
};

export const storeDetailsBody = z.object({ ...storeFields, contactEmail: storeFields.contactEmail.optional().default("") }).strict();

/** Editing: every field is optional (no defaults, so unsent fields stay as they are), but at least one must be sent. */
export const updateStoreBody = z
  .object(storeFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change.");

export const listingBody = z.object({ listing: z.enum(["active", "hidden", "closed"], { error: "Use active, hidden or closed." }) }).strict();

/* ------------------------------------------------------------------ */
/* Ownership evidence (FR10, FR11)                                       */
/* ------------------------------------------------------------------ */

export const evidenceBody = z
  .object({
    method: z.enum(["registration", "email", "dns"], { error: "Choose how you prove ownership." }),
    regNumber: z.string().trim().optional().default(""),
    /** Id returned by POST /api/portal/evidence (registration certificate). */
    fileId: z.string().trim().max(40).optional(),
    emailVerified: z.string().trim().max(254).optional().default(""),
    notes: z.string().trim().max(300, "Keep the notes under 300 characters.").optional().default(""),
  })
  .strict()
  .superRefine((ev, ctx) => {
    if (ev.method === "registration") {
      if (!/^\d{10}$/.test(ev.regNumber)) {
        ctx.addIssue({ code: "custom", path: ["regNumber"], message: "The commercial registration number has exactly 10 digits." });
      }
      if (!ev.fileId) {
        ctx.addIssue({ code: "custom", path: ["fileId"], message: "Upload the registration certificate (PDF, PNG or JPG, up to 4 MB)." });
      }
    } else if (ev.method === "email") {
      if (!EMAIL_RE.test(ev.emailVerified)) {
        ctx.addIssue({ code: "custom", path: ["emailVerified"], message: "Enter an email address on your store's domain." });
      }
    }
  });

export const newStoreBody = z
  .object({
    store: storeDetailsBody,
    evidence: evidenceBody,
    confirmed: z.literal(true, { error: "Please confirm that you own or are authorised to manage this store." }),
  })
  .strict();

/** Same rule as the claim form: optional +, then 9-16 digits, spaces or dashes. */
const PHONE_RE = /^\+?[\d\s-]{9,16}$/;
export const CLAIM_POSITIONS = ["Owner", "Manager or employee", "Authorised agency"];

export const claimBody = z
  .object({
    storeId: id,
    phone: z.string().trim().regex(PHONE_RE, "Enter a phone number we can call, e.g. +966 50 123 4567."),
    position: z.enum(CLAIM_POSITIONS, { error: "Choose your role at the store." }),
    evidence: evidenceBody,
    confirmed: z.literal(true, { error: "Please confirm that you are authorised to manage this store." }),
  })
  .strict();

export const dnsCheckBody = z
  .object({ websiteUrl: z.string().trim().refine(isHttpsWebsite, "Enter the full website address starting with https://") })
  .strict();

/* ------------------------------------------------------------------ */
/* Applications (FR13)                                                  */
/* ------------------------------------------------------------------ */

export const APPLICATION_FILTERS = ["all", "review", "changes", "approved", "closed"];
export const applicationsQuery = z.object({ status: z.enum(APPLICATION_FILTERS).optional().default("all") });

export const feedbackBody = z.object({ done: z.boolean({ error: "Send done: true or false." }) }).strict();

export const resubmitBody = z
  .object({
    /** New-store applications send the corrected store details; claims only send evidence. */
    store: storeDetailsBody.optional(),
    evidence: evidenceBody,
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Coupons (FR14)                                                       */
/* ------------------------------------------------------------------ */

const day = z.string().trim().refine(isDayString, "Use a date written as YYYY-MM-DD.");

const couponFields = {
  storeId: id,
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{4,15}$/, "Use 4 to 15 letters or numbers, without spaces.")),
  title: z.string().trim().min(5, "Write a short title (at least 5 characters).").max(60, "Keep the title under 60 characters."),
  description: z.string().trim().max(160, "Keep the conditions under 160 characters."),
  kind: z.enum(["percent", "fixed"], { error: "Choose percent or fixed." }),
  value: z.coerce.number({ error: "Enter the discount amount." }).int("Use a whole number.").positive("Enter the discount amount."),
  expiresAt: day,
  active: z.boolean({ error: "Send active: true or false." }),
};

function couponValueRule(v, ctx) {
  if (v.kind === "percent" && v.value > 90) ctx.addIssue({ code: "custom", path: ["value"], message: "A percentage discount can be at most 90%." });
  if (v.kind === "fixed" && v.value > 10000) ctx.addIssue({ code: "custom", path: ["value"], message: "A fixed discount can be at most 10,000 SAR." });
}

export const createCouponBody = z
  .object({ ...couponFields, description: couponFields.description.optional().default(""), active: couponFields.active.optional().default(true) })
  .strict()
  .superRefine(couponValueRule);

/** Editing: any field (no defaults, so unsent fields stay as they are); kind and value are checked in the service. */
export const updateCouponBody = z
  .object(couponFields)
  .omit({ storeId: true })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change.");

export const COUPON_STATES = ["all", "live", "paused", "expired"];
export const couponsQuery = z.object({
  storeId: id.optional(),
  status: z.enum(COUPON_STATES).optional().default("all"),
});

/* ------------------------------------------------------------------ */
/* Reviews: owner replies and reports                                   */
/* ------------------------------------------------------------------ */

export const REPORT_REASONS = ["Spam or fake", "Offensive or abusive", "Not about this store", "Contains personal information"];

export const reviewsQuery = z.object({ storeId: id.optional() });

export const replyBody = z
  .object({
    text: z
      .string()
      .trim()
      .min(5, "Write at least 5 characters.")
      .max(500, "Keep the reply under 500 characters.")
      .refine((t) => !containsContactDetails(t), "Replies cannot contain links, emails or phone numbers."),
  })
  .strict();

export const reportBody = z
  .object({
    reason: z.enum(REPORT_REASONS, { error: "Choose a reason." }),
    note: z.string().trim().max(300, "Keep the note under 300 characters.").optional().default(""),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Analytics                                                            */
/* ------------------------------------------------------------------ */

export const analyticsQuery = z.object({
  storeId: id.optional(),
  days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)], { error: "Use 7, 30 or 90." })).optional().default(30),
});

/* ------------------------------------------------------------------ */
/* Support (FR16, owner side)                                          */
/* ------------------------------------------------------------------ */

export const SUPPORT_TOPICS = ["Verification", "Listing", "Ownership", "Coupons", "Reviews", "Account", "Other"];

export const ticketsQuery = z.object({ status: z.enum(["all", "open", "answered", "closed"]).optional().default("all") });

export const createTicketBody = z
  .object({
    topic: z.enum(SUPPORT_TOPICS, { error: "Choose a topic so the right person answers." }),
    storeId: z.string().trim().max(80).optional().default(""),
    subject: z.string().trim().min(5, "Write a short subject (at least 5 characters).").max(80, "Keep the subject under 80 characters."),
    message: z
      .string()
      .trim()
      .min(20, "Describe the problem in at least 20 characters.")
      .max(1000, "Keep the message under 1000 characters."),
  })
  .strict();

export const ticketMessageBody = z
  .object({ text: z.string().trim().min(2, "Write a message first.").max(1000, "Keep the message under 1000 characters.") })
  .strict();
