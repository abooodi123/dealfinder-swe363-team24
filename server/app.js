/**
 * The Express application (no `listen` here).
 *   - server/index.js runs it locally on a port.
 *   - api/index.js exports it as a Vercel serverless function.
 *   - the tests import it with supertest.
 *
 * Request pipeline for /api:
 *   security headers -> CORS -> rate limit -> JSON body -> strip "$" keys -> log
 *   -> database -> current user -> routes -> 404 -> error handler
 */
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { apiRateLimit, corsMiddleware, helmetMiddleware, stripMongoOperators } from "./middleware/security.js";
import { requestLog } from "./middleware/requestLog.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * @param {{ serveClient?: boolean }} [options]
 *   serveClient: also serve the built React app from dist/ (for `npm start`).
 *   On Vercel the React app is served by Vercel itself, so this stays off.
 */
export function createApp({ serveClient = false } = {}) {
  const app = express();

  app.disable("x-powered-by");
  // Behind Vercel's proxy: use the real visitor IP for rate limits and https detection.
  if (env.isProduction || process.env.VERCEL) app.set("trust proxy", 1);

  const api = express.Router();
  api.use(helmetMiddleware);
  api.use(corsMiddleware);
  api.use(apiRateLimit);
  api.use(express.json({ limit: "200kb" }));
  api.use(stripMongoOperators);
  api.use(requestLog);
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store"); // API answers are always fresh
    next();
  });
  api.use(apiRoutes);
  api.use(notFound);
  api.use(errorHandler);
  app.use("/api", api);

  const distDir = path.join(rootDir, "dist");
  if (serveClient && existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: "1h" }));
    // React Router handles every other path in the browser.
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(distDir, "index.html")));
  }

  return app;
}

/** Default app used by Vercel and the tests. */
const app = createApp();
export default app;
