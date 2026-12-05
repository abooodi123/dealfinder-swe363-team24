# Member 4 browser verification

`test_admin.py` tests the real Express/MongoDB administrator portal: role redirect/login, persistent approval/publication, store create/edit/disable/restore/delete, categories and duplicate validation, moderation, featured schedules, filtered analytics/CSV, support replies and status changes, all 11 routes at 375 px, theme toggle and JavaScript errors.

Use a disposable LOCAL MongoDB instance and seed data. The script refuses non-local mutation targets.

```bash
npm run db:up
# Configure .env with the LOCAL development/test database, not production.
npm run seed
npm run build
npm start
# In a second terminal:
python -m pip install playwright
python -m playwright install chromium
DEALFINDER_URL=http://localhost:4000 python tests/test_admin.py
```

PowerShell environment syntax: `$env:DEALFINDER_URL='http://localhost:4000'` followed by `python tests/test_admin.py`.

`PLAYWRIGHT_CHROMIUM_PATH` optionally selects a real Chromium executable. Otherwise Playwright uses its installed browser. `DEALFINDER_TEST_ARTIFACTS` optionally sets the screenshot/results directory.

API regression tests: `npm run test:api` (all members), `npm run test:admin` (Member 4). The API test database is automatically reseeded before each test.

Production read-only smoke check: `npm run check:live:admin`. It checks access and reads real server data without mutating stores, applications, reviews, features or tickets. See `docs/MEMBER4_TEST_REPORT.md` for actual verification results and remaining live-deployment checks.
