#!/usr/bin/env python3
"""Exercise the Library and Your Light against the local static site in Chromium."""
from datetime import datetime, timezone
from pathlib import Path
import os
import re
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('DEMAHS_TEST_URL', 'http://127.0.0.1:8000').rstrip('/')


def wait_for_reader(page):
    page.wait_for_function('window.DemahsReader?.getPagination().ready')


def open_highlights(page):
    page.locator('.dem-menu').click()
    page.locator('.dem-menu-tools [data-action=highlights]').click()


def check(page):
    page.clock.install(time=datetime(2026, 3, 7, 18, tzinfo=timezone.utc))
    page.goto(BASE + '/library.html')
    expect(page.get_by_role('heading', name='Daily Gem')).to_be_visible()
    expression = page.locator('#daily-expression blockquote p')
    expect(expression).to_be_visible()
    first = expression.text_content()
    assert first and 'placeholder' not in first
    # All following visits exercise the service worker's local copies.
    page.wait_for_function('navigator.serviceWorker.controller', timeout=90000)
    page.context.set_offline(True)
    page.reload()
    expect(expression).to_have_text(first)
    page.get_by_role('button', name='Another', exact=True).click()
    expect(expression).not_to_have_text(first)
    page.reload()
    expect(expression).to_have_text(first)

    page.clock.set_system_time(datetime(2026, 3, 8, 18, tzinfo=timezone.utc))
    page.reload()
    expect(expression).to_be_visible()
    expect(expression).not_to_have_text(first)
    second = expression.text_content()
    assert second and 'placeholder' not in second
    page.get_by_text('Previous Daily Gems', exact=True).click()
    picker = page.get_by_label('Choose a date')
    expect(picker.locator('option')).to_have_count(12)
    picker.select_option(index=1)
    expect(expression).to_have_text(first)
    picker.select_option(index=11)
    expect(page.locator('#daily-expression time')).to_have_attribute(
        'datetime', picker.evaluate('el => new Date(Number(el.value) * 86400000).toISOString().slice(0, 10)'))
    assert expression.text_content() and 'placeholder' not in expression.text_content()
    assert re.fullmatch(r'[^#]+\.html#dem-block-\d+', page.locator('.expression-source').get_attribute('href'))
    picker.select_option(index=0)
    expect(expression).to_have_text(second)
    link = page.locator('.expression-source')
    chapter, block = link.get_attribute('href').split('#')
    assert re.fullmatch(r'dem-block-\d+', block)
    expect(page.locator(f'.library-section a[href="{chapter}"]')).to_have_count(1)
    page.locator('.expression-save').click()
    expect(page.locator('.expression-saved')).to_be_visible()
    link.click()
    wait_for_reader(page)
    source = page.locator('#dem-content #' + block)
    expect(source).to_be_in_viewport()
    assert source.text_content().replace('**', '') == second

    # Select a word in the rendered text, allowing for the illuminated initial.
    page.goto(BASE + '/advice.html')
    wait_for_reader(page)
    page.locator('#dem-content p').first.evaluate("""p => {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        let node;
        while (node = walker.nextNode()) {
            const offset = node.data.indexOf('decision');
            if (offset < 0) continue;
            getSelection().setBaseAndExtent(node, offset, node, offset + 8);
            return;
        }
        throw Error('Missing test word in Advice');
    }""")
    page.locator('.dem-selection [data-action=highlight]').click()
    mark = page.locator('mark[data-kind=highlight]')
    expect(mark).to_have_text('decision')
    page.goto(BASE + '/library.html')
    button = page.locator('.front-matter a[href="lexicon.html"] + a[href="your-light.html"]')
    expect(button).to_have_text('Your Light →')
    button.click()
    current = page.locator('#passage-pages .is-current blockquote')
    expect(current).to_have_text('decision')
    page.get_by_role('button', name='Add chapter note', exact=True).click()
    page.locator('#light-note').fill('A first thought about truth.')
    page.locator('#light-editor [type=submit]').click()
    page.get_by_role('button', name='Edit chapter note', exact=True).click()
    expect(page.locator('#light-note')).to_have_value('A first thought about truth.')
    page.locator('#light-note').fill('A chapter note about truth.')
    page.locator('#light-editor [type=submit]').click()
    expect(page.locator('.entry-notes')).to_contain_text('A chapter note about truth.')
    expect(page.get_by_role('button', name='Add to my book', exact=True)).to_be_visible()
    page.get_by_role('button', name='My book', exact=True).click()
    expect(current).to_have_text(second)
    page.get_by_role('button', name='Highlights', exact=True).click()
    expect(page.locator('.index-quote')).to_have_text('decision')
    expect(current).to_have_text('decision')
    page.get_by_role('button', name='Add to my book', exact=True).click()
    expect(current).to_have_text('decision')
    expect(page.locator('.light-turns')).to_contain_text('2 of 2')
    page.locator('#earlier').click()
    expect(current).to_have_text(second)
    page.locator('#later').click()
    expect(current).to_have_text('decision')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    page.locator('.is-current .light-source').click()
    wait_for_reader(page)
    expect(mark).to_be_in_viewport()
    open_highlights(page)
    page.locator('.dem-light-add').click()
    expect(page.locator('.dem-light-status')).to_contain_text('Already in Your Light')
    expect(page.locator('.dem-panel')).to_contain_text('A chapter note about truth.')
    light = page.context.new_page()
    light.goto(BASE + '/your-light.html')
    expect(light.locator('#passage-pages blockquote')).to_have_text('decision')
    light.once('dialog', lambda dialog: dialog.accept())
    light.get_by_role('button', name='Delete highlight', exact=True).click()
    expect(light.locator('.entry-notes')).to_contain_text('A chapter note about truth.')
    expect(mark).to_have_count(0)
    expect(page.locator('a.dem-highlight-link')).to_have_count(0)
    light.close()
    page.goto(BASE + '/your-light.html')
    page.reload()
    expect(current).to_have_text('decision')
    page.get_by_role('button', name='Highlights', exact=True).click()
    expect(page.locator('.index-quote')).to_have_count(0)
    page.get_by_role('button', name='Notes', exact=True).click()
    expect(page.locator('.index-quote')).to_have_text('A chapter note about truth.')
    query = page.get_by_role('searchbox', name='Search history')
    query.fill('ADVICE')
    expect(page.locator('.index-quote')).to_have_count(1)
    query.fill('a phrase that cannot match')
    expect(page.locator('#list-help')).to_have_text('No entries match your search.')
    expect(current).to_have_text('decision')
    query.clear()
    page.get_by_role('button', name='My book', exact=True).click()
    expect(page.locator('.index-quote')).to_have_count(2)


