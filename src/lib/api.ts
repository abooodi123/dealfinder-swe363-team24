/**
 * Shared API client for the Express back end (all members use it).
 *
 *   import { api, useApi, ApiError } from "../lib/api";
 *
 *   // In a component: load data, with loading and error states
 *   const { data, error, loading, reload } = useApi<StoreList>("/stores?q=lamp");
 *
 *   // In an event handler: send data
 *   try {
 *     await api.post("/auth/login", { email, password });
 *   } catch (err) {
 *     if (err instanceof ApiError && err.code === "VALIDATION_ERROR") showFieldErrors(err.fieldErrors());
 *   }
 *
 * Paths start after "/api" ("/stores", not "/api/stores"). Cookies are sent with every request,
 * so the login session works. Errors always arrive as ApiError with the server's code and message.
 */
import { useCallback, useEffect, useState } from "react";

/** Base URL of the API. Empty = same domain (local Vite proxy and Vercel). */
const API_BASE = `${(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")}/api`;

export interface FieldError {
  field: string;
  message: string;
  in?: "params" | "query" | "body";
}

/** Error returned by the API: { error: { code, message, details } }, or a network failure (status 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field errors from a VALIDATION_ERROR, as { fieldName: message }. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const d of this.details as FieldError[]) if (d?.field && !out[d.field]) out[d.field] = d.message;
    }
    return out;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal;
  /** Keep sending even if the page is closed (for counters such as referral clicks). */
  keepalive?: boolean;
}

export async function apiRequest<T>(method: Method, path: string, { body, signal, keepalive }: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      credentials: "include",
      headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      keepalive,
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError(0, "NETWORK_ERROR", "We could not reach DealFinder. Check your internet connection and try again.");
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(
      response.status,
      err?.code ?? `HTTP_${response.status}`,
      err?.message ?? (response.status >= 500 ? "Something went wrong on our side. Please try again." : "The request could not be completed."),
      err?.details,
    );
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, "body">) => apiRequest<T>("GET", path, options),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "body">) => apiRequest<T>("POST", path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "body">) => apiRequest<T>("PUT", path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, "body">) => apiRequest<T>("PATCH", path, { ...options, body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, "body">) => apiRequest<T>("DELETE", path, options),
};

/** Builds "?a=1&b=x" from an object, skipping empty values. */
export function queryString(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "" || value === false) continue;
    search.set(key, value === true ? "1" : String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ */
/* useApi: load data in a component                                     */
/* ------------------------------------------------------------------ */

/** Last answer for each GET path, so going Back shows the page instantly while it refreshes. */
const cache = new Map<string, unknown>();

/** Forget cached answers (e.g. after logging out). Pass a prefix such as "/stores" to clear only those. */
export function clearApiCache(prefix = "") {
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key);
}

export interface ApiState<T> {
  data: T | undefined;
  error: ApiError | null;
  /** True while a request is running (data may still hold the previous answer). */
  loading: boolean;
  /** Request the same path again. */
  reload: () => void;
}

/**
 * GET `path` and re-request whenever it changes. Pass null to wait (e.g. until an id is known).
 * With `keepPrevious`, the previous answer stays visible while a new path loads (useful for filters).
 */
export function useApi<T>(path: string | null, { keepPrevious = false }: { keepPrevious?: boolean } = {}): ApiState<T> {
  const [state, setState] = useState<{ path: string | null; data: T | undefined; error: ApiError | null; loading: boolean }>(() => ({
    path,
    data: path ? (cache.get(path) as T | undefined) : undefined,
    error: null,
    loading: path !== null,
  }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    setState((prev) => ({
      path,
      data: (cache.get(path) as T | undefined) ?? (prev.path === path || keepPrevious ? prev.data : undefined),
      error: null,
      loading: true,
    }));
    api
      .get<T>(path, { signal: controller.signal })
      .then((data) => {
        cache.set(path, data);
        setState({ path, data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const apiError = error instanceof ApiError ? error : new ApiError(0, "UNKNOWN", "Something went wrong. Please try again.");
        setState((prev) => ({ ...prev, path, error: apiError, loading: false }));
      });
    return () => controller.abort();
  }, [path, attempt, keepPrevious]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  // The path changed but the effect has not run yet: never show another path's answer by mistake.
  if (state.path !== path) {
    const cached = path ? (cache.get(path) as T | undefined) : undefined;
    return { data: cached ?? (keepPrevious ? state.data : undefined), error: null, loading: path !== null, reload };
  }
  return { data: state.data, error: state.error, loading: state.loading, reload };
}
