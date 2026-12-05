/**
 * Security middleware: allowed origins (CORS), security headers, rate limits and
 * protection against MongoDB operator injection.
 */
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

/**
 * CORS: browsers may call the API only from the DealFinder web app itself (same domain)
 * or from an origin listed in CLIENT_ORIGIN. Cookies are allowed for those origins.
 */
export const corsMiddleware = cors({
  origin(origin, callback) {
    // Same-origin requests and tools such as curl/Postman send no Origin header.
    if (!origin || env.CLIENT_ORIGINS.includes(origin)) return callback(null, true);
    return callback(null, false); // no CORS headers: the browser blocks the response
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  maxAge: 600,
});

/** Standard security headers. The API only returns JSON, so no Content-Security-Policy is needed here. */
export const helmetMiddleware = helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } });

function tooManyRequests(_req, res) {
  res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests. Please wait a minute and try again." } });
}

/** General limit for every /api request from one IP address. */
export const apiRateLimit = rateLimit({
  windowMs: 60_000,
  limit: env.RATE_LIMIT_PER_MINUTE,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: tooManyRequests,
  skip: () => env.isTest,
});

/** Stricter limit for anonymous counters (referral clicks, coupon copies, broken-link reports). */
export const eventRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: tooManyRequests,
  skip: () => env.isTest,
});

/**
 * Removes keys that start with "$" or contain "." from JSON bodies, so a body such as
 * { "email": { "$ne": null } } can never turn into a MongoDB query operator.
 * (Express 5 already parses query strings without nested objects.)
 */
export function stripMongoOperators(req, _res, next) {
  if (req.body && typeof req.body === "object") req.body = clean(req.body);
  next();
}

function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      out[key] = clean(v);
    }
    return out;
  }
  return value;
}