def check_notes(page):
    page.get_by_role('button', name='Add book note', exact=True).click()
    page.locator('#light-note').fill('A private comment. <script>Example</script>')
    page.locator('#light-editor [type=submit]').click()
    page.locator('#new-note').click()
    page.locator('#light-note-title').fill('First title')
    page.locator('#light-note').fill('A personal note.')
    page.locator('#light-editor [type=submit]').click()
    page.reload()
    expect(page.locator('.is-current .my-note p')).to_have_text('A personal note.')
    page.get_by_role('button', name='Edit note', exact=True).click()
    expect(page.locator('#light-note-title')).to_have_value('First title')
    page.locator('#light-note-title').fill('Renamed personal note')
    page.locator('#light-note').fill('Another personal note.')
    page.locator('#light-editor [type=submit]').click()
    expect(page.get_by_role('heading', name='Renamed personal note')).to_be_visible()
    expect(page.locator('#light-list')).to_contain_text('Renamed personal note')
    page.locator('.book-options summary').click()
    page.get_by_role('button', name='Move earlier').click()
    expect(page.locator('.light-turns')).to_contain_text('2 of 3')
    expect(page.locator('.book-options')).to_have_attribute('open', '')
    page.locator('#later').click()
    expect(page.locator('.book-options')).to_have_attribute('open', '')
    page.locator('.book-options summary').click()
    page.locator('#earlier').click()
    expect(page.locator('.book-options')).not_to_have_attribute('open', '')
    page.locator('#later').click()
    expect(page.locator('.book-options')).not_to_have_attribute('open', '')
    expect(page.locator('.is-current .my-note p').last).to_contain_text('<script>Example</script>')
    expect(page.locator('.my-note script')).to_have_count(0)
    page.evaluate("dispatchEvent(new Event('beforeprint'))")
    page.emulate_media(media='print')
    expect(page.locator('#light-print article:visible')).to_have_count(3)
    expect(page.locator('.note-action:visible')).to_have_count(0)
    page.emulate_media(media='screen')


