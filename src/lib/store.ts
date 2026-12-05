/**
 * The prototype's in-browser "database".
 *
 * - All data lives in one `AppData` object (see types.ts), saved to localStorage.
 * - Components read it with `useData()` / `useCurrentUser()` and re-render on every change.
 * - Changes go through `update(draft => { ... })`, which copies the data, lets you
 *   mutate the copy, saves it and notifies every component.
 *
 * Adding a feature? Write a small named action next to the ones below (or in your
 * own page file) that calls `update`, so the logic stays easy to find and explain.
 * In Milestone 5 these actions become calls to the Node.js REST API.
 */
import { useSyncExternalStore } from "react";
import type { AppData, Role, User } from "./types";
import { createSeed, DATA_VERSION, DEMO_ACCOUNTS } from "./seed";
import { todayISO } from "./format";
import { api, ApiError } from "./api";

const STORAGE_KEY = "dealfinder.data";
const PENDING_FAVORITE_KEY = "dealfinder.pendingFavorite";

function load(): AppData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && parsed.version === DATA_VERSION) return parsed;
    }
  } catch {
    // Corrupt or blocked storage: fall back to fresh demo data.
  }
  return createSeed();
}

let state: AppData = load();
const listeners = new Set<() => void>();

function persist() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or disabled (private mode): the app keeps working in memory.
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Keep several open tabs in sync (e.g. shopper in one tab, admin in another).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      state = load();
      emit();
    }
  });
}

/** Current data snapshot (read-only: never mutate it directly). */
export const getData = (): AppData => state;

/** Apply a change: `update(d => { d.stores[0].name = "New" })`. */
export function update(mutate: (draft: AppData) => void): void {
  const draft = structuredClone(state);
  mutate(draft);
  state = draft;
  persist();
  emit();
}

/** Restore the original demo data. Keeps the current user signed in when possible. */
export function resetDemoData(): void {
  const session = state.session;
  state = createSeed();
  if (session && state.users.some((u) => u.id === session.userId)) state.session = session;
  persist();
  emit();
}

/** React hook: the whole database, re-rendering on every change. */
export function useData(): AppData {
  return useSyncExternalStore(subscribe, getData, getData);
}

/** React hook: the signed-in user, or null for guests. */
export function useCurrentUser(): User | null {
  const data = useData();
  if (!data.session) return null;
  return data.users.find((u) => u.id === data.session?.userId) ?? null;
}

/** Readable sequential ids such as APP-1051 or SUP-1052. */
export function nextNumber(): number {
  let n = 0;
  update((d) => {
    d.seq += 1;
    n = d.seq;
  });
  return n;
}

/* ------------------------------------------------------------------ */
/* Session (shared by every member - Member 2)                         */
/* ------------------------------------------------------------------ */
/*
 * The server decides who is logged in (session cookie, see server/middleware/auth.js).
 * After login, and when the app starts, the server's user is copied into this store,
 * so useCurrentUser() and the pages that still use prototype data keep working.
 */

export type LoginResult =
  | { ok: true; user: User }
  | { ok: false; code: string; error: string; activationLink?: string };

/** Copies the server's user into the store and marks them as signed in. */
export function setSessionUser(serverUser: Omit<User, "password">) {
  update((d) => {
    const local = d.users.find((u) => u.id === serverUser.id);
    if (local) Object.assign(local, serverUser);
    else d.users.push({ ...serverUser, password: "" });
    d.session = { userId: serverUser.id };
  });
}

/** Forgets the signed-in user in this browser (the server session is already gone). */
export function clearSession() {
  if (state.session) update((d) => void (d.session = null));
}

/** Logs in on the server (FR01, FR09). */
export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const { user } = await api.post<{ user: User }>("/auth/login", { email, password });
    setSessionUser(user);
    return { ok: true, user: getData().users.find((u) => u.id === user.id)! };
  } catch (err) {
    const e = err instanceof ApiError ? err : new ApiError(0, "NETWORK_ERROR", "Please try again.");
    const activationLink = (e.details as { activationLink?: string } | undefined)?.activationLink;
    return { ok: false, code: e.code, error: e.message, activationLink };
  }
}

