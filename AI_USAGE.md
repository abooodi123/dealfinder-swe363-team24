# AI Usage Declaration

This file lists the AI tools used in each phase of the DealFinder project, as required by the
SWE 363 AI Usage Guidelines. Full copies of the AI conversations and intermediate artifacts are
submitted separately in `Team 24 SWE 363-02 - Phase 4 - AI Evidence.zip`.

Every member must add their own entry below, including "I did not use any AI tools" if that applies.

## Phase 4 – Front-End

### Member 1 – Abdullah Ewidah (Public UI and Design Lead)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude Code (Anthropic, Claude Opus 5.5 model) | Read the course brief, the team task plan and the Milestone 2–3 documents; set up the Vite + React + TypeScript + Tailwind project; generated the shared data layer, UI kit, layout and the public pages; tested the pages in a browser (desktop, mobile, dark and light mode) and fixed the issues found; drafted the documentation; created the Figma reference file by capturing the prototype's screens and importing them through the Figma MCP connector. All output was reviewed by the member. | `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `public/favicon.svg`, `.gitignore`, `.env.example`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/lib/*`, `src/ui/kit.tsx`, `src/ui/shared.tsx`, `src/ui/layout.tsx`, `src/pages/public.tsx`, placeholder pages in `src/pages/*` (for the other members), `README.md`, `CONTRIBUTING.md`, `docs/DESIGN.md`, `AI_USAGE.md`, Figma reference file (16 screens) |

### Member 2 – Naser Almasoud (Authentication and Shopper Features)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude (Anthropic, Claude Opus 5.5 model) | Read the milestone guideline and the team task plan; read the shared code from Member 1 (`src/lib/*`, `src/ui/*`); wrote the log in, sign up (shopper and store owner), account activation and forgot / reset password pages, and the favorites, profile settings, write / edit review pages and the Report / Edit review buttons; tested every flow in a browser (desktop and mobile, light and dark mode) and fixed the issues found; drafted the commit messages and this entry. All output was reviewed by the member, who can explain every line. | `src/pages/auth.tsx`, `src/pages/shopper.tsx`, `AI_USAGE.md` |

### Member 3 – Turki Andous (Store Owner Portal)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude (Anthropic, Claude Opus 5.5 model) | Revised my Store Owner Portal code; compared my implementation against the Milestone 4 requirements and identified what was missing; wrote the README content for my part. I reviewed, tested and can explain all of it. | `src/pages/owner.tsx`, `src/pages/ownerParts.tsx`, `src/pages/ownerTools.tsx`, `README.md` |
| Codex (OpenAI) | During post-submission integration, resolved the README merge conflict for the owner portal branch and checked the combined project. | `README.md`, `AI_USAGE.md` |

### Member 4 – Mahdi Al Hashem (Administrator Portal and Quality)

| Tool | How it was used | Files affected |
|---|---|---|
| ChatGPT (OpenAI) | Split Milestone 4 into the four member roles and planned the order of work. | Team task plan (not in the repository) |
| Claude (Anthropic, Claude Opus 5.5 model) | Read the course brief, the team task plan, Member 1's foundation and CONTRIBUTING.md; generated the administrator pages (overview, submissions, catalog, add / edit store, categories, moderation, featured content, analytics with CSV export, admin support), the requirements guide and the Access denied improvement; added the admin routes in `App.tsx`; wrote the browser tests; type-checked, built and tested the pages in a browser (desktop and 375 px mobile, dark and light mode) and fixed the issues found; drafted the README sections and this entry. I reviewed, tested and can explain all of it. | `src/pages/admin.tsx`, `src/pages/admin2.tsx`, `src/pages/system.tsx`, Member 4 routes in `src/App.tsx`, `tests/test_admin.py`, `tests/README.md`, `README.md`, `AI_USAGE.md` |

## Phase 5 – Back-End

Database connection strings and `.env` values were never shared with any AI tool (the local development
database needs no password; Atlas credentials stay in `.env` and in the hosting settings only).

### Member 1 – Abdullah Ewidah (Server foundation and public browsing)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude Code (Anthropic, Claude Opus 5.5 model) | Read the Milestone 5 and 6 briefs, the team work division and the Milestone 3 requirements; planned the server structure; generated the Express app, MongoDB connection, all Mongoose schemas, the seed script, validation and error-handling middleware, security middleware, the public catalog services and routes (FR02–FR05, FR08, featured display), the front-end API client and the connection of Home, Explore and Store details to the API; wrote the API tests; tested the endpoints with curl and the pages in a browser (desktop and mobile) and fixed the issues found; drafted the README API reference and the back-end team guide. All output was reviewed by the member. | `server/**`, `api/index.js`, `compose.yaml`, `package.json`, `vite.config.ts`, `.env.example`, `.gitignore`, `src/lib/api.ts`, `src/lib/publicApi.ts`, `src/lib/types.ts`, `src/vite-env.d.ts`, `src/ui/shared.tsx`, `src/pages/public.tsx`, one prop type in `src/pages/shopper.tsx`, `README.md`, `CONTRIBUTING.md`, `AI_USAGE.md` |