def check_sharing(page):
    markers = page.locator('.index-marker')
    expect(markers).to_have_text(['✧'] * 3)
    expect(page.locator('.index-open[aria-current=true]')).to_have_count(1)
    share = page.locator('#share-book summary')
    share.press('Enter')
    expect(page.get_by_role('button', name='Email book')).to_be_visible()
    with page.expect_download() as download:
        page.get_by_role('button', name='Save book', exact=True).click()
    book = download.value
    assert book.suggested_filename == 'Your Light.html'
    offline = page.context.new_page()
    offline.set_content(Path(book.path()).read_text())
    expect(offline.locator('article')).to_have_count(3)
    credit = 'Written by Lucius Earn, all rights reserved'
    expect(offline.locator('header .book-credit')).to_have_text(credit)
    expect(offline.locator('footer .book-credit')).to_have_text(credit)
    expect(offline.locator('article').nth(1)).to_contain_text('Another personal note.')
    expect(offline.get_by_role('heading', name='Renamed personal note')).to_be_visible()
    expect(offline.locator('article').nth(2)).to_contain_text('A private comment. <script>Example</script>')
    expect(offline.locator('script')).to_have_count(0)
    assert offline.locator('article a').last.get_attribute('href').startswith('https://www.demahs.com/advice.html#dem-block-')
    offline.close()

    # A short book fits in an email draft. Simulate the outgoing draft link
    # through its href without opening a mail app or sending any content.
    page.evaluate("""() => {
        const key = 'demahs.reader.your-light.v1';
        const entries = JSON.parse(localStorage.getItem(key));
        sessionStorage.setItem('original-book', JSON.stringify(entries));
        localStorage.setItem(key, JSON.stringify(entries.slice(1)));
    }""")
    page.reload()
    share.click()
    page.get_by_role('button', name='Email book').click()
    dialog = page.get_by_role('dialog', name='Email book')
    expect(dialog.get_by_role('button', name='Download attachment')).to_be_hidden()
    draft = parse_qs(urlsplit(dialog.get_by_role('link', name='Open email draft').get_attribute('href')).query)
    assert draft['subject'] == ['Your Light']
    assert 'Another personal note.' in draft['body'][0] and 'A private comment.' in draft['body'][0]
    dialog.get_by_role('button', name='Close').click()
    expect(share).to_be_focused()

    page.evaluate("""() => {
        const entries = JSON.parse(sessionStorage.getItem('original-book'));
        entries[1].note = 'Another personal note. '.repeat(150);
        localStorage.setItem('demahs.reader.your-light.v1', JSON.stringify(entries));
    }""")
    page.reload()
    share.click()
    page.get_by_role('button', name='Email book').click()
    with page.expect_download() as download:
        dialog.get_by_role('button', name='Download attachment').click()
    assert Path(download.value.path()).read_text().count('Another personal note.') == 150
    dialog.get_by_role('button', name='Close').click()

    # Return to the saved passage and verify its comment can still be removed.
    page.get_by_role('button', name='Edit note', exact=True).click()
    page.once('dialog', lambda dialog: dialog.accept())
    page.locator('#delete-note').click()
    expect(page.locator('.is-current .my-note')).to_have_count(1)
    expect(page.locator('.entry-notes')).to_contain_text('A chapter note about truth.')
    expect(page.locator('.is-current blockquote')).to_have_text('decision')
    page.get_by_role('button', name='Edit chapter note', exact=True).click()
    page.once('dialog', lambda dialog: dialog.accept())
    page.locator('#delete-note').click()
    expect(page.locator('.entry-notes')).not_to_contain_text('A chapter note about truth.')
    expect(page.locator('.is-current blockquote')).to_have_text('decision')
    page.locator('#earlier').click()
    expect(page.get_by_role('heading', name='Renamed personal note')).to_be_visible()
    page.get_by_role('button', name='Edit note', exact=True).click()
    page.once('dialog', lambda dialog: dialog.accept())
    page.locator('#delete-note').click()
    expect(page.locator('#light-list')).not_to_contain_text('Renamed personal note')


