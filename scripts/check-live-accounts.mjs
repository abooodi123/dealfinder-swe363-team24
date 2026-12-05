/**
 * Live check of accounts and shopper features (Member 2, Milestone 6).
 *
 *   node scripts/check-live-accounts.mjs https://dealfinder-swe363-team24.vercel.app
 *   node scripts/check-live-accounts.mjs http://localhost:4000      (local server)
 *
 * Uses the demo accounts. It saves a favorite and writes a review, then removes both,
 * so the data ends as it started. Prints PASS/FAIL per check; exit code 1 if any check fails.
 */
const site = (process.argv[2] ?? "http://localhost:4000").replace(/\/+$/, "");
const SHOPPER = { email: "noura@example.com", password: "Shopper#2026" };
const OWNER = { email: "faisal@example.com", password: "Owner#2026" };
const STORE = "urban-nest";
let failed = 0;

function check(name, ok, info = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !info ? "" : `  -> ${info}`}`);
}

/** A small browser: sends JSON and keeps the session cookie between requests. */
function browser() {
  const b = { cookie: "", setCookie: "" };
  b.call = async (method, path, body) => {
    const res = await fetch(`${site}/api${path}`, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(b.cookie ? { Cookie: b.cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie().find((c) => c.startsWith("df_session="));
    if (set) [b.setCookie, b.cookie] = [set, set.split(";")[0].endsWith("=") ? "" : set.split(";")[0]];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return b;
}

console.log(`Checking ${site}\n`);

const health = await browser().call("GET", "/health");
check("API and database are up", health.status === 200 && health.body.db === "connected", JSON.stringify(health.body));

// --- Accounts and sessions (FR01) ---
const guest = browser();
check("guest: GET /me is 401", (await guest.call("GET", "/me")).status === 401);
const wrong = await guest.call("POST", "/auth/login", { ...SHOPPER, password: "Wrong#2026" });
check("wrong password is 401 INVALID_CREDENTIALS", wrong.body?.error?.code === "INVALID_CREDENTIALS", wrong.status);

const shopper = browser();
const login = await shopper.call("POST", "/auth/login", SHOPPER);
check("shopper can log in", login.status === 200, JSON.stringify(login.body));
check("session cookie is HttpOnly and SameSite=Lax", /HttpOnly/i.test(shopper.setCookie) && /SameSite=Lax/i.test(shopper.setCookie), shopper.setCookie);
if (site.startsWith("https")) check("session cookie is Secure (HTTPS only)", /Secure/i.test(shopper.setCookie), shopper.setCookie);
const days = (Date.parse(/Expires=([^;]+)/i.exec(shopper.setCookie)?.[1] ?? "") - Date.now()) / 86_400_000;
check("session expires in about 7 days", days > 6.9 && days < 7.1, `${days.toFixed(2)} days`);
const me = await shopper.call("GET", "/me");
check("GET /me returns the shopper", me.body?.user?.role === "shopper", JSON.stringify(me.body));

// --- Favorites (FR06) ---
const before = me.body?.user?.favorites ?? [];
const wasSaved = before.includes(STORE);
await shopper.call("PUT", `/me/favorites/${STORE}`);
const twice = await shopper.call("PUT", `/me/favorites/${STORE}`);
check("saving a store twice keeps one copy", twice.body?.favorites?.filter((id) => id === STORE).length === 1, JSON.stringify(twice.body));
const list = await shopper.call("GET", "/me/favorites");
check("GET /me/favorites lists it", list.body?.items?.some((s) => s.id === STORE));
if (!wasSaved) {
  const removed = await shopper.call("DELETE", `/me/favorites/${STORE}`);
  check("removing the favorite works", removed.status === 200 && !removed.body.favorites.includes(STORE));
}

// --- Reviews and ratings (FR07) ---
const mine = await shopper.call("GET", `/stores/${STORE}/reviews/mine`);
if (mine.body?.review) {
  console.log("SKIP  review checks: the demo shopper already has a review of this store");
} else {
  const created = await shopper.call("POST", `/stores/${STORE}/reviews`, { rating: 5, comment: "Live check review, deleted right away." });
  check("shopper can write a review (201)", created.status === 201, JSON.stringify(created.body));
  const dup = await shopper.call("POST", `/stores/${STORE}/reviews`, { rating: 5, comment: "A second review of the same store." });
  check("a second review of the same store is 409", dup.status === 409);
  const bad = await shopper.call("POST", `/stores/${STORE}/reviews`, { rating: 4, comment: "Call me on +966 50 123 4567" });
  check("a review with a phone number is 400", bad.status === 400);
  if (created.status === 201) {
    const id = created.body.review.id;
    const edited = await shopper.call("PATCH", `/reviews/${id}`, { rating: 3 });
    check("the author can edit the review", edited.body?.review?.rating === 3);
    const countWith = edited.body?.rating?.count;
    check("deleting the review is 204", (await shopper.call("DELETE", `/reviews/${id}`)).status === 204);
    const after = await shopper.call("GET", `/stores/${STORE}`);
    check("the store rating count goes back down", after.body?.store?.rating?.count === countWith - 1, `${countWith} -> ${after.body?.store?.rating?.count}`);
  }
}

// --- Role restrictions ---
const owner = browser();
await owner.call("POST", "/auth/login", OWNER);
check("owner: favorites are 403", (await owner.call("GET", "/me/favorites")).status === 403);
check("owner: writing a review is 403", (await owner.call("POST", `/stores/${STORE}/reviews`, { rating: 5, comment: "Owners cannot review." })).status === 403);
check("guest: writing a review is 401", (await guest.call("POST", `/stores/${STORE}/reviews`, { rating: 5, comment: "Guests cannot review." })).status === 401);

// --- Password reset links are not shown on the live site ---
if (site.startsWith("https")) {
  const reset = await guest.call("POST", "/auth/forgot-password", { email: SHOPPER.email });
  check("live site does not return reset links", reset.status === 200 && reset.body.resetLink === null, JSON.stringify(reset.body));
}

// --- Logout ends the session on the server ---
const oldCookie = shopper.cookie;
check("logout is 204", (await shopper.call("POST", "/auth/logout")).status === 204);
shopper.cookie = oldCookie; // reuse the old cookie on purpose
check("the old session cookie no longer works", (await shopper.call("GET", "/me")).status === 401);

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
