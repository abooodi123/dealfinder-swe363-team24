/**
 * Vercel serverless function: every /api/* request is sent here (see vercel.json)
 * and handled by the same Express app used locally.
 */
import app from "../server/app.js";

export default app;
