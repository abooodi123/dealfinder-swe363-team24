/**
 * Accounts: sign up and log in (Member 2, FR01 and FR09).
 */
import { User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, verifyPassword } from "../utils/password.js";

/** Creates an inactive shopper or store owner account. */
export async function register({ password, acceptTerms, ...fields }) {
  if (await User.exists({ email: fields.email })) {
    throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.");
  }
  return User.create({ ...fields, passwordHash: await hashPassword(password), activated: false });
}

/** Returns the user when the email and password are correct and the account may log in. */
export async function login(email, password) {
  const user = await User.findOne({ email }).select("+passwordHash");
  // Same message for an unknown email and a wrong password: do not reveal who has an account.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "The email or password is not correct.");
  }
  if (user.suspended) throw new ApiError(403, "ACCOUNT_SUSPENDED", "This account is suspended.");
  if (!user.activated) throw new ApiError(403, "ACCOUNT_NOT_ACTIVATED", "Activate your account first.");
  return user;
}
