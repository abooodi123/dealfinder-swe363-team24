/**
 * Typed client for the store owner portal API (Member 3, /api/portal/...).
 * Pages use the hooks to load data and the functions to change it; every function
 * throws ApiError (src/lib/api.ts) with the server's code, message and field errors.
 */
import { api, ApiError, apiRequest, clearApiCache, queryString, useApi } from "./api";
import type { Application, Coupon, ListingStatus, OwnershipEvidence, PriceLevel, RatingInfo, Review, Store, SupportTicket, TicketMessage } from "./types";

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

/** A store as its owner sees it (includes contact email and broken-link reports). */
export interface OwnerStore extends Omit<Store, "websiteDown"> {
  rating: RatingInfo;
  /** Last change on the server (milliseconds). */
  updatedAt?: number;
}

/** Short store info attached to lists (applications, coupons, reviews, analytics). */
export interface StoreBrief {
  id: string;
  name: string;
  websiteUrl: string;
  hue: number;
  listing: ListingStatus;
  disabled: boolean;
  approval?: Store["approval"];
  verified?: boolean;
  categoryId?: string;
  ownerId?: string | null;
  rating?: RatingInfo;
}

export interface DashboardData {
  stores: Array<OwnerStore & { visits30: number; application: Application | null }>;
  summary: {
    liveListings: number;
    totalStores: number;
    pendingApplications: number;
    visits30: number;
    visitsPrev30: number;
    liveCoupons: number;
    unansweredReviews: number;
  };
  needsChanges: Array<{ id: string; ref: string; storeId: string; openFeedback: number }>;
  unreadTickets: Array<Pick<SupportTicket, "id" | "ref" | "subject">>;
  hasApplications: boolean;
}

export type ApplicationFilter = "all" | "review" | "changes" | "approved" | "closed";

export interface ApplicationListItem extends Application {
  store: StoreBrief | null;
}

export interface ApplicationDetails {
  application: Application;
  /** The owner's own store, or only public details for a claimed store. */
  store: (OwnerStore | StoreBrief) | null;
  canResubmit: boolean;
  /** A later application for the same store that replaces this one. */
  newerApplication: { id: string; ref: string } | null;
}

export type CouponState = "live" | "paused" | "expired";
export type OwnerCoupon = Coupon & { state: CouponState };

export type OwnerReview = Omit<Review, "flags" | "modNote"> & { reportedByMe: boolean };

export interface AnalyticsData {
  days: number;
  series: Array<{ date: string; value: number }>;
  total: number;
  previous: number;
  change: number | null;
  couponCopies: number;
  newReviews: number;
  coupons: OwnerCoupon[];
  stores: StoreBrief[];
  visitsByStore: Record<string, number>;
}

export type TicketListItem = Omit<SupportTicket, "messages"> & { messageCount: number; lastMessage: TicketMessage | null };

/** Store details as the forms send them. Keywords may be "a, b, c". */
export interface StoreDetailsInput {
  name: string;
  websiteUrl: string;
  description: string;
  categoryId: string;
  priceLevel: PriceLevel;
  keywords: string;
  contactEmail: string;
}

/** Evidence as sent to the server (the file is uploaded first and referenced by fileId). */
export interface EvidenceInput {
  method: OwnershipEvidence["method"];
  regNumber?: string;
  fileId?: string;
  emailVerified?: string;
  notes?: string;
}

export interface UploadedFile {
  id: string;
  fileName: string;
  fileSize: number;
  contentType: string;
}

export interface CouponInput {
  storeId: string;
  code: string;
  title: string;
  description: string;
  kind: Coupon["kind"];
  value: number;
  expiresAt: string;
  active: boolean;
}

/* ------------------------------------------------------------------ */
/* Reading                                                              */
/* ------------------------------------------------------------------ */

const enc = encodeURIComponent;

export const useDashboard = () => useApi<DashboardData>("/portal/dashboard");
export const useBadges = () => useApi<{ needsChanges: number; unreadTickets: number }>("/portal/badges");
export const useOwnerStores = (approvedOnly = false) => useApi<{ items: OwnerStore[] }>(`/portal/stores${approvedOnly ? "?approved=1" : ""}`);
export const useOwnerStore = (storeId: string | undefined) =>
  useApi<{ store: OwnerStore; application: Application | null; stats: { visits30: number; liveCoupons: number } }>(
    storeId ? `/portal/stores/${enc(storeId)}` : null,
  );
export const useApplications = (status: ApplicationFilter) =>
  useApi<{ items: ApplicationListItem[]; counts: Record<ApplicationFilter, number> }>(`/portal/applications${queryString({ status: status === "all" ? "" : status })}`, {
    keepPrevious: true,
  });
export const useApplication = (appId: string | undefined) => useApi<ApplicationDetails>(appId ? `/portal/applications/${enc(appId)}` : null);
export const useOwnerCoupons = (storeId: string, status: "all" | CouponState) =>
  useApi<{ items: OwnerCoupon[]; counts: Record<"all" | CouponState, number>; stores: StoreBrief[] }>(
    `/portal/coupons${queryString({ storeId, status: status === "all" ? "" : status })}`,
    { keepPrevious: true },
  );
export const useOwnerReviews = (storeId: string) =>
  useApi<{ items: OwnerReview[]; hiddenCount: number; stores: StoreBrief[] }>(`/portal/reviews${queryString({ storeId })}`, { keepPrevious: true });
export const useAnalytics = (storeId: string, days: number) =>
  useApi<AnalyticsData>(`/portal/analytics${queryString({ storeId, days })}`, { keepPrevious: true });
export const useTickets = (status: "all" | SupportTicket["status"]) =>
  useApi<{ items: TicketListItem[]; counts: Record<"all" | SupportTicket["status"], number> }>(`/portal/support${queryString({ status: status === "all" ? "" : status })}`, {
    keepPrevious: true,
  });