/** Logs out on the server and in this browser. */
export function logout(): void {
  clearSession();
  api.post("/auth/logout").catch(() => {});
}

/** When the app starts: ask the server who is logged in (the cookie may have expired). */
export async function restoreSession(): Promise<void> {
  try {
    const { user } = await api.get<{ user: User }>("/me");
    setSessionUser(user);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) clearSession();
  }
}

// Check the session once when the app loads.
if (typeof window !== "undefined") void restoreSession();

/** Prototype tools: sign in as one of the demo accounts. */
export function loginAsDemo(role: Role): Promise<LoginResult> {
  const account = DEMO_ACCOUNTS[role];
  return login(account.email, account.password);
}

/** Where each role lands after signing in. */
export function homeFor(role: Role): string {
  if (role === "owner") return "/portal";
  if (role === "admin") return "/admin";
  return "/explore";
}

/* ------------------------------------------------------------------ */
/* Public store actions (Member 1)                                      */
/* ------------------------------------------------------------------ */

export type FavoriteResult = "added" | "removed" | "login-required" | "shoppers-only";

/** Save or remove a store from the signed-in shopper's favorites (FR06). */
export function toggleFavorite(storeId: string): FavoriteResult {
  const userId = state.session?.userId;
  const user = state.users.find((u) => u.id === userId);
  if (!user) return "login-required";
  if (user.role !== "shopper") return "shoppers-only";
  const saved = user.favorites.includes(storeId);
  const setSaved = (on: boolean) =>
    update((d) => {
      const u = d.users.find((x) => x.id === user.id)!;
      u.favorites = on ? [...u.favorites.filter((id) => id !== storeId), storeId] : u.favorites.filter((id) => id !== storeId);
    });
  // Update the page at once, save on the server (Member 2: /api/me/favorites), undo if that fails.
  setSaved(!saved);
  const path = `/me/favorites/${encodeURIComponent(storeId)}`;
  (saved ? api.delete(path) : api.put(path)).catch(() => setSaved(saved));
  return saved ? "removed" : "added";
}

/** Remember a store a guest tried to save, so it is saved right after they sign in (W04-2). */
export function rememberPendingFavorite(storeId: string): void {
  try {
    window.sessionStorage.setItem(PENDING_FAVORITE_KEY, storeId);
  } catch {
    /* ignore */
  }
}

/** Read and clear the remembered store id. */
export function takePendingFavorite(): string | null {
  try {
    const id = window.sessionStorage.getItem(PENDING_FAVORITE_KEY);
    window.sessionStorage.removeItem(PENDING_FAVORITE_KEY);
    return id;
  } catch {
    return null;
  }
}

/** Count one referral visit to the store's official website (FR08, used by FR24 analytics). */
export function recordReferralClick(storeId: string): void {
  const today = todayISO();
  update((d) => {
    const table = (d.clicks[storeId] ??= {});
    table[today] = (table[today] ?? 0) + 1;
  });
}

/** A shopper could not open the store's website (W04-4). */
export function reportBrokenLink(storeId: string): void {
  update((d) => {
    const store = d.stores.find((s) => s.id === storeId);
    if (!store) return;
    store.brokenReports += 1;
    if (store.ownerId) {
      d.notifications.unshift({
        id: `n-${Date.now()}`,
        userId: store.ownerId,
        text: "Broken link reported",
        sub: `A shopper could not open ${store.name}’s website`,
        link: `/portal/stores/${store.id}`,
        at: Date.now(),
        read: false,
      });
    }
  });
}

/** Count a coupon code copy (shown to owners as "coupon uses"). */
export function recordCouponCopy(couponId: string): void {
  update((d) => {
    const coupon = d.coupons.find((c) => c.id === couponId);
    if (coupon) coupon.copies += 1;
  });
}
