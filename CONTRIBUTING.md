# Team guide

This guide explains how Members 2, 3 and 4 build on the shared foundation made by Member 1:

- **Milestone 5 (back end):** jump to [Back end (Milestone 5)](#back-end-milestone-5) – Express server, MongoDB
  schemas, validation, error handling, the API client and how to move a page from prototype data to the API.
- **Milestone 4 (front end):** sections 1–6 below – layout, UI kit and routes.

## 1. Get started

```bash
git clone https://github.com/abooodi123/dealfinder-swe363-team24.git
cd dealfinder-swe363-team24
npm install
git checkout main
git pull
git checkout -b feature/member2-auth-shopper     # use your own branch name (see below)
npm run dev
```

| Member | Branch | Your files |
|---|---|---|
| Member 1 | `feature/member1-public-ui` | `src/pages/public.tsx`, `src/ui/*`, `src/index.css` |
| Member 2 | `feature/member2-auth-shopper` | `src/pages/auth.tsx`, `src/pages/shopper.tsx` |
| Member 3 | `feature/member3-owner-portal` | `src/pages/owner.tsx`, `src/pages/ownerParts.tsx`, `src/pages/ownerTools.tsx` |
| Member 4 | `feature/member4-admin-quality` | `src/pages/admin.tsx`, `src/pages/admin2.tsx`, `src/pages/system.tsx`, `tests/`, `README.md`, `AI_USAGE.md` |

Each of your files already exists with **placeholder pages** (`PlannedPage`) that list what to build.
Replace a placeholder with your real component and keep the same exported name, so `App.tsx` does not need to change.

## 2. Commit and pull request rules

- Commit from **your own GitHub account**, in small steps with clear messages, e.g. `feat(owner): add coupon form validation`.
- Before opening a pull request: `npm run build` must pass, and you checked your pages on desktop **and** mobile, in dark **and** light mode.
- Pull `main` often (`git pull origin main`) to get the others' work and avoid big conflicts.
- Do not commit `node_modules/`, `dist/` or `.env` files (they are in `.gitignore`).
- **AI tools:** if you use any AI tool (ChatGPT, Copilot, Claude, Cursor, autocomplete ...), add it to `AI_USAGE.md` and keep the full conversations for the evidence ZIP. You must be able to explain every line you commit.

## 3. Routes

All routes are in `src/App.tsx`, grouped by member. Ask in the group before changing someone else's section.

- Protect a page by role with `RequireRole`:

  ```tsx
  <Route path="portal/coupons" element={<RequireRole role="owner"><CouponsPage /></RequireRole>} />
  ```

  Guests are sent to `/login?next=<the page>`; other roles see Access denied.
- Member 3 and Member 4 currently have catch-all routes (`/portal/*`, `/admin/*`). Add your specific routes **above** the catch-all.

## 4. Reading and changing data

The prototype has no server yet. All data is one object (`AppData` in `src/lib/types.ts`) saved in localStorage.
Demo data is in `src/lib/seed.ts` (stores, users, reviews, coupons, applications, tickets, notifications, clicks).

```tsx
import { useData, useCurrentUser, update } from "../lib/store";
import { storeRating, visibleReviews, isPublicStore } from "../lib/selectors";

export function MyPage() {
  const data = useData();              // whole database, re-renders on every change
  const user = useCurrentUser();       // signed-in user or null

  const myStores = data.stores.filter((s) => s.ownerId === user?.id);

  const hideStore = (id: string) =>
    update((d) => {                    // copy -> change -> save -> re-render
      const store = d.stores.find((s) => s.id === id);
      if (store) store.listing = "hidden";
    });
  ...
}
```

Rules that keep every page consistent:

- **Use the selectors** in `src/lib/selectors.ts` instead of re-writing the logic:
  `isPublicStore`, `storeRating` (average rating), `visibleReviews`, `activeCoupons`, `featuredStores`, `sortStores` ...
- A new review must be saved with `inBase: false` and `status: "visible"`, so `storeRating` includes it.
- Hiding something (store, review, coupon) must remove it from public pages immediately; the selectors already do this.
- Put small named actions (e.g. `approveApplication(id)`) at the top of your page file or in `src/lib/store.ts` if several pages need them.
- After you change `seed.ts` or the data shape, press **Prototype tools → Reset demo data**. If you change the shape of
  existing data, increase `DATA_VERSION` in `seed.ts` so old browser copies are replaced.

Already available helpers:

| Helper | File | Use |
|---|---|---|
| `login`, `logout`, `loginAsDemo`, `homeFor` | `lib/store.ts` | Member 2 login form, redirects by role |
| `toggleFavorite` | `lib/store.ts` | Favorites page (Member 2) |
| `nextNumber()` | `lib/store.ts` | Readable ids such as `APP-1051`, `SUP-1052` |
| `isValidEmail`, `passwordChecks`, `isStrongPassword` | `lib/format.ts` | Sign up and profile forms |
| `isValidWebsite`, `hostname` | `lib/format.ts` | Store submission and editing |
| `containsContactDetails` | `lib/format.ts` | Review text rule (no links / emails / phones) |
| `formatDate`, `timeAgo`, `plural`, `compactNumber` | `lib/format.ts` | Display |
| `useSimulatedLoading`, `useDocumentTitle` | `lib/hooks.ts` | Loading skeletons, browser tab title |

## 5. Building screens

Use the shared components instead of styling raw HTML, so every screen matches the Figma file and both themes:

| Need | Component (import from) |
|---|---|
| Page width and title | `Container`, `PageHeader` (`ui/kit`) |
| Buttons | `Button` (`variant`: primary, secondary, ghost, danger, soft, soft-danger; `to` for links), `IconButton` |
| Forms | `Field` + `Input` / `TextArea` / `Select` / `Checkbox`, `Segmented`, `SearchInput` |
| Messages | `Alert`, `useToast()` for confirmations, `EmptyState` for empty lists |
| Loading | `Skeleton`, `Spinner`, `useSimulatedLoading()` |
| Dialogs and confirmations | `Modal` (accessible: Escape, focus trap) |
| Ratings and price | `Stars`, `PriceLevel`, `RatingInline` |
| Store visuals | `StoreLogo`, `StoreCard`, `StoreRow`, `StoreMiniLink`, `CouponCard`, `ReviewItem`, badges (`ui/shared`) |
| Guest needs an account | `LoginPrompt` (`ui/shared`) |

Colours: use the theme classes (`bg-surface`, `text-muted`, `border-line`, `text-brand-text`, `text-ok`, `text-bad` ...)
listed in [docs/DESIGN.md](docs/DESIGN.md). **Do not hard-code hex colours**, or light mode will break.

## 6. Checklist for every screen

- [ ] Works on mobile (375 px), tablet and desktop, with no sideways scrolling
- [ ] Works in dark and light mode
- [ ] Every form shows validation errors next to the field, a loading state on submit, and a success message
- [ ] Empty lists show an `EmptyState` with a next step
- [ ] Destructive actions (delete, disable, reject) ask for confirmation in a `Modal`
- [ ] Page title set with `useDocumentTitle`
- [ ] `npm run build` passes

---

## Back end (Milestone 5)

The server foundation, every MongoDB schema, the seed data and the public catalog API are on `main`.
Each member now builds **their own routes and connects their own pages**, using the same patterns.

### B1. Set up and branch

```bash
git checkout main && git pull
npm install
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
npm run db:up                   # local MongoDB in Docker (or put your Atlas string in .env)
npm run seed                    # demo data into MongoDB
git checkout -b feature/member2-backend-auth      # see the table
npm run dev                     # API on :4000 + React app on :5173
```

| Member | Branch | Server files you own | Pages you connect |
|---|---|---|---|
| Member 2 | `feature/member2-backend-auth` | `server/routes/auth.routes.js`, `me.routes.js`, `server/middleware/auth.js` (replace the placeholder), `controllers/`, `services/`, `validators/` for accounts, favorites and reviews | `auth.tsx`, `shopper.tsx`, login state in `src/lib/store.ts` / navbar |
| Member 3 | `feature/member3-backend-owner` | `server/routes/owner.routes.js` (`/api/portal/...`) and its controllers, services, validators; evidence file storage | `owner.tsx`, `ownerParts.tsx`, `ownerTools.tsx` |
| Member 4 | `feature/member4-backend-admin` | `server/routes/admin.routes.js` (`/api/admin/...`) and its controllers, services, validators; audit log | `admin.tsx`, `admin2.tsx`, `tests/` |

Mount your router in `server/routes/index.js` (one line, see the comment there). Do not edit another member's
files without asking in the group; shared files (`models/`, `utils/`, `app.js`) change only through a pull request.

### B2. How a request flows

```
route (routes/*.routes.js)  ->  validate(...) (validators/*.js, Zod)  ->  requireRole(...) (middleware/auth.js)
  ->  controller (controllers/*.js: read req.valid, call a service, send JSON)
  ->  service (services/*.js: rules + Mongoose queries, throw ApiError on problems)
```

Example (Member 3, owner coupons):

```js
// server/validators/owner.validators.js
import { z } from "zod";
export const createCouponBody = z.object({
  storeId: z.string().min(1),
  code: z.string().trim().regex(/^[A-Za-z0-9]{4,15}$/, "4-15 letters or numbers."),
  title: z.string().trim().min(3).max(80),
  kind: z.enum(["percent", "fixed"]),
  value: z.number().positive(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD."),
});

// server/routes/owner.routes.js
import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import * as coupons from "../controllers/ownerCoupons.controller.js";
import { createCouponBody } from "../validators/owner.validators.js";
const router = Router();
router.use("/portal", requireRole("owner"));
router.post("/portal/coupons", validate({ body: createCouponBody }), coupons.create);
export default router;

// server/controllers/ownerCoupons.controller.js
import * as service from "../services/ownerCoupons.service.js";
export async function create(req, res) {
  res.status(201).json(await service.createCoupon(req.user, req.valid.body));
}

// server/services/ownerCoupons.service.js
import { Coupon, Store } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
export async function createCoupon(user, input) {
  const store = await Store.findById(input.storeId).lean();
  if (!store || store.ownerId !== user.id) throw ApiError.notFound("Store not found.");   // ownership check
  const coupon = await Coupon.create(input);   // a duplicate code becomes 409 DUPLICATE automatically
  return coupon.toJSON();
}
```

Rules every route follows:

- **Validate every input** with a Zod schema and `validate({ params, query, body })`; use the cleaned values from `req.valid`.
- **Throw `ApiError`** for expected problems (`ApiError.notFound(...)`, `ApiError.forbidden()`, `new ApiError(409, "CODE", "Message")`).
  Express 5 sends thrown errors to `middleware/errorHandler.js`, which also handles Mongoose validation errors,
  duplicate keys (409), bad JSON and database outages. No `try/catch` is needed in controllers.
- **Status codes:** 200 read/update, 201 created, 204 deleted (no body), 400 invalid input, 401 not logged in,
  403 wrong role, 404 not found / not yours, 409 duplicate or conflicting state.
- **Check ownership in the service** (an owner may only touch their own stores, applications and tickets).
- **Send `toJSON()` / `toClient()` results**, never raw documents: they turn `_id` into `id` and dates into numbers,
  matching `src/lib/types.ts`, and hide secrets such as `passwordHash`.
- **Keep secrets out of code**: read configuration from `server/config/env.js`; add new variables to `.env.example`.

### B3. Shared models and helpers

All schemas are in `server/models/` (the table in `models/index.js` shows who owns each one). Ids stay the same
strings the prototype used (`urban-nest`, `u-faisal`, `c3`), so links and seed data keep working.

| Helper | File | Use it when |
|---|---|---|
| `requireAuth`, `requireRole("owner")` | `middleware/auth.js` | Protecting a route (Member 2 makes `req.user` real) |
| `recalculateStoreRating(storeId)` | `services/rating.service.js` | **After any review is created, edited, hidden, restored or deleted** (Members 2 and 4) |
| `PUBLIC_STORE_FILTER`, `isPublicStore` | `models/Store.js` | Deciding what shoppers can see (active + approved + not disabled) |
| `nextNumber()` | `services/counter.service.js` | Readable references `APP-1051`, `SUP-1052` |
| `countActivity(storeId, field)` / `StoreActivity` | `services/activity.service.js`, `models/StoreActivity.js` | Analytics: daily `referrals`, `couponCopies`, `brokenReports` per store |
| `hashPassword`, `verifyPassword` | `utils/password.js` | Accounts (Member 2) |
| `newId("prefix")`, `uniqueSlug(name, exists)` | `utils/ids.js` | Creating records / new store ids |
| `today()`, `addDays()`, `isDayString()` | `utils/dates.js` | Coupon expiry and featured schedules (Saudi time) |
| `FEATURED_PLACE_CAPACITY` (3) | `models/FeaturedSlot.js` | Featured scheduling rule from Milestone 3 (W18) |

**Milestone 3 rules the server follows** (please match them in your pages and texts):
public pages show only **active, approved** listings (closed and hidden stores are not public), ratings use
**visible** reviews only, and each featured place holds **at most 3** items per day.

Uploaded files (Member 3, ownership evidence): store them in MongoDB (GridFS) and keep the id in
`application.evidence.fileId`. Do not write uploads to the server disk: Vercel deletes local files.

### B4. Moving a page from prototype data to the API

Use the shared client in `src/lib/api.ts`:

```tsx
import { api, useApi, ApiError } from "../lib/api";

// Read: loading / error / data / reload
const { data, error, loading, reload } = useApi<{ items: Coupon[] }>("/portal/coupons");
if (error) return <Alert tone="bad" title="Could not load coupons">{error.message}</Alert>;

// Write: show field errors next to the inputs
try {
  await api.post("/portal/coupons", form);
  reload();
} catch (err) {
  if (err instanceof ApiError && err.code === "VALIDATION_ERROR") setErrors(err.fieldErrors());
  else toast({ tone: "bad", title: "Not saved", description: err instanceof ApiError ? err.message : "Try again." });
}
```

`src/pages/public.tsx` and `src/lib/publicApi.ts` are a complete example (typed hooks, skeletons while loading,
"Try again" on errors, paging). Shared cards (`StoreCard`, `StoreRow`, `StoreMiniLink`) accept both API stores
(`PublicStore`) and prototype stores, so pages can move one at a time. Pages that still use `useData()` keep
working on the prototype data until you switch them.

### B5. Test and document your routes

- Add a test file in `server/tests/` (copy the pattern in `catalog.test.js`: `import "./setup.js"` first,
  then Supertest). Cover the normal case **and** the errors (400, 401/403, 404, 409). Run `npm run test:api`.
- Try your endpoints with `curl` or Postman before connecting the page.
- Add your endpoints to the **API reference** in `README.md` (method, path, who can call it, body, example
  request and response, error cases), in your member's subsection.
- Before a pull request: `npm run build` and `npm run test:api` pass, and your pages work on desktop and mobile.