def check_downloads(page):
    credit = 'Written by Lucius Earn, all rights reserved'
    page.goto(BASE + '/library.html')
    assert page.locator('main > #library-search:last-child').count() == 1
    assert page.locator('main + section#connect').count() == 1
    expect(page.locator('#library-search #ls-input')).to_be_visible()
    with page.expect_download() as download:
        page.locator('footer #download-library').click()
    expect(page.locator('#library-download-status')).to_have_text('Library download started.')
    book = Path(download.value.path()).read_text()
    assert 'Another personal note.' not in book and 'placeholder' not in book.lower()
    # Inspect the downloaded bytes in a blank, offline document.
    page.goto('about:blank')
    page.set_content(book)
    expect(page.locator('header .book-credit')).to_have_text(credit)
    expect(page.locator('footer .book-credit')).to_have_text(credit)
    expect(page.locator('article img')).to_have_count(33)
    assert page.evaluate("Array.from(document.images).every(i=>i.complete && i.naturalWidth)")
    page.locator('a[href="#advice"]').click()
    expect(page.locator('#advice h2')).to_be_in_viewport()
    page.goto(BASE + '/advice.html')
    wait_for_reader(page)
    if page.viewport_size['width'] < 760:
        page.locator('.dem-menu').click()
        menu = '.dem-menu-tools'
    else:
        menu = '.dem-sidebar'
    with page.expect_download() as download:
        page.locator(menu + ' [data-action=download-chapter]').click()
    expect(page.locator(menu + ' .dem-download-status')).to_contain_text(credit)
    chapter = Path(download.value.path()).read_text()
    assert chapter.count('<article') == 1
    assert 'Begin by describing the decision' in chapter and 'Another personal note.' not in chapter
    page.goto('about:blank')
    page.set_content(chapter)
    expect(page.locator('header .book-credit')).to_have_text(credit)
    expect(page.locator('footer .book-credit')).to_have_text(credit)


def check_startup(browser):
    context = browser.new_context(service_workers='block')
    context.add_init_script("if (location.origin !== 'null') localStorage.setItem('demahs.welcome.seen', '1')")
    context.route('https://**/*', lambda route: route.abort())
    # The previous offline cache expects the two legacy navigation buttons.
    context.route('**/assets/scripts/your-light-page.js', lambda route: route.fulfill(
        content_type='text/javascript',
        body="document.getElementById('contents-view').addEventListener('click', () => {});",
    ))
    page = context.new_page()
    page.add_init_script("""localStorage.setItem('demahs.reader.your-light.v1',
        JSON.stringify([{kind:'note', id:'saved', note:'An existing note.'}]))""")
    page.goto(BASE + '/your-light.html')
    expect(page.locator('.is-current .my-note p')).to_have_text('An existing note.')

    # A failed module request should still leave a visible book and a recovery message.
    context.route('**/assets/scripts/your-light-notebook.js', lambda route: route.abort())
    page.reload()
    expect(page.locator('.light-book')).to_be_visible()
    expect(page.get_by_role('heading', name='Begin your book')).to_be_visible()
    expect(page.get_by_role('status')).to_contain_text('Reload this page to try again.')
    expect(page.get_by_role('button', name='Write a note')).to_be_hidden()
    assert page.evaluate("JSON.parse(localStorage.getItem('demahs.reader.your-light.v1'))[0].note") == 'An existing note.'
    context.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'))
    check_startup(browser)
    for width, height in [(1440, 900), (390, 844)]:
        context = browser.new_context(viewport=dict(width=width, height=height), reduced_motion='reduce')
        context.add_init_script("if (location.origin !== 'null') localStorage.setItem('demahs.welcome.seen', '1')")
        context.route('https://**/*', lambda route: route.abort())
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        check(page)
        check_notes(page)
        check_sharing(page)
        check_downloads(page)
        # Chromium can cancel a cross-document animation during fast navigations.
        cancelled = 'Transition was aborted because of invalid state. ViewTransition opt-in disabled'
        assert all(error == cancelled for error in errors), errors
        context.close()
        print(f'PASS: offline Daily Gems, anthology, notes and downloads at {width}×{height}', flush=True)
    browser.close()
