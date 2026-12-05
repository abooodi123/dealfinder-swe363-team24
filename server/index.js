/**
 * Starts the API on your computer:
 *   npm run dev:api   API only, restarts on every change (the React app runs on Vite)
 *   npm start         API + the built React app from dist/ on one port (run `npm run build` first)
 */
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";

const app = createApp({ serveClient: process.argv.includes("--serve-client") });

try {
  await connectDB();
  console.log("[api] Connected to MongoDB");
} catch (error) {
  console.error(`[api] Could not connect to MongoDB: ${error.message}`);
  console.error("[api] Is the database running (npm run db:up) and is MONGODB_URI in .env correct?");
  process.exit(1);
}

app.listen(env.PORT, () => {
  console.log(`[api] DealFinder API running on http://localhost:${env.PORT}/api (${env.NODE_ENV})`);
});
