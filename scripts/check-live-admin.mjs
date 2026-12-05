/** Read-only Member 4 smoke check. Logs in/out but never changes application content. */
const base = (
  process.argv[2] ??
  process.env.DEALFINDER_URL ??
  "https://dealfinder-swe363-team24.vercel.app"
).replace(/\/+$/, "");
const url = new URL(base);
if (
  url.protocol !== "https:" &&
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
)
  throw new Error("Use HTTPS for a public deployment.");
let cookie = "";
let passed = 0;
async function check(path, status = 200, auth = true, method = "GET", body) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(auth && cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  if (response.status !== status)
    throw new Error(
      `${method} /api${path}: expected ${status}, received ${response.status}. ${response.status === 404 ? "Deploy the Member 4 branch first." : "Check the deployment and demo account."}`,
    );
  const data = await response.json().catch(() => null);
  passed += 1;
  console.log(`PASS ${method} /api${path}: ${status}`);
  return { response, data };
}
try {
  const health = await check("/health");
  if (health.data?.db !== "connected")
    throw new Error("Database health check did not report connected.");
  await check("/admin/dashboard", 401, false);
  const login = await check("/auth/login", 200, false, "POST", {
    email: process.env.DEALFINDER_ADMIN_EMAIL ?? "admin@dealfinder.app",
    password: process.env.DEALFINDER_ADMIN_PASSWORD ?? "Admin#2026",
  });
  const session = login.response.headers
    .getSetCookie()
    .find((value) => value.startsWith("df_session="));
  if (!session)
    throw new Error("Login did not set the expected session cookie.");
  cookie = session.split(";")[0];
  if (
    url.protocol === "https:" &&
    !(/;\s*Secure/i.test(session) && /;\s*HttpOnly/i.test(session))
  )
    throw new Error("The live session cookie must be Secure and HttpOnly.");
  for (const path of [
    "/admin/dashboard",
    "/admin/applications?limit=1",
    "/admin/stores?limit=1",
    "/admin/categories",
    "/admin/reviews?limit=1",
    "/admin/featured?limit=1",
    "/admin/featured/options",
    "/admin/analytics?period=7",
    "/admin/support?limit=1",
  ])
    await check(path);
  await check("/auth/logout", 204, true, "POST");
  cookie = "";
  console.log(`${passed} read-only administrator smoke checks passed.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (cookie)
    await fetch(`${base}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
}
