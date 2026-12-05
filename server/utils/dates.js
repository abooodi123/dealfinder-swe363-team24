/**
 * Calendar days are stored as "YYYY-MM-DD" strings (coupon expiry, featured
 * schedules, daily activity). "Today" is always calculated in Saudi Arabia's
 * time zone, so a coupon that expires "today" stays valid until midnight in
 * Riyadh, whatever time zone the server runs in (Vercel uses UTC).
 */
export const APP_TIME_ZONE = "Asia/Riyadh";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "2026-12-05" for the given moment (default: now). */
export function toDay(date = new Date()) {
  return dayFormatter.format(date);
}

/** Today's date in Riyadh as "YYYY-MM-DD". */
export const today = () => toDay();

/** Adds whole days to a "YYYY-MM-DD" string. */
export function addDays(day, days) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** True for a real calendar date written as "YYYY-MM-DD". */
export function isDayString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