### Member 2 – Naser Almasoud (Accounts and shopper features)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude (Anthropic, Claude Opus 5.5 model) | Read the Milestone 5 and 6 briefs and the team work division; planned the account work in 9 steps; wrote the login sessions (MongoDB session store, httpOnly cookie, `loadUser`), sign-up, login, logout, activation and password-reset routes, the profile, favorites and review routes with their validation, and the Supertest tests; simplified the first version at the member's request; connected the Log in, Sign up, Activate, Reset password, Favorites, Profile and Write a review pages to the API and tested them in a browser at phone size; drafted the commit messages, this entry and the README API sections. The member reviewed each step's code before it was committed and pushed it from their own account. The AI workspace had no MongoDB, so the member ran the API tests (`npm run test:api`) on their own computer, where they passed; the AI checked the pages against simulated API answers. No database connection string or `.env` value was shared. | `server/utils/tokens.js`, `server/models/Session.js`, `server/models/AccountToken.js`, `server/models/index.js`, `server/middleware/auth.js`, `server/services/{session,auth,link,profile,favorites,reviews}.service.js`, `server/controllers/{auth,me,favorites,reviews}.controller.js`, `server/routes/{auth,me,reviews}.routes.js`, `server/routes/index.js`, `server/validators/{auth,review}.validators.js`, `server/tests/{auth,me,favorites,reviews}.test.js`, `server/config/env.js`, `server/seed/seedDatabase.js`, `.env.example`, `src/lib/store.ts`, `src/pages/auth.tsx`, `src/pages/shopper.tsx`, 2 lines each in `src/ui/layout.tsx` and `src/pages/system.tsx`, `README.md`, `AI_USAGE.md` |

### Member 3 – Turki Andous (Store owner portal)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude Code (Anthropic, Claude Opus 5.5 model) | Used only for these tasks (roughly 40% of my assigned work): checked my database setup and that it was working, suggested which tables (collections) could be missing, pointed out possible security risks and helped me connect the database; wrote API tests for normal and error cases, run against a local test database; connected the existing owner pages to the API; revised the routes and APIs; tested the owner pages, the UI and the main flows of the shop in a browser (desktop and phone width) and fixed the problems found; drafted the README API reference and the live-site test checklist, and helped update the README. I reviewed, tested and can explain all of it. | `server/tests/owner.test.js`, `src/lib/ownerApi.ts`, `src/pages/owner.tsx`, `src/pages/ownerParts.tsx`, `src/pages/ownerTools.tsx`, `README.md`, `AI_USAGE.md` |

### Member 4 – Mahdi Al Hashem (Administrator portal)

_To be completed by Member 4._

## Phase 6 – Deployment

Production secrets (the MongoDB Atlas connection string, Vercel settings) were never shared with any AI tool:
they were entered only in the git-ignored `.env.production.local` file and in Vercel's environment variables.

### Member 1 – Abdullah Ewidah (Deployment, HTTPS, CORS, performance)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude Code (Anthropic, Claude Opus 5.5 model) | Planned the Vercel + MongoDB Atlas deployment; split the JavaScript bundle by page and found that `NODE_ENV` in `.env` made the build ship React's development version; moved the theme script to a file so a strict Content-Security-Policy could be used; wrote `vercel.json` (rewrites, security and cache headers); tested the production build with the production headers in a browser; drafted the deployment guide. All output was reviewed by the member. | `vercel.json`, `vite.config.ts`, `index.html`, `public/theme-init.js`, `src/App.tsx`, `src/ui/layout.tsx`, `src/pages/public.tsx`, `.env.example`, `README.md`, `AI_USAGE.md` |

### Member 2 – Naser Almasoud (Live testing of accounts and shopper features)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude (Anthropic, Claude Opus 5.5 model) | Read the Milestone 6 brief and the team work division; wrote `scripts/check-live-accounts.mjs`, a live check of login, session cookie and expiry, `/api/me`, favorites, reviews and the rating count, role restrictions, reset links and logout (tested against a small fake API, because the AI workspace cannot reach the live site); wrote the README notes on demo accounts, the live check, the requirements test checklist (FR01, FR06, FR07, FR09 and the shopper side of FR22, desktop and phone), login security settings and known issues with fixes; drafted this entry. The member reviewed the changes before they were committed; the AI could not reach the live site, so the member carries out the live check and the requirements tests there. No production secret was shared. | `scripts/check-live-accounts.mjs`, `README.md`, `AI_USAGE.md` |

### Member 3 – Turki Andous (Owner workflows on the live site and usage video)

| Tool | How it was used | Files affected |
|---|---|---|
| Claude Code (Anthropic, Claude Opus 5.5 model) | Wrote a list of things to show in the usage video and the narration script; recorded the app footage for the video from the live site (nothing was submitted or saved); edited the video and synced it with the narration I recorded in my own voice. I reviewed the video and can explain all of it. | Usage video (submitted on Blackboard, not in the repository), `AI_USAGE.md`, `docs/ai-declarations/` |

### Member 4 – Mahdi Al Hashem

_To be completed by Member 4._
