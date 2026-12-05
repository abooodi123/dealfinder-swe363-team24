/** Prints one line per API request while developing: "GET /api/stores?q=lamp 200 12 ms". */
import { env } from "../config/env.js";

export function requestLog(req, res, next) {
  if (env.isTest || env.isProduction) return next();
  const started = performance.now();
  res.on("finish", () => {
    const ms = Math.round(performance.now() - started);
    console.log(`[api] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms} ms`);
  });
  next();
}
