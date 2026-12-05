/**
 * Activation and password-reset links (Member 2, FR01).
 * There is no email service, so the API returns the link and the page shows it.
 */
import { AccountToken } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { hashToken, randomToken } from "../utils/tokens.js";

const LINKS = {
  activate: { path: "/activate", hours: 24 },
  reset: { path: "/forgot-password", hours: 0.5 },
};

/** Creates a new link for the user (older links of the same kind stop working). */
export async function createLink(userId, purpose) {
  await AccountToken.deleteMany({ userId, purpose });
  const token = randomToken();
  const expiresAt = new Date(Date.now() + LINKS[purpose].hours * 3_600_000);
  await AccountToken.create({ _id: hashToken(token), userId, purpose, expiresAt });
  return `${LINKS[purpose].path}?token=${token}`;
}

/** Uses up a link and returns its user id. Unknown, used or expired links: 400 INVALID_TOKEN. */
export async function useLink(token, purpose) {
  const record = await AccountToken.findOneAndDelete({ _id: hashToken(token), purpose });
  if (!record || record.expiresAt <= new Date()) {
    throw new ApiError(400, "INVALID_TOKEN", "This link is not valid or has expired. Ask for a new one.");
  }
  return record.userId;
}
