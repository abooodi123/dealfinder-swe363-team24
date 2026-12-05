/** Member 4: typed server data; administrator pages never read prototype business data. */
import { useEffect } from "react";
import { apiRequest, clearApiCache, queryString, useApi } from "./api";
import type {
  Application,
  Category,
  Coupon,
  FeaturedSlot,
  Review,
  Store,
  SupportTicket,
} from "./types";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}
export interface AdminStore extends Store {
  ratingAverage?: number | null;
  ratingCount?: number;
}
export interface AdminCategory extends Category {
  storeCount: number;
  order?: number;
}
export interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  businessName?: string;
}
export interface AdminApplication extends Application {
  store?: AdminStore | null;
  competingCount?: number;
}
export interface AdminReview extends Review {
  store?: AdminStore | null;
}
export interface AdminSlot extends FeaturedSlot {
  store?: AdminStore | null;
  coupon?: Coupon | null;
}
export interface AdminTicket extends SupportTicket {
  store?: AdminStore | null;
}
export interface Dashboard {
  counts: {
    pending: number;
    reported: number;
    support: number;
    liveStores: number;
    featured: number;
    visits30: number;
  };
  applications: Application[];
  tickets: SupportTicket[];
  log: Array<{ id: string; at: number; actor: string; text: string }>;
}
export interface ApplicationDetail {
  application: Application;
  store: AdminStore | null;
  owner: Person | null;
  competitors: Application[];
}
export interface StoreDetail {
  store: AdminStore;
  owner: Person | null;
}
export interface TicketDetail {
  ticket: SupportTicket;
  owner: Person | null;
}
export interface Analytics {
  from: string;
  to: string;
  totals: {
    visits: number;
    couponCopies: number;
    newReviews: number;
    storesWithVisits: number;
  };
  stores: Array<{
    id: string;
    name: string;
    category: string;
    categoryId: string;
    visits: number;
    couponCopies: number;
    newReviews: number;
  }>;
  points: Array<{ day: string; visits: number }>;
  categories: Array<{ name: string; visits: number }>;
}

export function useAdminResource<T>(
  path: string | null,
  { keepPrevious = false }: { keepPrevious?: boolean } = {},
) {
  const state = useApi<T>(path === null ? null : `/admin${path}`, {
    keepPrevious,
  });
  useEffect(() => {
    const refresh = () => state.reload();
    window.addEventListener("dealfinder:admin-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("dealfinder:admin-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [state.reload]);
  return state;
}
export async function adminChange<T = unknown>(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body: unknown = {},
): Promise<T> {
  const result = await apiRequest<T>(method, `/admin${path}`, { body });
  clearApiCache();
  window.dispatchEvent(new Event("dealfinder:admin-changed"));
  return result;
}
export const enc = encodeURIComponent;
export const adminQuery = queryString;
export const csvUrl = (query: string) =>
  `${(import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")}/api/admin/analytics.csv${query}`;
