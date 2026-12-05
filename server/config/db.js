/**
 * MongoDB connection (Mongoose).
 *
 * `connectDB()` can be called many times: it connects once and then reuses the
 * same connection. This matters on Vercel, where each request may start a new
 * function instance that must not open a new connection every time.
 */
import mongoose from "mongoose";
import { env, requireEnv } from "./env.js";

mongoose.set("strictQuery", true);

let connecting = null;

export async function connectDB(uri = env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    if (!uri) requireEnv("MONGODB_URI");
    connecting = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
        // Make sure the indexes in the schemas exist (unique emails, fast store filters).
        // Cheap when they already exist, so it stays on in production too.
        autoIndex: true,
      })
      .then((m) => m.connection)
      .catch((error) => {
        connecting = null; // allow the next request to try again
        throw error;
      });
  }
  return connecting;
}

export async function disconnectDB() {
  connecting = null;
  await mongoose.disconnect();
}
