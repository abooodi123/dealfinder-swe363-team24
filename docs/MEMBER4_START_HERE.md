# Mahdi - Member 4 handoff

**Post-commit update (5 December 2026):** The supplied `(5).zip` contains the required runtime files. Live routing, MongoDB health and administrator login are available. Live testing exposed a Vercel-forwarded `path` query parameter rejected by two strict no-input query schemas. Commit the corrected `server/validators/admin.validators.js`, its regression test, restored AI log entries and the accompanying documentation, then rerun the live smoke check. The original apply/branch instructions below are retained as a handoff reference; they do not need to be repeated for an already-updated checkout.

The Member 4 API and administrator screens are implemented on top of the uploaded Members 1-3 project. The administrators use MongoDB, not browser-only business data. Your production URL now includes the administrator routes; the new validation correction still needs to be committed and deployed.

## Apply to the team's repository

The outer handoff ZIP includes `member4-changes.patch`. It contains only files changed from the exact ZIP you supplied. Keep a copy outside the repository, pull the team's current work, and use Git Bash or another terminal:

```bash
git switch main
git pull
git switch -c feature/member4-backend-admin
git apply --check /path/to/member4-changes.patch
git apply /path/to/member4-changes.patch
npm ci
npm run build
```

If the check reports a conflict, do not force it or replace newer teammate work. Resolve that file against the current branch. The complete updated project is also included for comparison.

For local tests, use a LOCAL disposable MongoDB database (Docker: `npm run db:up`). Run:

```bash
npm run test:api
npm run test:admin
```

`server/tests/setup.js` refuses non-local test databases and reseeds its test database. For UI testing, run a separate LOCAL seeded development/test instance, `npm run build`, `npm start`, then follow `tests/README.md`.

Commit from YOUR GitHub account. The course requires each member's own contributions; no commit was made on your behalf in this handoff.

```bash
git add .gitignore server src/lib/adminApi.ts src/pages/admin.tsx src/pages/admin2.tsx src/ui/admin.tsx src/ui/layout.tsx tests scripts/check-live-admin.mjs docs README.md AI_USAGE.md package.json
git commit -m "feat(admin): connect administrator workflows to MongoDB" -m "Assisted-by: ChatGPT (OpenAI Codex)"
git push -u origin feature/member4-backend-admin
```

Open a pull request, merge after review, and let the existing Vercel Git integration deploy the production branch. No additional environment variable is required for Member 4. The existing database is reused; do not reseed the live database to install this update.

## Verify after Vercel deploys

```bash
npm run check:live:admin
```

The default target is https://dealfinder-swe363-team24.vercel.app. The script logs in/out using the project's fictional demo administrator, checks permissions and read endpoints, and does not create/edit/delete content. If your demo credentials differ, set `DEALFINDER_ADMIN_EMAIL` and `DEALFINDER_ADMIN_PASSWORD` locally; do not paste private credentials into chat.

Then log in normally and check the administrator pages on desktop and phone. Confirm owner submissions appear in the admin queue, approval is visible to owners/public visitors, moderation changes public ratings, and support replies appear for the owner. Run mutation workflows in local/staging data, or coordinate production test records with the team.

## Files and responsibilities

- New server code: `server/routes/admin.routes.js`, `controllers/admin.controller.js`, `validators/admin.validators.js`, `services/admin*.service.js`.
- Router integration: `server/routes/index.js`.
- Shared category ordering: `server/models/Category.js` and one public query in `server/services/catalog.service.js`.
- Front end: `src/lib/adminApi.ts`, `src/ui/admin.tsx`, `src/pages/admin.tsx`, `src/pages/admin2.tsx`.
- Small shared presentation corrections: `src/ui/layout.tsx` now accurately describes server persistence; the development-only prototype toolbar is hidden in production.
- Tests: new `server/tests/admin.test.js`; existing review-report test selects an unreported fixture rather than depending on undefined MongoDB `findOne` order. The production reviews implementation is unchanged.
- Browser test: `tests/test_admin.py` now exercises the real API and refuses public mutation-test targets.
- Live read-only smoke script: `scripts/check-live-admin.mjs`; npm aliases in `package.json`.
- Documentation: this file, `MEMBER4_API.md`, test report, README and your two entries in `AI_USAGE.md`.

## Submission items that require people

The official AI Usage Guidelines and declaration template were located in your saved course files. Declaration drafts are included outside the repository, with signature/confirmation fields left for the team. All four members must complete their own block, review the log, fill IDs/date and sign.

1. Read and understand your code, then review your AI entries. Do not sign a statement you have not checked.
2. Export THIS COMPLETE CHAT (first prompt through last response, unedited, including unsuccessful attempts) as PDF/Markdown/TXT/JSON. Put it in the phase evidence under `conversations/C40_Mahdi_ChatGPT_member4.*`; add a share link if available.
3. Combine every member's full conversations and original/final AI artifacts into the phase-specific evidence ZIPs. The included artifact starter is NOT a complete team evidence submission and does not replace conversation exports.
4. Sign the official-format declaration drafts. Names are prefilled; other members' personal declarations, IDs and signatures remain theirs to complete. Submit separately for Phases 5 and 6 using the required team/section filenames.
5. Phase 5: Blackboard repository link. Phase 6: live URL, the team's short usage video, and any documented known issues. Turki owns video recording in the agreed work plan; Mahdi coordinates final verification/submission.

Do not commit conversation exports, declaration PDFs or evidence ZIPs. They go to Blackboard; only `AI_USAGE.md` belongs in GitHub. The handoff contains no production credentials and does not claim your signatures, review or deployment are already complete.
