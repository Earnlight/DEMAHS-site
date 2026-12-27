#!/usr/bin/env python3
"""Verify the welcome guide opens once, on the third visit to the Library."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('DEMAHS_TEST_URL', 'http://127.0.0.1:8766').rstrip('/')
CAPTURES = os.environ.get('DEMAHS_GUIDE_CAPTURES')
SEEN_KEY = 'demahs.welcome.seen'
VISITS_KEY = 'demahs.library.visits'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'))
    for width, height, entry in [(1440, 900, 'index.html'), (390, 844, 'advice.html'), (320, 568, 'your-light.html')]:
        mobile = width < 700
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      is_mobile=mobile, has_touch=mobile, reduced_motion='reduce',
                                      service_workers='block')
        context.route('https://**/*', lambda route: route.abort())
        page = context.new_page()
        guide = page.get_by_role('dialog', name='A guide to DEMAHS')
        guide_element = page.locator('#realm-welcome-guide')

        page.goto(f'{BASE}/{entry}', wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        assert page.evaluate('(key) => localStorage.getItem(key)', VISITS_KEY) is None

        page.goto(f'{BASE}/library.html', wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        assert page.evaluate('(key) => localStorage.getItem(key)', VISITS_KEY) == '1'
        page.reload(wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        page.get_by_role('navigation', name='Browse chapter collections').get_by_role('link', name='Knowledge').click()
        expect(page).to_have_url(f'{BASE}/library.html#knowledge')
        assert page.evaluate('(key) => localStorage.getItem(key)', VISITS_KEY) == '1'

        page.goto(f'{BASE}/index.html', wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        page.goto(f'{BASE}/library.html#expression', wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        assert page.evaluate('(key) => localStorage.getItem(key)', VISITS_KEY) == '2'

        page.goto(f'{BASE}/advice.html', wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        page.goto(f'{BASE}/library.html#character', wait_until='domcontentloaded')
        heading = guide.locator('#realm-guide-heading')
        expect(guide).to_be_visible()
        expect(guide.locator('#realm-guide-title')).to_be_focused()
        expect(heading).to_have_text('Find your next chapter')
        expect(guide.get_by_text('Open full chapter', exact=True)).to_be_visible()
        assert page.evaluate('(key) => localStorage.getItem(key)', VISITS_KEY) == '3'
        assert page.evaluate('(key) => localStorage.getItem(key)', SEEN_KEY) == '1'
        assert guide.evaluate('dialog => dialog.scrollWidth <= dialog.clientWidth + 1')
        if CAPTURES:
            page.evaluate('document.fonts.ready')
            page.screenshot(path=str(Path(CAPTURES) / f'guide-{width}.png'))

        guide.get_by_role('button', name='Continue').click()
        expect(heading).to_have_text('Read the way you like')
        expect(heading).to_be_focused()
        expect(guide.get_by_role('button', name='E-reader')).to_have_attribute('aria-current', 'step')
        expect(guide.get_by_text('Mark a passage or add a note', exact=True)).to_be_visible()
        guide.get_by_role('button', name='Your Light').click()
        expect(heading).to_have_text('Keep what speaks to you')
        guide.get_by_role('button', name='Back', exact=True).click()
        expect(heading).to_have_text('Read the way you like')
        guide.get_by_role('button', name='Daily Gems').click()
        expect(guide.get_by_text('Previous Daily Gems', exact=True)).to_be_visible()
        assert guide.evaluate('dialog => dialog.scrollWidth <= dialog.clientWidth + 1')
        guide.get_by_role('button', name='Start exploring').click()
        expect(guide_element).to_have_count(0)

        page.reload(wait_until='domcontentloaded')
        expect(guide_element).to_have_count(0)
        state = context.storage_state()
        context.close()
        returning = browser.new_context(storage_state=state, service_workers='block')
        returning.route('https://**/*', lambda route: route.abort())
        page = returning.new_page()
        page.goto(f'{BASE}/library.html', wait_until='domcontentloaded')
        expect(page.locator('#realm-welcome-guide')).to_have_count(0)
        returning.close()
        print(f'PASS: third Library visit, four topics and repeat-visit suppression at {width}×{height}', flush=True)

    for dismiss in ['Escape', 'Skip guide', 'Close guide', 'reload']:
        state = {'cookies': [], 'origins': [{'origin': BASE, 'localStorage': [{'name': VISITS_KEY, 'value': '2'}]}]}
        context = browser.new_context(storage_state=state, service_workers='block', reduced_motion='reduce')
        context.route('https://**/*', lambda route: route.abort())
        page = context.new_page()
        page.goto(f'{BASE}/library.html', wait_until='domcontentloaded')
        guide = page.get_by_role('dialog', name='A guide to DEMAHS')
        expect(guide).to_be_visible()
        if dismiss == 'Escape':
            page.keyboard.press('Escape')
        elif dismiss == 'reload':
            page.reload(wait_until='domcontentloaded')
        else:
            guide.get_by_role('button', name=dismiss, exact=True).click()
        expect(guide).to_have_count(0)
        page.goto(f'{BASE}/index.html', wait_until='domcontentloaded')
        page.goto(f'{BASE}/library.html', wait_until='domcontentloaded')
        expect(guide).to_have_count(0)
        context.close()
    print('PASS: the guide stays dismissed after Escape, Skip, Close and a refresh while open', flush=True)
