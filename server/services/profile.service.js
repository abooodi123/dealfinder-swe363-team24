/**
 * Profile settings (Member 2, FR01): details, email, password, account deletion.
 */
import { AccountToken, Review, Store, User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { endAllSessions } from "./session.service.js";

/** Loads the user with the password hash and checks the password typed to confirm a change. */
async function confirmPassword(userId, password) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(400, "WRONG_PASSWORD", "Your password is not correct.", [
      { field: "password", message: "Your password is not correct." },
    ]);
  }
  return user;
}

export async function updateProfile(userId, changes) {
  const user = await User.findById(userId);
  if (changes.name) user.name = changes.name;
  // Business name and phone only apply to store owners (FR09).
  if (user.role === "owner") {
    if (changes.businessName) user.businessName = changes.businessName;
    if (changes.phone) user.phone = changes.phone;
  }
  return user.save();
}

export async function changeEmail(userId, email, password) {
  const user = await confirmPassword(userId, password);
  if (await User.exists({ email, _id: { $ne: userId } })) {
    throw new ApiError(409, "EMAIL_TAKEN", "Another account already uses this email.");
  }
  user.email = email;
  return user.save();
}

/** Changes the password and logs out every other browser. */
export async function changePassword(userId, currentPassword, newPassword) {
  const user = await confirmPassword(userId, currentPassword);
  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  await endAllSessions(userId);
}

/** Deletes the account. Reviews stay on the stores as "Former member". */
export async function deleteAccount(userId, password) {
  const user = await confirmPassword(userId, password);
  if (user.role === "admin") throw ApiError.forbidden("Administrator accounts cannot be deleted here.");
  if (await Store.exists({ ownerId: userId, approval: "approved", listing: { $ne: "closed" } })) {
    throw new ApiError(409, "OWNER_HAS_STORES", "Close or hand over your stores before deleting your account.");
  }
  await Review.updateMany({ userId }, { userId: null, userName: "Former member" });
  await AccountToken.deleteMany({ userId });
  await endAllSessions(userId);
  await user.deleteOne();
}