export const useTicket = (ticketId: string | undefined) =>
  useApi<{ ticket: SupportTicket; store: StoreBrief | null }>(ticketId ? `/portal/support/${enc(ticketId)}` : null);
export const useDnsToken = (websiteUrl: string | null) =>
  useApi<{ host: string; name: string; type: "TXT"; value: string }>(websiteUrl ? `/portal/evidence/dns-token${queryString({ websiteUrl })}` : null);

/** After a change, forget cached portal answers so every page shows fresh data. */
export const refreshPortal = () => clearApiCache("/portal");

async function change<T>(promise: Promise<T>): Promise<T> {
  const result = await promise;
  refreshPortal();
  return result;
}

/* ------------------------------------------------------------------ */
/* Changing                                                             */
/* ------------------------------------------------------------------ */

export const updateStore = (storeId: string, values: Partial<StoreDetailsInput>) =>
  change(api.patch<{ store: OwnerStore }>(`/portal/stores/${enc(storeId)}`, values));
export const setListingStatus = (storeId: string, listing: ListingStatus) =>
  change(api.patch<{ store: OwnerStore; previous: ListingStatus }>(`/portal/stores/${enc(storeId)}/listing`, { listing }));
export const clearBrokenReports = (storeId: string) => change(api.delete<null>(`/portal/stores/${enc(storeId)}/broken-reports`));

export const submitStore = (store: StoreDetailsInput, evidence: EvidenceInput) =>
  change(api.post<{ store: OwnerStore; application: Application }>("/portal/stores", { store, evidence, confirmed: true }));
export const submitClaim = (input: { storeId: string; phone: string; position: string; evidence: EvidenceInput }) =>
  change(api.post<{ application: Application }>("/portal/claims", { ...input, confirmed: true }));

export const setFeedbackDone = (appId: string, feedbackId: string, done: boolean) =>
  change(api.patch<{ application: Application }>(`/portal/applications/${enc(appId)}/feedback/${enc(feedbackId)}`, { done }));
export const resubmitApplication = (appId: string, store: StoreDetailsInput, evidence: EvidenceInput) =>
  change(api.post<{ application: Application }>(`/portal/applications/${enc(appId)}/resubmit`, { store, evidence }));
export const withdrawApplication = (appId: string) => change(api.post<{ application: Application }>(`/portal/applications/${enc(appId)}/withdraw`));

export const checkDns = (websiteUrl: string) => api.post<{ host: string; verified: boolean }>("/portal/evidence/dns-check", { websiteUrl });

/** Uploads a certificate as the raw request body (PDF, PNG or JPG, up to 4 MB). */
export async function uploadEvidence(file: File): Promise<UploadedFile> {
  const base = `${(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")}/api`;
  let response: Response;
  try {
    response = await fetch(`${base}/portal/evidence`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
      body: file,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We could not reach DealFinder. Check your internet connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = data?.error;
    throw new ApiError(response.status, err?.code ?? `HTTP_${response.status}`, err?.message ?? "The file could not be uploaded.", err?.details);
  }
  return data.file as UploadedFile;
}

/** Link that downloads an evidence file (only its owner and administrators can open it). */
export const evidenceUrl = (fileId: string) => `${(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")}/api/evidence/${enc(fileId)}`;

export const createCoupon = (input: CouponInput) => change(api.post<{ coupon: OwnerCoupon }>("/portal/coupons", input));
export const updateCoupon = (couponId: string, changes: Partial<Omit<CouponInput, "storeId">>) =>
  change(api.patch<{ coupon: OwnerCoupon }>(`/portal/coupons/${enc(couponId)}`, changes));
export const deleteCoupon = (couponId: string) => change(api.delete<null>(`/portal/coupons/${enc(couponId)}`));

export const replyToReview = (reviewId: string, text: string) =>
  change(api.put<{ reply: { text: string; at: number } }>(`/portal/reviews/${enc(reviewId)}/reply`, { text }));
export const deleteReply = (reviewId: string) => change(api.delete<null>(`/portal/reviews/${enc(reviewId)}/reply`));
export const reportReview = (reviewId: string, reason: string, note: string) =>
  change(api.post<{ reported: boolean }>(`/portal/reviews/${enc(reviewId)}/flags`, { reason, note }));

export const createTicket = (input: { topic: string; storeId: string; subject: string; message: string }) =>
  change(api.post<{ ticket: SupportTicket }>("/portal/support", input));
export const sendTicketMessage = (ticketId: string, text: string) =>
  change(api.post<{ ticket: SupportTicket; reopened: boolean }>(`/portal/support/${enc(ticketId)}/messages`, { text }));
export const closeTicket = (ticketId: string) => change(api.post<{ ticket: SupportTicket }>(`/portal/support/${enc(ticketId)}/close`));

/* ------------------------------------------------------------------ */
/* Errors                                                               */
/* ------------------------------------------------------------------ */

/**
 * Field errors from a 400 VALIDATION_ERROR or a 409 with details, without the "store." / "evidence."
 * prefix, so they can be shown next to the inputs: { name: "...", regNumber: "..." }.
 */
export function fieldErrorsOf(err: unknown, prefix = ""): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const d of err.details as Array<{ field?: string; message?: string }>) {
    if (!d?.field || !d.message) continue;
    if (prefix && !d.field.startsWith(prefix)) continue;
    const key = prefix ? d.field.slice(prefix.length) : d.field;
    if (!out[key]) out[key] = d.message;
  }
  return out;
}

/** A message that can be shown in a toast for any error. */
export const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

/** Re-export so pages can import everything owner-related from one place. */
export { ApiError, apiRequest };
