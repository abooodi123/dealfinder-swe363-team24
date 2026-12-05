/**
 * Accounts: sign up and log in (Member 2, FR01 and FR09).
 */
import { User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { env } from "../config/env.js";
import { createLink, useLink } from "./link.service.js";
import { endAllSessions } from "./session.service.js";

/** Creates an inactive shopper or store owner account and its activation link. */
export async function register({ password, acceptTerms, ...fields }) {
  if (await User.exists({ email: fields.email })) {
    throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.");
  }
  const user = await User.create({ ...fields, passwordHash: await hashPassword(password), activated: false });
  return { user, activationLink: await createLink(user._id, "activate") };
}

/** Returns the user when the email and password are correct and the account may log in. */
export async function login(email, password) {
  const user = await User.findOne({ email }).select("+passwordHash");
  // Same message for an unknown email and a wrong password: do not reveal who has an account.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "The email or password is not correct.");
  }
  if (user.suspended) throw new ApiError(403, "ACCOUNT_SUSPENDED", "This account is suspended.");
  if (!user.activated) {
    // The password was correct, so this person may get a new activation link.
    const activationLink = await createLink(user._id, "activate");
    throw new ApiError(403, "ACCOUNT_NOT_ACTIVATED", "Activate your account first.", { activationLink });
  }
  return user;
}

/** Activates the account from its link. */
export async function activate(token) {
  const userId = await useLink(token, "activate");
  await User.updateOne({ _id: userId }, { activated: true });
}

/** Creates a reset link. Returns it only when EMAIL_LINKS_IN_RESPONSE is on. */
export async function forgotPassword(email) {
  const user = await User.findOne({ email });
  if (!user) return null; // same answer as for a real account
  const resetLink = await createLink(user._id, "reset");
  return env.EMAIL_LINKS_IN_RESPONSE ? resetLink : null;
}

/** Sets a new password from a reset link and logs the account out everywhere. */
export async function resetPassword(token, password) {
  const userId = await useLink(token, "reset");
  await User.updateOne({ _id: userId }, { passwordHash: await hashPassword(password) });
  await endAllSessions(userId);
}
