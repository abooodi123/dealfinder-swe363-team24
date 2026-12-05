/**
 * Random tokens for login sessions and emailed links (Member 2).
 * The browser or link gets the token; the database stores only its SHA-256 hash.
 */
import { createHash, randomBytes } from "node:crypto";

export const randomToken = () => randomBytes(32).toString("base64url");

export const hashToken = (token) => createHash("sha256").update(token).digest("hex");
