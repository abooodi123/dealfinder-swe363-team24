/**
 * Input rules for accounts (Member 2). Same rules as the sign-up page (src/lib/format.ts).
 */
import { z } from "zod";

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address, like name@example.com.");

export const newPassword = z
  .string()
  .max(200)
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/,
    "Use at least 8 characters with upper and lower case letters, a number and a symbol.",
  );

const password = z.string().min(1, "Enter your password.").max(200);

export const name = z.string().trim().min(2, "Use at least 2 characters.").max(80);

export const businessName = z.string().trim().min(2, "Enter your business name.").max(120);

/** 9 to 15 digits; spaces, dashes, brackets and a leading + are allowed. */
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]+$/, "Use 9 to 15 digits, for example +966 50 123 4567.")
  .refine((v) => /^\d{9,15}$/.test(v.replace(/\D/g, "")), "Use 9 to 15 digits, for example +966 50 123 4567.");

/** POST /api/auth/register - shoppers (FR01) and store owners (FR09) */
export const registerBody = z
  .object({
    name,
    email,
    password: newPassword,
    role: z.enum(["shopper", "owner"]).default("shopper"),
    businessName: businessName.optional(),
    phone: phone.optional(),
    acceptTerms: z.literal(true, { error: "Please accept the Terms of Use." }),
  })
  .refine((v) => v.role !== "owner" || v.businessName, { path: ["businessName"], message: "Enter your business name." })
  .refine((v) => v.role !== "owner" || v.phone, { path: ["phone"], message: "Enter a phone number." });

/** POST /api/auth/login */
export const loginBody = z.object({ email, password });

const token = z.string().regex(/^[\w-]{20,100}$/, "This link is not valid.");

/** POST /api/auth/activate */
export const activateBody = z.object({ token });

/** POST /api/auth/forgot-password */
export const forgotPasswordBody = z.object({ email });

/** POST /api/auth/reset-password */
export const resetPasswordBody = z.object({ token, password: newPassword });

/** PATCH /api/me - change your details (business name and phone are for store owners) */
export const updateProfileBody = z
  .object({ name: name.optional(), businessName: businessName.optional(), phone: phone.optional() })
  .refine((v) => Object.keys(v).length > 0, "Send at least one field to change.");

/** PUT /api/me/email */
export const changeEmailBody = z.object({ email, password });

/** PUT /api/me/password */
export const changePasswordBody = z.object({ currentPassword: password, newPassword });

/** DELETE /api/me */
export const deleteAccountBody = z.object({ password });
