# DealFinder

**SWE 363 Web Engineering · Team 24 (Section 02) · Milestone 5: Back-End (Node.js, Express, MongoDB)**

DealFinder is an online store directory that helps shoppers **find, compare and visit trusted online stores**.
Shoppers browse verified stores by category, filter by price level, sort by community rating, read reviews,
copy coupons and continue to the store's official website. Store owners submit and manage their listings,
and administrators verify stores and moderate content so the "Verified" badge keeps its meaning.

DealFinder does **not** sell products or process payments. It links to each retailer's own website.

**Live site:** <https://dealfinder-swe363-team24.vercel.app> (API health: <https://dealfinder-swe363-team24.vercel.app/api/health>)

> **Milestone 5:** the React front end (Milestone 4) now talks to a **Node.js + Express REST API** backed by
> **MongoDB**. Public browsing (Home, Explore, Store details) already reads from the API; the account, owner and
> administrator pages are being moved from the browser-only prototype data to the API by Members 2–4.
> All data is fictional.

---

## Table of contents

- [Features](#features)
- [Tech stack and dependencies](#tech-stack-and-dependencies)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Usage](#usage)
- [API reference](#api-reference)
- [Testing](#testing)
- [Deployment (Milestone 6)](#deployment-milestone-6)
- [Project structure](#project-structure)
- [Routes](#routes)
- [Team members and roles](#team-members-and-roles)
- [Git workflow](#git-workflow)
- [Design reference (Figma)](#design-reference-figma)
- [AI usage](#ai-usage)

---

## Features

DealFinder has 24 functional requirements (FR01–FR24) across three roles, defined in the Milestone 3 requirements document.

| Area | Requirements | Screens | Owner | Status |
|---|---|---|---|---|
| Public browsing | FR02 discovery, FR03 price filter, FR04 rating sort, FR05 store details, FR08 official website | Home, Explore, Store details, 404 | Member 1 | Done |
| Shared UI | Navbar, footer, UI kit, store cards, loading / empty / error states, dark and light theme, responsive layout | All pages | Member 1 | Done |
| Accounts and shopper | FR01 accounts, FR06 favorites, FR07 reviews, FR09 owner sign-up | Log in, Sign up, Activate, Reset password, Profile, Favorites, Write a review | Member 2 | Done |
| Store owner portal | FR10–FR16 | Dashboard, Manage store, Add / Claim store, Applications, Coupons, Reviews, Analytics, Support | Member 3 | Done |
| Administrator portal | FR17–FR24 (+ admin side of FR16) | Overview, Submissions, Catalog, Add / Edit store, Categories, Moderation, Featured, Analytics, Support | Member 4 | Done |
| Quality | Requirements guide, Access denied, browser tests (`tests/`) | Guide, Access denied | Member 4 | Done |

### Public pages (Member 1)

- **Home** – search box, suggested searches, category tiles with live store counts, featured stores and coupons scheduled by administrators, and a store-owner call to action.
- **Explore** – search as you type (name, description, keywords, category), category filter, price filter ($ / $$ / $$$), *Verified only* option, sort by highest rating / lowest rating / most reviews (stores without ratings always last), grid or list view, *Featured today*, removable filter chips, *Load more*, and a helpful empty state with a *Did you mean …?* suggestion. Filters are kept in the URL, so results can be shared and the Back button works. Searching, filtering, sorting and paging run on the server (`GET /api/stores`). Following Milestone 3, only **active, approved** listings are shown (hidden, closed, pending and disabled stores are not).
- **Store details** – profile, Verified / Featured badges, star rating, active coupons only (click to copy), visible reviews with rating breakdown and sorting, owner replies, related stores and an *About this listing* panel, all from one request (`GET /api/stores/:id`).
- **Visit official website** – the server checks the website, the *You are leaving DealFinder* notice appears, then the store opens in a new tab and the server records one referral visit. If the website is down, the shopper is told clearly and can report the broken link (once); the report is counted and the store owner is notified.
- **Loading and errors** – every public page shows skeletons while loading and a clear message with *Try again* if the server cannot be reached.
- **Guest actions** – saving a store as a guest opens a *Log in to save* prompt; after logging in the user returns to the same store and it is saved automatically.
- **404 and error screens** – a friendly not-found page with search and category links, an error boundary that shows *This page hit a problem* instead of a blank screen, and an *Access denied* page for the wrong role.

### Store owner portal (Member 3)

All owner pages share one tab bar (Overview, Applications, Coupons, Reviews, Analytics, Support) with counts of what needs attention.
Owners can only open their own stores, applications and support requests; anything else shows a *not found* message.
Every owner page reads and writes MongoDB through the `/api/portal/...` routes ([API reference](#store-owner-portal-api-member-3)); the server repeats every rule and ownership check.

- **Dashboard (W08)** – summary of live listings, pending applications, website visits for the last 30 days (with the change from the previous 30 days) and live coupons; a *Needs your attention* list (changes requested, disabled stores, broken-link reports, support replies, reviews without a reply); every listing with its status and actions; recent applications; shortcuts.
- **Listing status (FR15)** – *Active*, *Hidden* or *Closed*, each with a confirmation dialog and *Undo*. Hidden and closed stores disappear from public pages right away (Milestone 3 rule: only active, approved listings are public).
- **Manage store (W11, FR12)** – edit description, category, price level, keywords and contact email with validation. The name and website of a verified store are locked because they are part of the ownership check. Broken-link reports can be cleared once the website works again.
- **Add a store (W09, FR10)** – three steps: store details, proof of ownership, review and submit. The website and name are checked for duplicates; if the website already belongs to an unclaimed listing, the owner is offered to claim it instead. The new store is saved as *Pending review* and administrators are notified.
- **Proof of ownership** – a 10-digit commercial registration number with the certificate (PDF, PNG or JPG up to 4 MB, stored in MongoDB GridFS and downloadable only by its owner and administrators), an email address on the store's domain, or a real DNS TXT record check.
- **Claim a listing (FR11)** – contact details, role and proof of ownership. Blocked when the owner already manages the store, when it already has an owner, or when the owner's earlier claim is still being reviewed.
- **My applications (W10, FR13)** – filters (In review, Needs changes, Approved, Rejected / withdrawn), a status timeline, the administrator's requested changes as a checklist, *Fix and resubmit* (enabled once every change is ticked), resubmission after a rejection (creates a new APP number), *Withdraw* with confirmation and the full history.
- **Coupons (W12, FR14)** – create, edit, pause / activate and delete (with confirmation and Undo). Codes are 4–15 letters or numbers and unique per store; percentage discounts up to 90%, fixed discounts up to 10,000 SAR; the last valid day must be within one year. Paused and expired coupons are hidden from shoppers.
- **Reviews and replies** – filter by store, stars and *Needs reply*; reply, edit or delete a reply (5–500 characters, no links, emails or phone numbers); report a review to the moderators once.
- **Analytics** – daily website visits for 7, 30 or 90 days (bar chart with a table view for screen readers), best day, coupon copies, new reviews, visits per store and coupons ranked by copies.
- **Platform support (W13, FR16)** – requests with status filters, a new request form (topic, optional store, subject, message of 20+ characters) and the conversation with the DealFinder team; opening a request marks the reply as read; *Close request*, and replying reopens it.

### Administrator portal (Member 4)

All admin pages share one sub-navigation (Overview, Submissions, Catalog, Categories, Moderation, Featured, Analytics, Support) with live counts of what is waiting.
Every decision is written to the activity log, and the affected store owner gets a notification.

- **Overview** – six live numbers (submissions waiting, reported reviews, open support requests, live stores, referral visits in 30 days, featured today), a *Needs a decision* list ordered by priority and age, and recent administrator activity.
- **Submissions (FR17)** – Waiting / With owner / Decided tabs, search by store, owner or APP number, type filter, and a *Competing claim* warning when two owners claim the same store. The submission page shows the store, the proof of ownership (with warnings such as a 9-digit registration number or a missing DNS record), the owner and the history. *Approve*, *Request changes* (1–5 items, each 10+ characters) and *Reject* (reason of 20+ characters, with quick reasons). Approving a claim gives the owner the listing and rejects the competing claim automatically. If another admin already decided, nothing is changed and a clear message is shown.
- **Catalog (FR19, FR20)** – every store with its status (Live, Closed, Hidden by owner, Disabled, Waiting for review, Changes requested, Rejected), search, status and category filters. *Disable* asks for a reason and hides the store everywhere immediately (with Undo); *Restore* brings it back; *Delete* lists what will be removed (reviews, coupons, featured slots, submissions, favorites) and requires typing the store name.
- **Add / edit a store (FR18, FR19)** – name, https website, category, price level, description (20–300 characters), up to 10 keywords, contact email and the Verified badge, with a live preview. Duplicate names and websites are rejected. Leaving with unsaved changes asks for confirmation.
- **Categories (FR21)** – add with an icon picker, rename, move up / down (this is the order on Home and Explore), hide / show (with Undo), and delete; deleting a category that still has stores asks where to move them.
- **Review moderation (FR22)** – Reported / Hidden / All tabs with search. *Keep* dismisses the reports (with Undo), *Hide* needs a reason and shows how the store's rating will change, *Restore* and *Delete* (with confirmation). Hidden and deleted reviews stop counting toward the rating immediately, including reviews that were part of the imported rating history.
- **Featured content (FR23)** – Showing now / Scheduled / Ended. Schedule a store (Home or Explore) or a coupon (Home) with a first and last day. Rules: live stores and active coupons only, no past start dates, at most 60 days, a coupon slot cannot outlast the coupon, no duplicate slot for the same item, and at most 6 stores and 6 coupons on Home (4 stores on Explore) on any day. Running slots warn when their store or coupon is no longer shown; *End now* or *Remove*.
- **Analytics (FR24)** – 7 / 30 / 90 days or a custom range (validated), category filter, totals with the change against the previous period, a referral-visits chart (daily, weekly for long ranges) with hover / keyboard values and a table view, stores ranked by visits with share and change, and **Export CSV** of exactly what is shown.
- **Support (admin side of FR16)** – owners' requests with Open / Answered / Closed filters and search; opening a request marks it read; replying notifies the owner; close and reopen.
- **Requirements guide** (`/guide`) – FR01–FR24 and the two extras, each with its screen, its owner and the steps to try (including error cases), filterable by role; *Open as …* signs in with the matching demo account.
- **Access denied** – shown when a signed-in user opens another role's page, with a button to log in with the right account.

---

## Tech stack and dependencies

| Purpose | Package | Version |
|---|---|---|
| UI framework | [React](https://react.dev) + React DOM | 19 |
| Language | [TypeScript](https://www.typescriptlang.org) | 5.9 |
| Build tool / dev server | [Vite](https://vite.dev) + `@vitejs/plugin-react` | 6 |
| Styling | [Tailwind CSS](https://tailwindcss.com) + `@tailwindcss/vite` | 4 |
| Routing | [React Router](https://reactrouter.com) (`react-router-dom`) | 7 |
| Icons | [Lucide React](https://lucide.dev) | 1.x |
| Fonts | Inter (body) and Outfit (headings) from Google Fonts | – |
| **Back end** runtime | [Node.js](https://nodejs.org) | 20.19+ (tested on 24) |
| Web framework | [Express](https://expressjs.com) | 5 |
| Database | [MongoDB](https://www.mongodb.com) (local Docker or MongoDB Atlas) | 8 |
| Database library | [Mongoose](https://mongoosejs.com) | 9 |
| Input validation | [Zod](https://zod.dev) | 4 |
| Security | [Helmet](https://helmetjs.github.io) (headers), [cors](https://github.com/expressjs/cors), [express-rate-limit](https://github.com/express-rate-limit/express-rate-limit) | 8 / 2 / 8 |
| Configuration | [dotenv](https://github.com/motdotla/dotenv) | 18 |
| Development tools | [concurrently](https://github.com/open-cli-tools/concurrently) (run web + API), [tsx](https://tsx.is) (seed script), [Supertest](https://github.com/ladjs/supertest) (API tests), Docker Desktop (local MongoDB) | – |

---

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) **20.19 or newer** (includes npm)
- Git
- A MongoDB database, either:
  - **Local (recommended for development):** [Docker Desktop](https://www.docker.com/products/docker-desktop/), then `npm run db:up` starts MongoDB 8 from `compose.yaml`, or
  - **Cloud:** a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (see [Environment variables](#environment-variables)).

### Installation and first run

```bash
git clone https://github.com/abooodi123/dealfinder-swe363-team24.git
cd dealfinder-swe363-team24
npm install
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
npm run db:up             # start the local MongoDB (Docker). Skip if you use Atlas.
npm run seed              # load the demo data into the database
npm run dev               # start the API (port 4000) and the React app (port 5173)
```

Open <http://localhost:5173>. The React app sends every `/api` request to the Express server
(Vite proxy), so the browser sees one website, exactly like the deployed version.
Check the server at <http://localhost:4000/api/health>.

`npm run seed` deletes the DealFinder collections and loads the demo data again, so you can always
return to a known state. It refuses to touch a non-local database unless you add `-- --yes`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the API and the React app together (both reload on changes) |
| `npm run dev:api` | Start only the API on <http://localhost:4000/api> |
| `npm run dev:web` | Start only the React app on <http://localhost:5173> |
| `npm run seed` | Replace the database contents with the demo data |
| `npm run test:api` | Run the API tests against a separate test database |
| `npm run db:up` / `npm run db:down` | Start / stop the local MongoDB in Docker |
| `npm run build` | Type-check and build the React app into `dist/` |
| `npm start` | Serve the API **and** the built React app on one port (run `npm run build` first) |
| `npm run preview` | Serve the built React app only |
| `npm run typecheck` | Run the TypeScript compiler without building |

---

## Environment variables

Copy `.env.example` to `.env` and adjust it. `.env` is git-ignored; never commit it or paste real values into
chats, issues or AI tools. The server checks the variables at start-up and stops with a clear message if
`MONGODB_URI` is missing.

| Variable | Used by | Required | Example / default | Purpose |
|---|---|---|---|---|
| `MONGODB_URI` | API | **Yes** | `mongodb://127.0.0.1:27017/dealfinder` | MongoDB connection string. For Atlas use the string from *Atlas → Connect → Drivers* and put the database name `/dealfinder` before the `?`. |
| `PORT` | API | No | `4000` | Port of the local API server (ignored on Vercel). |
| `NODE_ENV` | API | No | `development` | `production` turns off request logging and trusts the hosting proxy. |
| `CLIENT_ORIGIN` | API | No | *(empty)* | Extra web origins allowed to call the API from a browser (CORS), comma-separated. Leave empty when the app and API share one domain. |
| `RATE_LIMIT_PER_MINUTE` | API | No | `300` | Requests per minute allowed from one IP address to `/api`. |
| `SESSION_HOURS` | API | No | `168` | How long a login lasts before the user must log in again (hours; 168 = 7 days). |
| `EMAIL_LINKS_IN_RESPONSE` | API | No | `true` locally, `false` in production | No email service: `true` returns password-reset links in the API response so the page can show them. Keep it off on the live site. |
| `VITE_API_URL` | React app | No | *(empty)* | Base URL of the API if it runs on another domain. Only `VITE_` variables reach the browser, so never put secrets in them. |

### Browser tests (Member 4)

`tests/test_admin.py` checks the administrator portal end to end in a real browser (20 checks: access control, FR16–FR24 normal and error cases, no page wider than a 375 px phone, no JavaScript errors).

```bash
pip install playwright
python -m playwright install chromium
npm run dev                                                      # terminal 1
DEALFINDER_URL=http://localhost:5173 python tests/test_admin.py  # terminal 2
```

See [tests/README.md](tests/README.md).

---

## Usage

### Demo accounts

Log in on the **Log in** page, or use the orange **Prototype tools** button (bottom-left of every page) to sign in with one click:

| Role | Email | Password |
|---|---|---|
| Shopper | `noura@example.com` | `Shopper#2026` |
| Store owner | `faisal@example.com` | `Owner#2026` |
| Administrator | `admin@dealfinder.app` | `Admin#2026` |

Prototype tools can also switch between dark and light mode and **reset the demo data** to its original state.
Pages already connected to the API read the MongoDB database instead: to reset it, run `npm run seed`.
The same accounts exist in the database, with hashed passwords.

### Things to try (public pages)

1. **Search from Home** – type `skincare` and press Search, or click a suggestion such as *lamp*.
2. **Filter and sort** – on Explore choose *Home & Garden*, price `$$`, then sort by *Lowest rating*. Switch to the list view.
3. **Empty state** – search for `parfume`; DealFinder suggests *perfume*.
4. **Store details** – open *Urban Nest*: only the active coupon is shown (expired and paused ones are hidden), and a moderated review is not displayed.
5. **Leaving notice** – press *Visit official website*, then *Stay on DealFinder* or *Continue to website*.
6. **Website down** – open *Palm & Pine Decor* and press *Visit official website*, then *Report broken link*.
7. **Guest save** – as a guest press *Save to favorites*, choose *Log in*, sign in as the shopper and you return to the store with it saved.
8. **Store owner** – sign in as the store owner (all owner pages use the database). Open *Aroma Lane needs changes*: the resubmit form rejects the 9-digit registration number until it has 10 digits, and every requested change must be ticked. Set *Urban Nest* to *Hidden* and it disappears from Explore (*Undo* brings it back). Create a coupon, reply to the 3-star review, and add a store with a PDF certificate: it appears under *My applications* as *Pending review*. Adding a store with the website `https://loomlinen.sa` is refused as a duplicate and suggests claiming *Loom & Linen* instead.
9. **Administrator** – sign in as the administrator, open *Submissions* and approve *Henna House*; it appears on Explore with the Verified badge. The [requirements guide](http://localhost:5173/guide) lists what to try for FR17–FR24.
10. **Responsive** – resize the window or use the browser's device toolbar; the filters collapse behind a *Filters* button and the navbar becomes a menu on mobile.

---

## API reference

All endpoints are under **`/api`** (locally `http://localhost:4000/api`, or `http://localhost:5173/api`
through the dev proxy). Requests and responses use JSON. Dates are numbers (milliseconds since 1970);
calendar days such as coupon expiry are `"YYYY-MM-DD"` strings in Saudi Arabia's time zone.

### Conventions

**Errors** always have the same shape and an HTTP status code that matches the problem:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some fields are not valid.",
             "details": [{ "field": "price", "message": "Use 1 ($), 2 ($$) or 3 ($$$).", "in": "query" }] } }
```

| Status | `code` examples | When |
|---|---|---|
| 200 / 201 | – | Success (201 when something was created or counted) |
| 400 | `VALIDATION_ERROR`, `INVALID_CATEGORY`, `INVALID_JSON`, `INVALID_VALUE` | Invalid input; `details` lists each field |
| 401 / 403 | `UNAUTHENTICATED`, `FORBIDDEN` | Not logged in / wrong role (accounts: Member 2) |
| 404 | `STORE_NOT_FOUND`, `STORE_UNAVAILABLE`, `COUPON_UNAVAILABLE`, `ROUTE_NOT_FOUND` | Missing or not public |
| 409 | `DUPLICATE` | A unique value already exists (e.g. email, coupon code) |
| 413 | `PAYLOAD_TOO_LARGE` | Body larger than 200 KB |
| 429 | `RATE_LIMITED` | Too many requests from one IP address |
| 503 | `WEBSITE_UNREACHABLE`, `DATABASE_UNAVAILABLE` | A dependency is not responding |
| 500 | `INTERNAL_ERROR` | Unexpected error (details are logged on the server only) |

**Stores** in public responses (`PublicStore` in `src/lib/types.ts`) contain the public fields of a store plus
`rating` `{ average, count }` (`average` is `null` when there are no ratings), `category` `{ id, name, icon }`
and `featured` (featured anywhere today). Owner and admin data (broken-link counts, contact email, disable
reasons) is never sent.

### Public endpoints (Member 1, no login needed)

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Server and database status |
| GET | `/api/home` | Home page: stats, categories with counts, today's featured stores and coupons |
| GET | `/api/categories` | Visible categories with their number of public stores |
| GET | `/api/stores` | Search, filter, sort and page through public stores (FR02–FR04) |
| GET | `/api/stores/:id` | Store details: store, active coupons, visible reviews, star breakdown, related stores (FR05) |
| GET | `/api/featured?location=home\|explore` | Today's featured stores and coupons for a place (FR23) |
| GET | `/api/stores/:id/website` | Is the official website reachable? (FR08) |
| POST | `/api/stores/:id/referrals` | Count one visit to the official website (FR08) |
| POST | `/api/stores/:id/broken-reports` | Report that the website did not open; notifies the owner |
| POST | `/api/coupons/:id/copies` | Count one copy of a live coupon code |

#### `GET /api/stores`

| Query parameter | Values | Default |
|---|---|---|
| `q` | Search text (≤ 100 characters). Every word must appear in the name, description, keywords or category name; partial words match. | – |
| `category` | Category id, e.g. `home`. Must exist (`400 INVALID_CATEGORY` otherwise). | all |
| `price` | `1` ($), `2` ($$) or `3` ($$$) | all |
| `verified` | `1` = verified stores only | all |
| `sort` | `rating-desc`, `rating-asc`, `reviews` (stores without ratings always last) | `rating-desc` |
| `page`, `limit` | Page number (≥ 1) and page size (1–50) | `1`, `12` |

```bash
curl "http://localhost:4000/api/stores?category=home&price=2&sort=rating-asc&limit=2"
```

```json
{
  "items": [
    {
      "id": "urban-nest-kids", "name": "Urban Nest Kids", "description": "Playful furniture and storage for children’s rooms.",
      "categoryId": "home", "priceLevel": 2, "websiteUrl": "https://urbannestkids.com", "keywords": ["kids", "furniture", "storage"],
      "ownerId": "u-omar", "hue": 79, "approval": "approved", "listing": "active", "verified": true, "disabled": false,
      "addedBy": "owner", "createdAt": 1790388870931, "updatedAt": 1796436871238,
      "rating": { "average": 4.3, "count": 58 },
      "category": { "id": "home", "name": "Home & Garden", "icon": "House" },
      "featured": false
    },
    { "id": "loom-linen", "name": "Loom & Linen", "...": "..." }
  ],
  "page": 1, "limit": 2, "total": 3, "totalPublic": 17, "hasMore": true
}
```

When nothing matches a search, the response also has a suggestion:

```bash
curl "http://localhost:4000/api/stores?q=parfume"
# { "items": [], "page": 1, "limit": 12, "total": 0, "totalPublic": 17, "hasMore": false, "suggestion": "perfume" }
```

```bash
curl "http://localhost:4000/api/stores?price=7&sort=cheap"
# 400 { "error": { "code": "VALIDATION_ERROR", "message": "Some fields are not valid.", "details": [
#   { "field": "price", "message": "Use 1 ($), 2 ($$) or 3 ($$$).", "in": "query" },
#   { "field": "sort", "message": "Use rating-desc, rating-asc or reviews.", "in": "query" } ] } }
```

#### `GET /api/stores/:id`

```bash
curl http://localhost:4000/api/stores/urban-nest
```

```json
{
  "store": { "id": "urban-nest", "name": "Urban Nest", "rating": { "average": 4.6, "count": 332 },
             "category": { "id": "home", "name": "Home & Garden", "icon": "House" }, "featured": false, "...": "..." },
  "coupons": [ { "id": "c3", "storeId": "urban-nest", "code": "NEST15", "title": "15% off lighting",
                 "description": "Applies to all lamps and light fixtures.", "kind": "percent", "value": 15,
                 "expiresAt": "2027-01-19", "active": true, "copies": 141, "createdAt": 1793844870931 } ],
  "reviews": [ { "id": "r-urban-nest-noorb-0", "storeId": "urban-nest", "userId": null, "userName": "Noor B.", "rating": 3,
                 "comment": "Shipping took six days. The lamp is lovely but I expected it sooner.",
                 "createdAt": 1796418870931, "status": "visible", "inBase": true } ],
  "ratingDistribution": { "1": 0, "2": 0, "3": 1, "4": 1, "5": 2 },
  "related": [ { "id": "loom-linen", "...": "..." } ]
}
```

| Case | Response |
|---|---|
| Closed, hidden, pending, rejected or disabled listing | `404 { "error": { "code": "STORE_UNAVAILABLE", "message": "This store is not available right now." } }` |
| No store with this id | `404 STORE_NOT_FOUND` |
| Id that is not a slug (`/api/stores/Bad Id`) | `400 VALIDATION_ERROR` |

#### `GET /api/home`

```json
{
  "stats": { "publicStores": 17, "verifiedStores": 15, "communityReviews": 24 },
  "categories": [ { "id": "electronics", "name": "Electronics", "icon": "Cpu", "hidden": false,
                    "createdAt": 1796436770931, "updatedAt": 1796436871091, "storeCount": 4 } ],
  "featuredStores": [ { "id": "velvet-vine", "...": "..." }, { "id": "cloudnexus", "...": "..." } ],
  "featuredCoupons": [ { "coupon": { "id": "c2", "code": "THREADS15", "...": "..." }, "store": { "id": "velvet-vine", "...": "..." } } ]
}
```

`GET /api/featured?location=explore` returns `{ "location": "explore", "stores": [...], "coupons": [...] }`.
Each place shows at most **3** items per day (Milestone 3, W18) and skips stores or coupons that are no longer available.

#### Official website and counters

```bash
curl http://localhost:4000/api/stores/urban-nest/website
# 200 { "storeId": "urban-nest", "url": "https://urbannest.sa", "host": "urbannest.sa", "reachable": true }

curl -X POST http://localhost:4000/api/stores/urban-nest/referrals
# 201 { "recorded": true, "url": "https://urbannest.sa" }

curl -X POST http://localhost:4000/api/stores/palm-pine/referrals
# 503 { "error": { "code": "WEBSITE_UNREACHABLE", "message": "palmandpine.sa is not responding right now." } }

curl -X POST http://localhost:4000/api/stores/palm-pine/broken-reports
# 201 { "reported": true }

curl -X POST http://localhost:4000/api/coupons/c3/copies
# 201 { "copies": 142 }
curl -X POST http://localhost:4000/api/coupons/c4/copies      # expired coupon
# 404 { "error": { "code": "COUPON_UNAVAILABLE", "message": "This coupon is no longer available." } }
```

In the demo data, *Palm & Pine Decor* is marked as a website that does not respond (`websiteDown`), so the
"website down" flow can be shown without depending on a real external site.

Referral visits, coupon copies and broken-link reports are counted per store per day in the `storeactivities`
collection (used by the owner and administrator analytics).

### Accounts, owner and administrator endpoints (Members 2–4)

These sections are added by each member as their routes are built (see [CONTRIBUTING.md](CONTRIBUTING.md)):

- **Store owner portal (Member 3):** `/api/portal/...` – see [below](#store-owner-portal-api-member-3).
- **Administrator portal (Member 4):** `/api/admin/...` – *to be documented by Member 4.*

### Account endpoints (Member 2: FR01, FR09)

Logging in sets an **httpOnly session cookie** (`df_session`, `SameSite=Lax`, `Secure` in production).
Browsers send it automatically; with curl, keep it with `-c cookies.txt` and send it with `-b cookies.txt`.
A session lasts `SESSION_HOURS` (7 days); passwords are hashed with scrypt, and only a SHA-256 hash of the
session and link tokens is stored. Failed sign-up, login and reset attempts are limited to 10 per IP every 15 minutes.

| Method and path | Who | Body | Success | Errors |
|---|---|---|---|---|
| `POST /api/auth/register` | anyone | `name, email, password, role?, businessName?, phone?, acceptTerms` | 201 `{ user, activationLink }` | 400, 409 `EMAIL_TAKEN` |
| `POST /api/auth/login` | anyone | `email, password` | 200 `{ user }` + cookie | 400, 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_SUSPENDED` / `ACCOUNT_NOT_ACTIVATED` |
| `POST /api/auth/logout` | anyone | – | 204 | – |
| `POST /api/auth/activate` | anyone | `token` | 204 | 400 `INVALID_TOKEN` |
| `POST /api/auth/forgot-password` | anyone | `email` | 200 `{ resetLink }` | 400 |
| `POST /api/auth/reset-password` | anyone | `token, password` | 204 (all sessions end) | 400 `INVALID_TOKEN` |
| `GET /api/me` | signed in | – | 200 `{ user }` | 401 |

```bash
curl -X POST http://localhost:4000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Sara Ali","email":"sara@example.com","password":"Strong#Pass1","acceptTerms":true}'
# 201 { "user": { "id": "usr_...", "email": "sara@example.com", "role": "shopper", "activated": false, ... },
#       "activationLink": "/activate?token=..." }

curl -c cookies.txt -X POST http://localhost:4000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"noura@example.com","password":"Shopper#2026"}'
# 200 { "user": { "id": "u-noura", "name": "Noura Al-Dosari", "role": "shopper", "favorites": [...], ... } }

curl -b cookies.txt http://localhost:4000/api/me
# 200 { "user": { ... } }         without the cookie: 401 { "error": { "code": "UNAUTHENTICATED", ... } }

curl -X POST http://localhost:4000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"noura@example.com","password":"wrong"}'
# 401 { "error": { "code": "INVALID_CREDENTIALS", "message": "The email or password is not correct." } }
```

There is no email service yet. The sign-up answer contains the **activation link** (valid 24 hours), and logging
in to an account that is not active returns a new one in `error.details.activationLink`. Password-reset links
(valid 30 minutes) are only returned when `EMAIL_LINKS_IN_RESPONSE=true`; on the live site the answer is
`{ "resetLink": null }` for every email, so it does not reveal who has an account. Each link works once.

### Profile and favorites endpoints (Member 2: FR01, FR06)

| Method and path | Who | Body | Success | Errors |
|---|---|---|---|---|
| `PATCH /api/me` | signed in | `name?` (owners also `businessName?, phone?`) | 200 `{ user }` | 400, 401 |
| `PUT /api/me/email` | signed in | `email, password` | 200 `{ user }` | 400 `WRONG_PASSWORD`, 409 `EMAIL_TAKEN` |
| `PUT /api/me/password` | signed in | `currentPassword, newPassword` | 204 (other browsers logged out) | 400 `WRONG_PASSWORD` |
| `DELETE /api/me` | signed in | `password` | 204 (reviews stay as "Former member") | 400 `WRONG_PASSWORD`, 403 admin, 409 `OWNER_HAS_STORES` |
| `GET /api/me/favorites` | shopper | – | 200 `{ items, unavailable }` | 401, 403 |
| `PUT /api/me/favorites/:storeId` | shopper | – | 200 `{ favorites }` (saved once) | 404 `STORE_NOT_FOUND` |
| `DELETE /api/me/favorites/:storeId` | shopper | – | 200 `{ favorites }` | 400 |

```bash
curl -b cookies.txt -X PUT http://localhost:4000/api/me/favorites/urban-nest
# 200 { "favorites": ["velvet-vine", "pureglow", "urban-nest"] }

curl -b cookies.txt http://localhost:4000/api/me/favorites
# 200 { "items": [ { "id": "urban-nest", "name": "Urban Nest", "rating": { "average": 4.6, "count": ... }, ... } ],
#       "unavailable": [] }

curl -b cookies.txt -X PUT http://localhost:4000/api/me/favorites/pixelvault        # closed store
# 404 { "error": { "code": "STORE_NOT_FOUND", "message": "This store is not available." } }
```

`items` are saved public stores, newest first, in the same shape as `GET /api/stores`; `unavailable` lists saved
stores that were hidden, closed or removed (`{ id, name }`) so the shopper can remove them.

### Review endpoints (Member 2: FR07, reports for FR22)

| Method and path | Who | Body | Success | Errors |
|---|---|---|---|---|
| `POST /api/stores/:id/reviews` | shopper | `rating` (1–5), `comment` (10–1000 characters, no links, emails or phone numbers) | 201 `{ review, rating }` | 400, 404 `STORE_NOT_FOUND`, 409 `REVIEW_EXISTS` |
| `GET /api/stores/:id/reviews/mine` | shopper | – | 200 `{ review }` (`null` if none) | 401, 403 |
| `PATCH /api/reviews/:id` | the author | `rating?, comment?` | 200 `{ review, rating }` | 400, 404 `REVIEW_NOT_FOUND` |
| `DELETE /api/reviews/:id` | the author | – | 204 | 404 `REVIEW_NOT_FOUND` |
| `POST /api/reviews/:id/reports` | signed in | `reason, note?` (`note` required for `Other`) | 201 `{ reported: true }` | 400, 403 own review, 404, 409 `ALREADY_REPORTED` |

```bash
curl -b cookies.txt -X POST http://localhost:4000/api/stores/urban-nest/reviews -H "Content-Type: application/json" \
  -d '{"rating":5,"comment":"Fast delivery and the lamp looks great."}'
# 201 { "review": { "id": "rev_...", "rating": 5, "status": "visible", ... }, "rating": { "average": 4.6, "count": ... } }

curl -b cookies.txt -X POST http://localhost:4000/api/stores/urban-nest/reviews -H "Content-Type: application/json" \
  -d '{"rating":4,"comment":"Call me on +966 50 123 4567"}'
# 400 { "error": { "code": "VALIDATION_ERROR", "message": "Some fields are not valid.",
#       "details": [{ "field": "comment", "message": "Remove links, email addresses and phone numbers.", "in": "body" }] } }
```

`rating` in the answers is the store's new `{ average, count }`: the store's rating is recalculated after every
review is created, edited or deleted. One review per shopper per store is also enforced by a unique index.
`reason` is one of `Spam or fake`, `Offensive or abusive`, `Not about this store`, `Contains personal information`, `Other`.
Someone else's review gives 404 (not 403), so the API does not reveal that it exists.

### Store owner portal API (Member 3)

Routes: `server/routes/owner.routes.js` · services: `ownerStores.service.js`, `ownerTools.service.js`, `evidence.service.js` ·
rules: `server/validators/owner.validators.js` · tests: `server/tests/owner.test.js` · client: `src/lib/ownerApi.ts`.

**Who can call them:** every `/api/portal/...` route needs a signed-in **store owner** (401 `UNAUTHENTICATED` for guests,
403 `FORBIDDEN` for shoppers and administrators). Records that belong to another owner answer **404** (not 403), so owners
cannot discover which ids exist. `GET /api/evidence/:id` is also open to administrators.

| Method | Path | What it does | Success |
|---|---|---|---|
| GET | `/api/portal/dashboard` | Stores (with 30-day visits and latest application), summary tiles, items needing attention | 200 |
| GET | `/api/portal/badges` | `{ needsChanges, unreadTickets }` for the tab counters | 200 |
| GET | `/api/portal/stores` | My listings (`?approved=1` = approved and enabled only) | 200 |
| POST | `/api/portal/stores` | Submit a new store (FR10): creates a *pending* store + application, notifies admins | 201 |
| GET | `/api/portal/stores/:id` | One listing, its latest application and `stats` (visits, live coupons) | 200 |
| PATCH | `/api/portal/stores/:id` | Edit the profile (FR12); only the fields sent are changed | 200 |
| PATCH | `/api/portal/stores/:id/listing` | `{ listing: "active" \| "hidden" \| "closed" }` (FR15) | 200 |
| DELETE | `/api/portal/stores/:id/broken-reports` | Clear broken-link reports | 204 |
| POST | `/api/portal/claims` | Claim an unowned public listing (FR11) | 201 |
| GET | `/api/portal/applications` | My applications + counts (`?status=all\|review\|changes\|approved\|closed`) (FR13) | 200 |
| GET | `/api/portal/applications/:id` | Details, `canResubmit`, `newerApplication` | 200 |
| PATCH | `/api/portal/applications/:id/feedback/:feedbackId` | `{ done: true }` – tick a requested change | 200 |
| POST | `/api/portal/applications/:id/resubmit` | Needs changes → same application back to *pending*; rejected → new APP number | 200 |
| POST | `/api/portal/applications/:id/withdraw` | Withdraw while pending / needs changes (an unapproved new store is removed) | 200 |
| POST | `/api/portal/evidence` | Upload a certificate: raw PDF/PNG/JPG body, name in `X-File-Name` (max 4 MB) | 201 |
| GET | `/api/portal/evidence/dns-token?websiteUrl=` | The TXT record the owner must add | 200 |
| POST | `/api/portal/evidence/dns-check` | `{ websiteUrl }` → `{ verified }` (real DNS lookup) | 200 |
| GET | `/api/evidence/:id` | Download evidence (its owner or an administrator only) | 200 |
| GET | `/api/portal/coupons` | Coupons with `state` live / paused / expired and counts (`?storeId=&status=`) (FR14) | 200 |
| POST | `/api/portal/coupons` | Create a coupon | 201 |
| PATCH | `/api/portal/coupons/:id` | Edit, pause or activate (`{ active: false }`) | 200 |
| DELETE | `/api/portal/coupons/:id` | Delete (also removed from featured schedules) | 204 |
| GET | `/api/portal/reviews` | Visible reviews of my approved stores (`?storeId=`) | 200 |
| PUT | `/api/portal/reviews/:id/reply` | `{ text }` – post or edit the public reply | 200 |
| DELETE | `/api/portal/reviews/:id/reply` | Delete the reply | 204 |
| POST | `/api/portal/reviews/:id/flags` | `{ reason, note? }` – report a review once; notifies moderators | 201 |
| GET | `/api/portal/analytics` | Daily visits, totals vs. previous period, coupons, visits per store (`?storeId=&days=7\|30\|90`) | 200 |
| GET | `/api/portal/support` | My support requests + counts (`?status=all\|open\|answered\|closed`) (FR16) | 200 |
| POST | `/api/portal/support` | New request `{ topic, storeId?, subject, message }`; notifies admins | 201 |
| GET | `/api/portal/support/:id` | Conversation; marks the team's reply as read | 200 |
| POST | `/api/portal/support/:id/messages` | `{ text }` – reply (reopens a closed request) | 201 |
| POST | `/api/portal/support/:id/close` | Close the request | 200 |

**Rules the server enforces** (same messages as the forms): store name 2–60 characters, `https://` website, description
20–300, a visible category, price level 1–3, 1–10 keywords (lower-cased, duplicates removed), optional contact email; no name
or website already used by another non-rejected listing (409 `DUPLICATE_STORE`, with `claimable: true` when the existing
listing has no owner); a verified store's name and website are locked (409 `FIELD_LOCKED`). Evidence: CR number of exactly
10 digits **and** an uploaded file that belongs to the same owner, or an email on the store's own domain, or the owner's DNS
TXT record found on the domain. Coupons: code 4–15 letters/digits, unique per store (409 `DUPLICATE_CODE`), title 5–60,
whole-number value (percent ≤ 90, fixed ≤ 10,000 SAR), last valid day from today up to one year, only for approved,
enabled stores (409 `NOT_APPROVED` / `STORE_DISABLED`). Replies 5–500 characters without links, emails or phone numbers.

#### `POST /api/portal/evidence` then `POST /api/portal/stores`

```bash
# 1. Upload the commercial registration certificate (raw file body)
curl -X POST http://localhost:4000/api/portal/evidence -b cookies.txt \
  -H "Content-Type: application/octet-stream" -H "X-File-Name: cr-cedar.pdf" --data-binary @cr-cedar.pdf
# 201 { "file": { "id": "6752f0c1a4e5b3d2c1a09f88", "fileName": "cr-cedar.pdf", "fileSize": 182344, "contentType": "application/pdf" } }
# 413 FILE_TOO_LARGE (over 4 MB) · 415 UNSUPPORTED_FILE (not a real PDF/PNG/JPG) · 400 FILE_REQUIRED (empty body)

# 2. Submit the store with the file id
curl -X POST http://localhost:4000/api/portal/stores -b cookies.txt -H "Content-Type: application/json" -d '{
  "store": { "name": "Cedar Candles", "websiteUrl": "https://cedarcandles.sa",
             "description": "Hand-poured soy candles and reed diffusers made in Dammam.",
             "categoryId": "home", "priceLevel": 2, "keywords": "candles, diffusers", "contactEmail": "" },
  "evidence": { "method": "registration", "regNumber": "1010999888", "fileId": "6752f0c1a4e5b3d2c1a09f88" },
  "confirmed": true }'
# 201 { "store": { "id": "cedar-candles", "approval": "pending", "ownerId": "u-faisal", ... },
#       "application": { "id": "a-1051", "ref": "APP-1051", "type": "new", "status": "pending",
#                        "evidence": { "method": "registration", "fileId": "6752...", "fileName": "cr-cedar.pdf", ... }, ... } }
# 409 { "error": { "code": "DUPLICATE_STORE", "message": "This store is already listed on DealFinder.", "details": [
#   { "field": "websiteUrl", "message": "loomlinen.sa is already listed as \"Loom & Linen\". If it is yours, claim that listing instead.",
#     "storeId": "loom-linen", "claimable": true } ] } }
# 400 VALIDATION_ERROR with details such as { "field": "store.description" }, { "field": "evidence.fileId" }, { "field": "confirmed" }
```

#### `PATCH /api/portal/stores/:id/listing`

```bash
curl -X PATCH http://localhost:4000/api/portal/stores/urban-nest/listing -b cookies.txt \
  -H "Content-Type: application/json" -d '{ "listing": "hidden" }'
# 200 { "store": { "id": "urban-nest", "listing": "hidden", ... }, "previous": "active" }   (GET /api/stores/urban-nest now answers 404)
# 409 NOT_APPROVED (store still in review) · 409 STORE_DISABLED · 404 STORE_NOT_FOUND (not your store)
```

#### `POST /api/portal/claims`

```bash
curl -X POST http://localhost:4000/api/portal/claims -b cookies.txt -H "Content-Type: application/json" -d '{
  "storeId": "stridelab", "phone": "+966 50 123 4567", "position": "Owner",
  "evidence": { "method": "email", "emailVerified": "faisal@stridelab.example" }, "confirmed": true }'
# 201 { "application": { "ref": "APP-1052", "type": "claim", "status": "pending", ... } }
# 409 CLAIM_PENDING (details.applicationId) · 409 ALREADY_CLAIMED · 409 ALREADY_OWNER · 404 STORE_NOT_FOUND (not public)
```

#### `POST /api/portal/applications/:id/resubmit`

```bash
curl -X POST http://localhost:4000/api/portal/applications/a-1038/resubmit -b cookies.txt -H "Content-Type: application/json" -d '{
  "store": { "name": "Aroma Lane", "websiteUrl": "https://aromalane.sa", "description": "Scented candles and diffusers made with natural wax.",
             "categoryId": "beauty", "priceLevel": 1, "keywords": "candles, diffusers" },
  "evidence": { "method": "email", "emailVerified": "faisal@aromalane.sa" } }'
# 200 { "application": { "id": "a-1038", "ref": "APP-1038", "status": "pending", ... } }
# 409 FEEDBACK_OPEN ("Tick the 2 requested changes first.") · 409 CANNOT_RESUBMIT (not the latest, or not needs_changes / rejected)
```

#### `POST /api/portal/coupons`

```bash
curl -X POST http://localhost:4000/api/portal/coupons -b cookies.txt -H "Content-Type: application/json" -d '{
  "storeId": "urban-nest", "code": "rugs20", "title": "20% off all rugs", "kind": "percent", "value": 20, "expiresAt": "2027-01-04" }'
# 201 { "coupon": { "id": "cpn_...", "code": "RUGS20", "active": true, "copies": 0, "state": "live", ... } }
# 409 DUPLICATE_CODE · 400 VALIDATION_ERROR ("A percentage discount can be at most 90%.") · 409 NOT_APPROVED
```

#### `POST /api/portal/support` and replies

```bash
curl -X POST http://localhost:4000/api/portal/support -b cookies.txt -H "Content-Type: application/json" -d '{
  "topic": "Coupons", "storeId": "urban-nest", "subject": "Coupon not showing",
  "message": "My NEST15 coupon does not appear on the store page." }'
# 201 { "ticket": { "id": "t-1053", "ref": "SUP-1053", "status": "open", "adminUnread": true, "messages": [ ... ] } }

curl -X POST http://localhost:4000/api/portal/support/t-1053/messages -b cookies.txt \
  -H "Content-Type: application/json" -d '{ "text": "One more question please." }'
# 201 { "ticket": { "status": "open", ... }, "reopened": false }
# 409 ALREADY_CLOSED (closing twice) · 404 TICKET_NOT_FOUND (another owner's request)
```

Evidence files live in the `evidence.files` / `evidence.chunks` GridFS collections (not on the server disk, which Vercel
clears). Each file records the uploading owner, and the type is checked from the file's first bytes, not from its name.

---

## Testing

### API tests

`server/tests/` checks the API with [Supertest](https://github.com/ladjs/supertest) and Node's built-in test
runner. Each test starts from freshly seeded data in a separate database (`dealfinder_test`), so your
development data is never changed.

```bash
npm run db:up       # local MongoDB must be running
npm run test:api
```

The public catalog tests (34) cover search, filters, sorting (unrated last), paging, suggestions, store
details, hidden reviews and expired coupons, featured limits, referral and coupon counters, owner
notifications, rating recalculation, one review per shopper, validation errors, unknown routes, broken
JSON, large bodies, security headers and CORS.

The account tests (Member 2, 43) cover sign-up and owner sign-up, login errors, the session cookie and its
expiry, suspension, logout, activation and reset links (used, expired, wrong kind), profile changes, password
change logging out other browsers, account deletion, favorites (no duplicates, closed stores, unavailable
stores), and reviews (one per store, validation, author-only edits, rating recalculation, reports).

The store owner tests (Member 3, 37) sign in through the real login route and cover access control (guest 401,
shopper / admin 403, another owner's records 404), the dashboard and tab counters, profile editing (only sent
fields change, locked name and website of verified stores, duplicate names, hidden categories), Active / Hidden /
Closed and its effect on public pages, evidence uploads (type checked from the file's bytes, 4 MB limit, download
only by the owner or an administrator, someone else's file refused), store submission (duplicate websites with the
*claimable* hint, email on the store's domain, DNS TXT check), claims (one open claim per listing, owned and
non-public listings), applications (requested changes, resubmission with the same or a new APP number, withdrawal
removing the unapproved store), coupons (rules, duplicate codes, pause, delete removing featured slots), review
replies and reports, analytics and support tickets (read marking, reopening, closing twice).

You can also try every endpoint by hand with the `curl` examples above or with Postman.

---

## Deployment (Milestone 6)

DealFinder runs on **[Vercel](https://vercel.com)** (React app + Express API, one domain, automatic HTTPS) with the
database on **[MongoDB Atlas](https://www.mongodb.com/atlas)**. Both are free for this project.

```
Browser ── HTTPS ──> Vercel (Singapore, sin1)
                      ├── /assets/*, /index.html ... static React build (dist/), cached by Vercel's CDN
                      └── /api/*  ───────────────── api/index.js -> Express app (server/app.js)
                                                     └── TLS ──> MongoDB Atlas (AWS Singapore, ap-southeast-1)
```

### 1. MongoDB Atlas

1. Create a free account and a free **M0** cluster on AWS. Ours is in **Singapore (ap-southeast-1)**; the Vercel function runs in the
   same region (`regions` in `vercel.json`), so each database query is a short trip. If you use another region, change `regions` to match.
2. *Database Access* → add a database user with a generated strong password and the role *Read and write to any database*.
3. *Network Access* → add `0.0.0.0/0`. Vercel functions do not have fixed IP addresses; the connection is still
   protected by TLS and the database password.
4. *Connect → Drivers* → copy the connection string, put your password in it and add the database name
   **`/dealfinder`** before the `?`, e.g. `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/dealfinder?retryWrites=true&w=majority`.
5. Load the demo data once, from your computer (the string is read from the file, never typed into chats):

   ```bash
   # put MONGODB_URI=<the Atlas string> in a file named .env.production.local (git-ignored)
   npx tsx --env-file=.env.production.local server/seed/index.js --yes
   ```

### 2. Vercel

1. Sign in to Vercel with GitHub and choose **Add New → Project → Import** `dealfinder-swe363-team24`.
2. Vercel reads `vercel.json`: framework Vite, build `npm run build`, output `dist`, API function `api/index.js`
   in region `sin1`. Keep these settings.
3. *Environment Variables* (Production and Preview): `MONGODB_URI` = the Atlas string. Nothing else is required
   (Vercel sets `NODE_ENV=production`; `CLIENT_ORIGIN` is not needed because the app and API share one domain).
4. **Deploy.** Every push to `main` deploys the live site; every pull request gets its own preview URL.
5. After adding or changing an environment variable, **redeploy** (*Deployments → latest → ⋯ → Redeploy*):
   variables only apply to new deployments.

The live site is **<https://dealfinder-swe363-team24.vercel.app>**. Checked after deployment: database connected,
HTTP redirects to HTTPS, all security headers present, other websites get no CORS access, hashed assets cached for
a year and compressed (Brotli), public pages and API errors behave as locally, no console errors, no sideways
scrolling at 375 px. Typical API response time from Saudi Arabia: about 0.15 s for a store list (about 2 s for
the first request after the function has been idle).

### Production configuration

| Area | How it is handled |
|---|---|
| Secrets | `MONGODB_URI` only in Vercel's encrypted environment variables and the local git-ignored `.env`; never in the code, the repository or AI conversations. |
| HTTPS | Vercel serves HTTPS only and redirects HTTP; `Strict-Transport-Security` makes browsers always use HTTPS. Atlas connections use TLS. |
| CORS | The React app and the API share one domain, so browsers need no CORS permission. The API allows other origins only if listed in `CLIENT_ORIGIN`. |
| Security headers | `vercel.json` sends a strict Content-Security-Policy (scripts only from DealFinder itself), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`; the API adds Helmet's headers. |
| Abuse protection | Rate limits on `/api` (300 requests/min per IP, 30/min for counters), 200 KB body limit, input validation on every route, MongoDB operator keys removed from bodies. |
| Performance | Minified build; each portal (account, owner, admin) is a separate file loaded only when opened, so Home downloads about 130 KB (gzipped) of JavaScript; React and the icons are cached separately; files in `/assets` are cached for a year (their names change on every build); one API request per public page; MongoDB indexes for every public query; one reused database connection per function instance. |
| Updates | If a deploy happens while a page is open, a missing page file triggers one automatic reload. |
| Logins | Session cookie `df_session` is `HttpOnly`, `SameSite=Lax` and `Secure` (because Vercel sets `NODE_ENV=production`); sessions end after `SESSION_HOURS` (default 7 days), on logout, password change or reset, and when an account is suspended or deleted. Passwords are hashed with scrypt; sessions and email links are stored only as SHA-256 hashes. MongoDB deletes expired sessions and links (TTL indexes, created automatically). `EMAIL_LINKS_IN_RESPONSE` must stay unset on Vercel. |

### Accounts and shopper features on the live site (Member 2)

**Demo accounts for testing** (also on the Log in page under *Prototype: demo accounts*):

| Role | Email | Password | Try |
|---|---|---|---|
| Shopper | `noura@example.com` | `Shopper#2026` | Favorites, write / edit / delete a review, report a review, profile |
| Store owner | `faisal@example.com` | `Owner#2026` | Owner portal; cannot use favorites or write reviews |
| Administrator | `admin@dealfinder.app` | `Admin#2026` | Administrator portal |
| Not activated | `pending@example.com` | `Shopper#2026` | Login shows "not active yet" with a new activation link |
| Suspended | `blocked@example.com` | `Shopper#2026` | Login is refused |

New accounts can also be created on **Sign up**: there is no email service, so the activation link appears on the
page in a *Prototype* box. Password reset does not show its link on the live site (see *Known issues*).

**Automatic live check.** `scripts/check-live-accounts.mjs` logs in with the demo accounts and checks the session
cookie (HttpOnly, Secure, SameSite, 7-day expiry), `/api/me`, saving and removing a favorite, writing, editing and
deleting a review (and the rating count), role restrictions (guest 401, owner 403), that reset links are not
returned, and that logout ends the session on the server. It removes the favorite and the review it adds.

```bash
node scripts/check-live-accounts.mjs https://dealfinder-swe363-team24.vercel.app
# PASS  shopper can log in
# PASS  session cookie is Secure (HTTPS only)
# ...
# All checks passed.
```

**Requirements test checklist (Member 2).** Run on the live site after each deployment; items marked ★ on both
desktop and a phone (375 px). Together with `npm run test:api` (43 account tests) and the live check above.

| Requirement | What is tested |
|---|---|
| FR01 Sign up and activation | ★ Shopper sign-up shows *Check your email* with the link; errors under each field (empty, bad email, weak or mismatched password, terms); email already used; logging in before activating gives a new link; the link activates once, then shows *This link is not valid*. |
| FR09 Store owner sign-up | ★ Business name and phone are required; a phone with too few digits is refused; the owner lands on `/portal` after login. |
| FR01 Log in, log out, sessions | ★ Each demo role lands on its home page; wrong password and unknown email give the same message; the suspended account is refused; a reload keeps the login; logout ends it; a password change logs out another browser; a guest opening `/favorites` is sent to Log in and back; the `df_session` cookie is HttpOnly, Secure, SameSite=Lax and expires in about 7 days. |
| FR01 Password reset | The same message for a real and an unknown email and no link on the live site; locally the link sets a new password once and the old password stops working. |
| FR01 Profile | ★ Name (and an owner's business name and phone) saves and the navbar updates; email change needs the right password and a free email; password change checks the current password and the rules; account deletion needs the password, is refused for an owner with a live store, and logs the user out. |
| FR06 Favorites | ★ The heart saves a store and it stays after a reload; guests are asked to log in and the store is saved afterwards; owners and administrators are told favorites are for shoppers; filter, sort, remove and *Undo* work; the empty state shows. |
| FR07 Reviews | ★ A review with stars and text appears and the rating count goes up; missing stars, under 10 characters, links, emails or phone numbers are refused; the 1,000-character counter; edit and delete by the author (the count goes back); no second review of the same store; owners cannot open the review page. |
| FR22 Reports (shopper side) | ★ *Report* on another person's review; *Other* needs a note; the button shows *Reported*; guests are asked to log in; the report appears on the administrator's moderation page. |
| All Member 2 pages | ★ No sideways scrolling at 375 px; no console errors; dark and light mode. |

**Known issues and planned fixes (before the presentation):**

| Issue | Fix |
|---|---|
| No email service: activation links are shown on the page, and password-reset links cannot be delivered on the live site. | Send the links with an email API (e.g. Resend or SendGrid), with its API key only in Vercel's environment variables; `createLink()` in `server/services/link.service.js` is the one place to change. |
| Administrator pages still read the prototype data in the browser; after login the server's user is copied there so they keep working. (The owner pages already use `/api/portal/...`.) | Member 4 moves the administrator pages to their API routes; then the copy in `src/lib/store.ts` can be removed. |
| After reloading a store page, the *Report* button shows again for a review you already reported (the server still refuses a second report and the button then shows *Reported*). | Return `reportedByMe` with each review in `GET /api/stores/:id`. |

### Store owner portal on the live site (Member 3)

Sign in as the store owner (`faisal@example.com` / `Owner#2026`). Run this after each deployment, and run the
persistence checks again after a redeploy (Vercel starts new server instances, so nothing may depend on the server's
memory or disk). Items marked ★ on both desktop and a phone (375 px). Together with `npm run test:api` (37 owner tests).

| Requirement | What is tested |
|---|---|
| FR10 Add a store | ★ The three steps with errors under each field; a PDF or image certificate uploads and can be opened again from the application; a file over 4 MB or of another type is refused; a website that is already listed is refused and an unowned one offers *Claim*; the new store is *Pending review* and is not on Explore. |
| FR11 Claim a listing | ★ Claim an unowned listing (e.g. *StrideLab Running*); a second claim shows *already being reviewed*; claiming a store that has an owner, or your own, is blocked. |
| FR12 Manage store | ★ Edit the description and keywords and see them on the public store page; name and website of a verified store are locked; *It works now* clears broken-link reports. |
| FR13 Applications | ★ Filters and counts; tick requested changes (they stay ticked after a reload); resubmit; a rejected application creates a new APP number; *Withdraw* removes an unapproved store. |
| FR14 Coupons | ★ Create, edit, pause / activate and delete (with *Undo*); duplicate codes, over 90 %, over 10,000 SAR and dates beyond one year are refused; paused and expired coupons are not on the public store page. |
| FR15 Listing status | ★ *Hidden* and *Closed* remove the store from Explore and its page at once; *Active* (or *Undo*) brings it back. |
| FR16 Support (owner side) | ★ New request with an optional store; the administrator's reply marks the tab; opening it clears the mark; *Close request*; a new message reopens it. |
| Reviews and analytics | Reply, edit and delete a reply (links and phone numbers refused); report a review once; analytics for 7, 30 and 90 days and per store. |
| Persistence | After a redeploy: the submitted store, the uploaded certificate (still downloadable), coupons, replies and tickets are all still there. |
| Access | Another owner's store, application or ticket shows *not found*; a shopper opening `/portal` sees *Access denied*. |

**Known issues and planned fixes (before the presentation):**

| Issue | Fix |
|---|---|
| Business-email evidence only checks that the address is on the store's domain; no confirmation email is sent (there is no email service yet). | Send a one-time code with the same email API planned for account links, and keep the code on the server. |
| Certificates must be under 4 MB because Vercel limits a request body to 4.5 MB. | Upload larger files straight to storage with a signed upload URL if needed. |
| A certificate that is uploaded but never used in an application stays in GridFS. | A small clean-up job that deletes unused files older than a day. |

---

## Project structure

```
.
├── index.html               # HTML entry (fonts, theme bootstrap)
├── public/                  # Static files served as-is (favicon)
├── vercel.json              # Vercel: build, API function, rewrites, security and cache headers
├── api/
│   └── index.js             # Vercel serverless entry: exports the Express app
├── server/                  # Back end (Node.js + Express + MongoDB)
│   ├── index.js             # Local start: connect to MongoDB, listen on PORT
│   ├── app.js               # Express app: security, JSON, routes, 404, error handler
│   ├── config/              # env.js (environment variables), db.js (MongoDB connection)
│   ├── models/              # Mongoose schemas, one per collection (index.js lists owners)
│   ├── routes/              # URL -> middleware -> controller, one file per member (owner.routes.js: Member 3)
│   ├── controllers/         # Read the validated request, call a service, send the response
│   ├── services/            # Business rules and database queries (owner*.service.js, evidence.service.js: Member 3)
│   ├── validators/          # Zod schemas for params, query strings and bodies
│   ├── middleware/          # validate, errorHandler, security (CORS, headers, rate limits), auth
│   ├── utils/               # ApiError, ids, dates, password hashing, toClient (JSON shape)
│   ├── seed/                # npm run seed: loads the demo data from src/lib/seed.ts
│   └── tests/               # API tests (Supertest)
├── compose.yaml             # Local MongoDB in Docker (npm run db:up)
├── src/
│   ├── main.tsx             # React entry: router + toast provider
│   ├── App.tsx              # All routes and the role guard (RequireRole)
│   ├── index.css            # Tailwind import + design tokens (dark and light theme)
│   ├── lib/                 # Data and logic (no UI)
│   │   ├── api.ts           # API client: api.get/post..., useApi() hook, ApiError
│   │   ├── publicApi.ts     # Member 1: typed requests and hooks for the public pages
│   │   ├── ownerApi.ts      # Member 3: typed requests and hooks for the store owner portal
│   │   ├── types.ts         # Data model shared by every page (and by the API responses)
│   │   ├── seed.ts          # Fictional demo data and demo accounts
│   │   ├── store.ts         # Prototype in-browser data (pages not yet moved to the API)
│   │   ├── selectors.ts     # Queries: public stores, ratings, coupons, featured, search, sort
│   │   ├── format.ts        # Formatting and validation helpers
│   │   ├── hooks.ts         # Reusable React hooks
│   │   └── theme.ts         # Dark / light theme
│   ├── ui/                  # Shared components
│   │   ├── kit.tsx          # Generic UI kit: Button, Field, Input, Select, Modal, Toast, Stars ...
│   │   ├── shared.tsx       # DealFinder components: StoreCard, CouponCard, ReviewItem, FavoriteButton ...
│   │   └── layout.tsx       # Navbar, footer, error boundary, Prototype tools
│   └── pages/               # One file (or more) per team member
│       ├── public.tsx       # Member 1: Home, Explore, Store details, 404
│       ├── auth.tsx         # Member 2: Log in, Sign up, password reset, activation
│       ├── shopper.tsx      # Member 2: Favorites, Profile, Write a review
│       ├── owner.tsx        # Member 3: Owner dashboard, manage store, shared portal parts
│       ├── ownerParts.tsx   # Member 3: Store submission, claim, applications
│       ├── ownerTools.tsx   # Member 3: Coupons, replies, analytics, support
│       ├── admin.tsx        # Member 4: Admin overview, submissions, catalog, add / edit store
│       ├── admin2.tsx       # Member 4: Categories, moderation, featured, analytics, admin support
│       └── system.tsx       # Member 4: Access denied, requirements guide
├── tests/                   # Member 4: browser tests (Playwright, Python)
├── docs/
│   └── DESIGN.md            # Design system: colours, type, components (matches Figma)
├── CONTRIBUTING.md          # How the team adds pages, uses the kit and the data store
├── AI_USAGE.md              # AI usage declaration (required)
└── .env.example             # Environment variables (copy to .env)
```

---

## Routes

| Path | Page | Access | Owner |
|---|---|---|---|
| `/` | Home | Everyone | Member 1 |
| `/explore` | Explore stores (query: `q`, `category`, `price`, `verified`, `sort`, `view`) | Everyone | Member 1 |
| `/stores/:storeId` | Store details | Everyone | Member 1 |
| `/login`, `/signup`, `/signup/owner`, `/forgot-password`, `/activate` | Authentication | Everyone | Member 2 |
| `/favorites`, `/stores/:storeId/review` | Favorites, Write a review | Shopper | Member 2 |
| `/profile` | Profile settings | Signed in | Member 2 |
| `/portal` | Owner dashboard and listings | Store owner | Member 3 |
| `/portal/stores/new` | Add a store (FR10) | Store owner | Member 3 |
| `/portal/stores/:storeId` | Manage store: profile and listing status (FR12, FR15) | Store owner | Member 3 |
| `/portal/claim/:storeId` | Claim a listing (FR11) | Store owner | Member 3 |
| `/portal/applications`, `/portal/applications/:appId` | My applications, follow-up and resubmission (FR13); `?status=` filter | Store owner | Member 3 |
| `/portal/coupons` | Coupons (FR14); `?store=` filter | Store owner | Member 3 |
| `/portal/reviews` | Reviews and replies; `?store=`, `?filter=unanswered` | Store owner | Member 3 |
| `/portal/analytics` | Owner analytics; `?store=` filter | Store owner | Member 3 |
| `/portal/support`, `/portal/support/new`, `/portal/support/:ticketId` | Platform support (FR16) | Store owner | Member 3 |
| `/admin` | Admin overview | Administrator | Member 4 |
| `/admin/queue`, `/admin/queue/:appId` | Submissions and one submission (FR17) | Administrator | Member 4 |
| `/admin/catalog`, `/admin/catalog/new`, `/admin/catalog/:storeId` | Catalog, add store, edit store (FR18–FR20) | Administrator | Member 4 |
| `/admin/categories` | Categories (FR21) | Administrator | Member 4 |
| `/admin/moderation` | Review moderation (FR22); `?review=<id>` highlights one review | Administrator | Member 4 |
| `/admin/featured` | Featured content (FR23) | Administrator | Member 4 |
| `/admin/analytics` | Analytics and CSV export (FR24) | Administrator | Member 4 |
| `/admin/support`, `/admin/support/:ticketId` | Support requests, admin side (FR16) | Administrator | Member 4 |
| `/guide` | Requirements guide | Everyone | Member 4 |
| `*` | 404 Not found | Everyone | Member 1 |

Guests who open a protected page are sent to Log in and brought back afterwards; signed-in users with the wrong role see *Access denied*.

---

## Team members and roles

| Member | Name | Role | Main files |
|---|---|---|---|
| Member 1 | Abdullah Ewidah | Public UI and Design Lead: Figma reference, shared layout and UI kit, Home, Explore, Store details, 404. Milestone 5: server foundation (Express, MongoDB, schemas, seed, API client, error handling) and public catalog API | `src/pages/public.tsx`, `src/ui/*`, `src/lib/api.ts`, `src/lib/publicApi.ts`, `server/` foundation, `server/*/catalog*`, `server/services/activity.service.js` |
| Member 2 | Naser Almasoud | Authentication and Shopper Features | `src/pages/auth.tsx`, `src/pages/shopper.tsx` |
| Member 3 | Turki Andous | Store Owner Portal: owner dashboard, listing status, store profile, store submission and ownership verification, listing claims, applications and resubmission, coupons, review replies, owner analytics, platform support | `src/pages/owner.tsx`, `ownerParts.tsx`, `ownerTools.tsx`, owner routes in `src/App.tsx` |
| Member 4 | Mahdi Al Hashem | Administrator Portal and Quality: admin overview, submissions, catalog, categories, moderation, featured content, analytics, admin support, requirements guide, browser tests, documentation | `src/pages/admin.tsx`, `admin2.tsx`, `system.tsx`, admin routes in `src/App.tsx`, `tests/`, `README.md`, `AI_USAGE.md` |

Team 24: Mahdi Al Hashem, Naser Almasoud, Abdullah Ewidah, Turki Andous.

---

## Git workflow

- `main` always builds and runs. Nobody pushes unfinished work to `main`.
- Each member works on their own branch, for example `feature/member2-auth-shopper`, commits from **their own GitHub account**, and opens a pull request.
- Merge only after `npm run build` passes and the pages were checked on desktop and mobile.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full team guide.

---

## Design reference (Figma)

The Figma reference file is maintained by Member 1:
**[DealFinder – Milestone 4 Figma Reference](https://www.figma.com/design/ePDnxHj04TxolovVtfESJi)** (view only).

The page *Member 1 – Public UI* has 16 frames made of editable layers, captured from this prototype:

| Row | Frames |
|---|---|
| Desktop 1440 px, dark theme (default) | 01 Home · 02 Explore · 03 Explore filtered, list view · 04 Explore no results · 05 Store details · 06 404 |
| Desktop 1440 px, light theme | 07 Home · 08 Store details |
| Dialogs | 09 Log in to save · 10 You are leaving DealFinder · 11 Website not responding |
| Mobile 375 px | 12 Home · 13 Explore · 14 Store details · 15 Navigation menu · 16 Explore with filters open |

Members 2–4 can add a page for their own screens once Member 1 invites them to the file as editors.
The colours, typography and components it uses are documented in [docs/DESIGN.md](docs/DESIGN.md).

---

## AI usage

AI tools used in this milestone are declared in [AI_USAGE.md](AI_USAGE.md), as required by the course AI Usage Guidelines.
