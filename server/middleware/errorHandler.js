/**
 * The one place where errors become HTTP responses.
 *
 * Every error response has the same shape, so the front end handles them the same way:
 *
 *   { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }
 *
 * Express 5 sends errors thrown in async route handlers here automatically
 * (no try/catch needed in controllers).
 */
import mongoose from "mongoose";
import { z } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";
import { zodDetails } from "./validate.js";

/** 404 for /api paths that do not exist. */
export function notFound(req, _res, next) {
  next(new ApiError(404, "ROUTE_NOT_FOUND", `There is no API route for ${req.method} ${req.originalUrl}.`));
}

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their 4 arguments.
export function errorHandler(err, req, res, _next) {
  const error = toApiError(err);

  if (error.status >= 500 && !env.isTest) {
    console.error(`[api] ${req.method} ${req.originalUrl} failed:`, err);
  }

  const body = { error: { code: error.code, message: error.message } };
  if (error.details !== undefined) body.error.details = error.details;
  res.status(error.status).json(body);
}

function toApiError(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof z.ZodError) {
    return new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", zodDetails(err));
  }

  // Mongoose schema validation (required fields, enums, min/max ...).
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return new ApiError(400, "VALIDATION_ERROR", "Some fields are not valid.", details);
  }

  // A value of the wrong type for a field, e.g. text where a number is expected.
  if (err instanceof mongoose.Error.CastError) {
    return new ApiError(400, "INVALID_VALUE", `"${err.value}" is not a valid ${err.path}.`);
  }

  // Unique index violated (duplicate email, duplicate coupon code ...).
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    return new ApiError(409, "DUPLICATE", "This already exists.", fields.length ? { fields } : undefined);
  }

  // Errors from express.json(): broken JSON or a body that is too large.
  if (err?.type === "entity.parse.failed") {
    return new ApiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
  if (err?.type === "entity.too.large") {
    return new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }

  // Database unreachable.
  if (err?.name === "MongoServerSelectionError" || err?.name === "MongooseServerSelectionError") {
    return new ApiError(503, "DATABASE_UNAVAILABLE", "The database is not available right now. Please try again shortly.");
  }

  if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
    return new ApiError(err.status, "BAD_REQUEST", err.expose ? err.message : "The request could not be processed.");
  }

  return new ApiError(500, "INTERNAL_ERROR", "Something went wrong on our side. Please try again.");
}
