# Member 4 - Administrator API (Phase 5)

All routes below start with `/api/admin`. They require an authenticated administrator session (`df_session`, HttpOnly cookie). Guests receive **401**, shoppers/owners **403**. Use the existing login route; no extra production environment variables or database reseeding are required.

Lists return `{ items, total, page, limit, pages }`. Defaults: `page=1`, `limit=20`; maximum limit 100. All values are validated with Zod; user-supplied MongoDB operators are stripped by shared middleware. Errors use `{ error: { code, message, details? } }`.

| Method | Route | Query or body | Response |
|---|---|---|---|
| GET | `/dashboard` | none | Counts, oldest pending applications/unread tickets, 20 recent audit entries |
| GET | `/applications` | `page, limit, q, status=all/pending/needs_changes/decided, type=all/new/claim` | Paged applications with store and competing-claim count |
| GET | `/applications/:id` | none | `{ application, store, owner, competitors }`; safe owner projection |
| POST | `/applications/:id/decision` | `{action:"approve"}`, `{action:"reject",reason}`, or `{action:"request_changes",items:[...]}` | `{ application }` |
| GET | `/stores` | `page, limit, q, categoryId, status=all/active/hidden/closed/disabled/pending` | Paged stores |
| GET | `/stores/:id` | none | `{ store, owner }` |
| POST | `/stores` | Store input below | **201** `{ store }` |
| PATCH | `/stores/:id` | Complete store input below | `{ store }` |
| POST | `/stores/:id/status` | `{action:"disable",reason}` or `{action:"restore"}` | `{ store }` |
| DELETE | `/stores/:id` | `{ confirmName: "Exact stored name" }` | **204** |
| GET | `/categories` | none | `{ items: [...categories with storeCount] }` |
| POST | `/categories` | `{ name, icon }` | **201** `{ category }` |
| PATCH | `/categories/:id` | One or more of `name, icon, hidden, direction:"up"/"down"` | `{ category }` |
| DELETE | `/categories/:id` | `{ replacementId? }`; required when stores use category | **204** |
| GET | `/reviews` | `page, limit, q, status=reported/hidden/all` | Paged reviews with store |
| POST | `/reviews/:id/moderate` | `{action:"keep"}`, `{action:"hide",reason}`, `{action:"restore"}`, `{action:"delete",confirm:true}` | `{ rating: {average,count} }` |
| GET | `/featured` | `page, limit, status=all/running/scheduled/ended` | Paged slots, attached stores/coupons, `capacity:3` |
| GET | `/featured/options` | optional `q, storeId` | Search eligible stores by name; coupons for selected store (up to 100 each per request) |
| POST | `/featured` | `{ kind:"store"/"coupon", location:"home"/"explore", storeId, couponId?, start, end }` | **201** `{ slot }` |
| POST | `/featured/:id/action` | `{ action:"end"/"remove" }` | **204** |
| GET | `/analytics` | `period=7/30/90` or `from,to`; optional `storeId, categoryId` | Range, totals, daily points, per-store and category totals |
| GET | `/analytics.csv` | Same filters as analytics | CSV attachment with the same filtered stores/totals |
| GET | `/support` | `page, limit, q, status=all/open/answered/closed` | Paged support requests |
| GET | `/support/:id` | none | `{ ticket, owner }`; marks administrator side read |
| POST | `/support/:id/messages` | `{ text }` | `{ ticket }`; answered + owner unread + notification |
| PATCH | `/support/:id/status` | `{ status:"open"/"closed" }` | `{ ticket }` |

## Store input

```json
{
  "name": "Cedar Gifts",
  "websiteUrl": "https://cedargifts.example",
  "description": "Home accessories and carefully selected gifts.",
  "categoryId": "home",
  "priceLevel": 2,
  "keywords": ["gifts", "home"],
  "ownerEmail": "",
  "contactEmail": "",
  "verified": true
}
```

Name: 2-80 characters; description: 1-300; HTTPS website; existing category; price 1/2/3; at most 8 keywords, 30 characters each. Owner email is optional, but must identify an existing active owner when supplied. Duplicate names/websites return **409**. Updating a store preserves its approval and visibility state.

## Examples

Sign in with the existing demo administrator (fictional account documented in the project). These examples target a LOCAL instance. Use your own cookie file and do not publish it.

```bash
curl -c admin-cookie.txt -H "Content-Type: application/json" \
  -d '{"email":"admin@dealfinder.app","password":"Admin#2026"}' \
  http://localhost:4000/api/auth/login

curl -b admin-cookie.txt 'http://localhost:4000/api/admin/applications?status=pending&limit=5'

curl -b admin-cookie.txt -H "Content-Type: application/json" \
  -d '{"action":"request_changes","items":["Upload a clearer registration certificate."]}' \
  http://localhost:4000/api/admin/applications/a-1047/decision
```

A successful decision returns an application with `status:"needs_changes"`, feedback items with `done:false`, updated history and administrator details. The same application appears in the owner's `/api/portal/applications/:id` response.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are not valid.",
    "details": [{"field":"reason","message":"Too small: expected string to have >=3 characters","in":"body"}]
  }
}
```

Exact validation text may vary with the installed Zod version; clients use `code` and `details[].field`.

## Important rules

- Approval publishes a new listing or assigns an unclaimed listing. Decided/withdrawn applications return **409**. Approving one ownership claim rejects its pending/needs-changes competitors and notifies their owners.
- Mutations write administrator audit entries. A short MongoDB lease serializes administrator writes across Vercel instances, including competing decisions and featured-capacity checks. Busy writers return retryable **409 ADMIN_BUSY**. The lease expires after 30 seconds if an instance stops.
- Disabling removes public visibility and featured schedules. Restoring does not override an owner's Hidden/Closed choice. Deleting requires the exact store name and removes store-dependent data/favorites; support conversations remain, detached from the listing.
- Category names are unique ignoring case. Deleting a used category requires a valid replacement; public category order follows administrator changes. `Category.order` is optional for existing records; no migration is required.
- Hiding/deleting an imported review removes it from imported rating totals exactly once; restoring counts it as a normal visible review. All moderation recalculates the shared cached store rating.
- Featured content must be verified, active, approved and enabled. Coupon schedules must remain within coupon validity. Dates are real calendar days, start today or later, end on/after start, span at most 90 days, and respect **three items per location and kind** on every overlapping day. Ending a feature stops it immediately.
- Analytics uses recorded `StoreActivity`, actual review creation dates and Riyadh calendar-day boundaries. Future, reversed, incomplete or over-one-year ranges are rejected. CSV follows identical filters and escapes quotes/formula prefixes.
- Evidence downloads reuse Member 3's protected `/api/evidence/:id` route. Imported seed applications may have a filename without a stored file; the UI makes this clear.
