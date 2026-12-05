/**
 * An error with an HTTP status code and a machine-readable code.
 * Throw it from any route, controller or service; the error handler turns it
 * into the standard JSON error response:
 *
 *   { "error": { "code": "NOT_FOUND", "message": "Store not found." } }
 */
export class ApiError extends Error {
  /**
   * @param {number} status   HTTP status code (400, 401, 403, 404, 409 ...)
   * @param {string} code     Stable code the front end can check, e.g. "STORE_UNAVAILABLE"
   * @param {string} message  Message that can be shown to the user
   * @param {unknown} [details] Optional extra data, e.g. field errors
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = "The request is not valid.", details) {
    return new ApiError(400, "BAD_REQUEST", message, details);
  }

  static unauthorized(message = "Please log in to continue.") {
    return new ApiError(401, "UNAUTHENTICATED", message);
  }

  static forbidden(message = "You do not have permission to do this.") {
    return new ApiError(403, "FORBIDDEN", message);
  }

  static notFound(message = "Not found.", code = "NOT_FOUND") {
    return new ApiError(404, code, message);
  }

  static conflict(message = "This already exists.", code = "CONFLICT") {
    return new ApiError(409, code, message);
  }
}
