/**
 * Public catalog API (Member 1): typed requests and React hooks for Home, Explore
 * and Store details. The routes are documented in README.md ("API reference").
 */
import type { Category, Coupon, FeaturedSlot, PublicStore, Review } from "./types";
import { api, queryString, useApi } from "./api";

/* ------------------------------ Response shapes ------------------------------ */

export interface CategoryWithCount extends Category {
  storeCount: number;
}

export interface FeaturedCoupon {
  coupon: Coupon;
  store: PublicStore;
}

export interface HomeData {
  stats: { publicStores: number; verifiedStores: number; communityReviews: number };
  categories: CategoryWithCount[];
  featuredStores: PublicStore[];
  featuredCoupons: FeaturedCoupon[];
}

export type SortOption = "rating-desc" | "rating-asc" | "reviews";

export const SORT_LABELS: Record<SortOption, string> = {
  "rating-desc": "Highest rating",
  "rating-asc": "Lowest rating",
  reviews: "Most reviews",
};

export interface StoreFilters {
  q?: string;
  category?: string;
  price?: "1" | "2" | "3" | "";
  verified?: boolean;
  sort?: SortOption;
}

export interface StoreList {
  items: PublicStore[];
  page: number;
  limit: number;
  /** Stores matching the filters. */
  total: number;
  /** All stores shoppers can see. */
  totalPublic: number;
  hasMore: boolean;
  /** "Did you mean ...?" when a search finds nothing. */
  suggestion?: string | null;
}

/** Reviews sent to the public: moderation flags are not included. */
export type PublicReview = Omit<Review, "flags" | "modNote">;

export interface StoreDetails {
  store: PublicStore;
  coupons: Coupon[];
  reviews: PublicReview[];
  ratingDistribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  related: PublicStore[];
}

export interface FeaturedData {
  location: FeaturedSlot["location"];
  stores: PublicStore[];
  coupons: FeaturedCoupon[];
}

export interface WebsiteStatus {
  storeId: string;
  url: string;
  host: string;
  reachable: boolean;
}

/* ---------------------------------- Paths ----------------------------------- */

export const storesPath = (filters: StoreFilters, page: number, limit: number) =>
  `/stores${queryString({
    q: filters.q?.trim(),
    category: filters.category,
    price: filters.price,
    verified: filters.verified,
    sort: filters.sort && filters.sort !== "rating-desc" ? filters.sort : undefined,
    page: page > 1 ? page : undefined,
    limit,
  })}`;

/* ---------------------------------- Hooks ----------------------------------- */

export const useHome = () => useApi<HomeData>("/home");
export const useCategories = () => useApi<{ items: CategoryWithCount[] }>("/categories");
export const useFeatured = (location: FeaturedSlot["location"], enabled = true) =>
  useApi<FeaturedData>(enabled ? `/featured?location=${location}` : null);
export const useStoreList = (filters: StoreFilters, limit: number) =>
  useApi<StoreList>(storesPath(filters, 1, limit), { keepPrevious: true });
export const useStoreDetails = (storeId: string | undefined) =>
  useApi<StoreDetails>(storeId ? `/stores/${encodeURIComponent(storeId)}` : null);

/* --------------------------------- Requests --------------------------------- */

export const fetchStorePage = (filters: StoreFilters, page: number, limit: number) => api.get<StoreList>(storesPath(filters, page, limit));

export const fetchWebsiteStatus = (storeId: string) => api.get<WebsiteStatus>(`/stores/${encodeURIComponent(storeId)}/website`);

/** Counts one visit to the official website. Sent with keepalive so it is not lost when the new tab opens. */
export const recordReferral = (storeId: string) =>
  api.post<{ recorded: boolean; url: string }>(`/stores/${encodeURIComponent(storeId)}/referrals`, undefined, { keepalive: true });

export const reportBrokenLink = (storeId: string) => api.post<{ reported: boolean }>(`/stores/${encodeURIComponent(storeId)}/broken-reports`);

export const recordCouponCopy = (couponId: string) =>
  api.post<{ copies: number }>(`/coupons/${encodeURIComponent(couponId)}/copies`, undefined, { keepalive: true });
