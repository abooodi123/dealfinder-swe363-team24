"""Member 4 browser checks against a running, seeded LOCAL Express/MongoDB app.

npm run build && npm start
DEALFINDER_URL=http://localhost:4000 python tests/test_admin.py

Use a disposable local database: the checks exercise real administrator changes.
For the deployed website, use the read-only `npm run check:live:admin` instead.
"""
import json
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('DEALFINDER_URL', 'http://localhost:4000').rstrip('/')
if urlparse(URL).hostname not in ('localhost', '127.0.0.1', '::1'):
    raise RuntimeError('These mutation tests run only against a local disposable database.')
ARTIFACTS = Path(os.environ.get('DEALFINDER_TEST_ARTIFACTS', 'tests/artifacts'))
ARTIFACTS.mkdir(parents=True, exist_ok=True)
checks = []

def passed(name):
    checks.append(name)
    print('PASS:', name, flush=True)

with sync_playwright() as pw:
    launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('PLAYWRIGHT_CHROMIUM_PATH'):
        launch['executable_path'] = os.environ['PLAYWRIGHT_CHROMIUM_PATH']
    browser = pw.chromium.launch(**launch)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, color_scheme='light')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        page.goto(URL + '/admin')
        expect(page).to_have_url(__import__('re').compile('/login'))
        passed('Guests are redirected to login')
        page.get_by_label('Email', exact=True).fill('admin@dealfinder.app')
        page.get_by_label('Password', exact=True).fill('Admin#2026')
        page.get_by_role('button', name='Log in', exact=True).click()
        expect(page.get_by_role('heading', name='Administrator overview', exact=True)).to_be_visible()
        expect(page.get_by_text('Recent activity', exact=True)).to_be_visible()
        passed('Real administrator login and MongoDB dashboard')
        page.screenshot(path=str(ARTIFACTS / 'admin-desktop.png'), full_page=True)

        page.goto(URL + '/admin/queue')
        page.get_by_label('Search submissions').fill('APP-1047')
        page.get_by_role('link', name=__import__('re').compile('Henna House')).click()
        expect(page.get_by_role('heading', name='Review APP-1047')).to_be_visible()
        page.get_by_role('button', name='Approve', exact=True).click()
        page.get_by_role('button', name='Confirm approval', exact=True).click()
        expect(page.get_by_text('A decision has already been recorded.', exact=False)).to_be_visible()
        page.reload()
        expect(page.get_by_text('A decision has already been recorded.', exact=False)).to_be_visible()
        public = context.request.get(URL + '/api/stores/henna-house')
        assert public.ok, public.text()
        passed('Approve persists after reload and publishes to the public API')

        page.goto(URL + '/admin/catalog/new')
        page.get_by_label('Store name', exact=True).fill('Browser QA Store')
        page.get_by_label('Official website', exact=True).fill('https://browser-qa.example')
        page.get_by_label('Description', exact=True).fill('A temporary store created by the isolated browser test.')
        page.get_by_label('Category', exact=True).select_option('home')
        page.get_by_role('button', name='Create store', exact=True).click()
        expect(page).to_have_url(URL + '/admin/catalog')
        page.get_by_label('Search stores').fill('Browser QA Store')
        expect(page.get_by_role('heading', name='Browser QA Store')).to_be_visible()
        page.get_by_role('link', name='Edit', exact=True).click()
        page.get_by_label('Description', exact=True).fill('Updated description saved through the administrator API.')
        page.get_by_role('button', name='Save changes', exact=True).click()
        expect(page).to_have_url(URL + '/admin/catalog')
        page.get_by_label('Search stores').fill('Browser QA Store')
        expect(page.get_by_role('heading', name='Browser QA Store')).to_be_visible()
        passed('Create and edit a store through the real API')
        page.get_by_role('button', name='Disable', exact=True).click()
        page.get_by_label('Reason for disabling').fill('Quality check in a disposable local database.')
        page.get_by_role('dialog').get_by_role('button', name='Disable store').click()
        expect(page.locator('span').filter(has_text=__import__('re').compile('^disabled$'))).to_be_visible()
        page.get_by_role('button', name='Restore', exact=True).click()
        expect(page.locator('span').filter(has_text=__import__('re').compile('^active$'))).to_be_visible()
        page.get_by_role('button', name='Delete', exact=True).click()
        expect(page.get_by_role('button', name='Delete forever')).to_be_disabled()
        page.get_by_label('Type the exact store name').fill('Browser QA Store')
        page.get_by_role('button', name='Delete forever').click()
        expect(page.get_by_role('heading', name='No stores found')).to_be_visible()
        passed('Disable/restore/delete store, with exact-name confirmation')

        page.goto(URL + '/admin/categories')
        page.get_by_role('button', name='Add category', exact=True).click()
        page.get_by_label('Category name').fill('Browser QA Category')
        page.get_by_role('button', name='Save category', exact=True).click()
        expect(page.get_by_role('heading', name='Browser QA Category')).to_be_visible()
        page.get_by_role('button', name='Add category', exact=True).click()
        page.get_by_label('Category name').fill('browser qa category')
        page.get_by_role('button', name='Save category', exact=True).click()
        expect(page.get_by_text('A category with this name already exists.', exact=True)).to_be_visible()
        page.get_by_role('button', name='Cancel', exact=True).click()
        passed('Category creation and duplicate-name error')

        page.goto(URL + '/admin/moderation')
        page.get_by_label('Review status').select_option('all')
        page.get_by_label('Search reviews').fill('Promo Bot')
        expect(page.get_by_role('heading', name=__import__('re').compile('Promo Bot'))).to_be_visible()
        page.get_by_role('button', name='Hide', exact=True).click()
        page.get_by_label('Moderation reason').fill('Spam or advertising content.')
        page.get_by_role('dialog').get_by_role('button', name='Hide review', exact=True).click()
        expect(page.get_by_text('hidden', exact=True)).to_be_visible()
        page.get_by_role('button', name='Restore', exact=True).click()
        expect(page.get_by_text('visible', exact=True)).to_be_visible()
        passed('Moderation hide/restore persists and refreshes the page')

        page.goto(URL + '/admin/featured')
        page.get_by_label('Placement', exact=True).select_option('explore')
        page.get_by_label('Store', exact=True).select_option('urban-nest')
        page.get_by_role('button', name='Schedule feature', exact=True).click()
        expect(page.get_by_text('Feature scheduled', exact=True)).to_be_visible()
        passed('Featured-content scheduling saves on the server')

        page.goto(URL + '/admin/analytics')
        page.get_by_label('Category filter').select_option('home')
        page.get_by_role('button', name='Apply filters', exact=True).click()
        expect(page.get_by_role('heading', name='Visits over time')).to_be_visible()
        expect(page.get_by_role('link', name='Export CSV')).to_have_attribute('href', __import__('re').compile('categoryId=home'))
        csv = context.request.get(URL + page.get_by_role('link', name='Export CSV').get_attribute('href'))
        assert csv.ok and csv.text().startswith('Store,Category,Visits,Coupon copies')
        passed('Filtered analytics and matching CSV export')

        page.goto(URL + '/admin/support/t-2201')
        page.get_by_label('Reply to owner').fill('Your evidence will be reviewed. This is an isolated local QA reply.')
        page.get_by_role('button', name='Send reply', exact=True).click()
        expect(page.get_by_text('Your evidence will be reviewed. This is an isolated local QA reply.', exact=True)).to_be_visible()
        page.reload()
        expect(page.get_by_text('Your evidence will be reviewed. This is an isolated local QA reply.', exact=True)).to_be_visible()
        page.get_by_role('button', name='Close request', exact=True).click()
        expect(page.get_by_role('button', name='Reopen request', exact=True)).to_be_visible()
        page.get_by_role('button', name='Reopen request', exact=True).click()
        expect(page.get_by_role('button', name='Close request', exact=True)).to_be_visible()
        passed('Support reply survives reload; close/reopen works')

        paths = ['/admin', '/admin/queue', '/admin/queue/a-1047', '/admin/catalog', '/admin/catalog/new', '/admin/categories', '/admin/moderation', '/admin/featured', '/admin/analytics', '/admin/support', '/admin/support/t-2201']
        page.set_viewport_size({'width': 375, 'height': 812})
        for path in paths:
            page.goto(URL + path)
            expect(page.get_by_role('navigation', name='Administration', exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), path + ' overflows phone viewport'
        passed('All 11 admin routes fit a 375 px phone')
        page.goto(URL + '/admin')
        expect(page.get_by_text('Recent activity', exact=True)).to_be_visible()
        page.screenshot(path=str(ARTIFACTS / 'admin-mobile.png'), full_page=True)
        page.get_by_role('button', name=__import__('re').compile('Switch to (dark|light) mode')).click()
        passed('Theme toggle remains available on mobile')
        assert not errors, '\n'.join(errors)
        passed('No uncaught JavaScript errors')
    except Exception:
        page.screenshot(path=str(ARTIFACTS / 'failure.png'), full_page=True)
        (ARTIFACTS / 'failure-page.txt').write_text(page.locator('main').inner_text())
        raise
    context.close()
    browser.close()

(ARTIFACTS / 'browser-results.json').write_text(json.dumps({'checks': checks, 'passed': len(checks), 'failed': 0}, indent=2))
print(f'{len(checks)}/{len(checks)} browser checks passed')
