/**
 * Reads and checks the environment variables once, at start-up.
 * Never hard-code secrets: put them in `.env` locally (git-ignored) and in the
 * hosting provider's settings in production. See `.env.example`.
 */
import "dotenv/config";

const NODE_ENV = process.env.NODE_ENV ?? "development";
const isProduction = NODE_ENV === "production";
const isTest = NODE_ENV === "test";

function list(value) {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export const env = {
  NODE_ENV,
  isProduction,
  isTest,
  /** Port for the local server (Vercel ignores it). */
  PORT: Number(process.env.PORT) || 4000,
  /** MongoDB connection string. Local Docker: mongodb://127.0.0.1:27017/dealfinder */
  MONGODB_URI: process.env.MONGODB_URI ?? "",
  /**
   * Web origins allowed to call the API from a browser (CORS), comma-separated.
   * Not needed when the front end and the API share one domain (the Vercel setup).
   */
  CLIENT_ORIGINS: list(process.env.CLIENT_ORIGIN),
  /** Requests per minute allowed from one IP address to /api. */
  RATE_LIMIT_PER_MINUTE: Number(process.env.RATE_LIMIT_PER_MINUTE) || 300,
  /** How long a login lasts (hours). Default: 7 days. */
  SESSION_HOURS: Number(process.env.SESSION_HOURS) || 168,
  /** No email service: return password-reset links in the API response (default: not in production). */
  EMAIL_LINKS_IN_RESPONSE: (process.env.EMAIL_LINKS_IN_RESPONSE ?? String(!isProduction)) === "true",
};

/** Stops with a clear message when a required variable is missing. */
export function requireEnv(...names) {
  const missing = names.filter((n) => !env[n]);
  if (missing.length) {
    throw new Error(
      `Missing environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and fill them in.`,
    );
  }
}
