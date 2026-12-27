#!/usr/bin/env python3
"""Check the four authored sample pages in both e-reader layouts."""
import os

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv('DEMAHS_TEST_URL', 'http://127.0.0.1:8766').rstrip('/')
CHAPTERS = (
    'advice.html',
    'light-as-meaning.html',
    'how-to-build-your-light.html',
    'purity.html',
    'our-heart.html',
)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'))
    for width, height, view, size in ((1440, 900, 'scroll', 16), (390, 844, 'pages', 16), (320, 570, 'pages', 30), (844, 390, 'scroll', 30)):
        context = browser.new_context(viewport={'width': width, 'height': height},
                                      reduced_motion='reduce', service_workers='block')
        context.route('https://**/*', lambda route: route.abort())
        context.add_init_script(f"""localStorage.setItem('demahs.reader.preferences.v1',
            JSON.stringify({{view:'{view}', layoutVersion:1, size:{size}}}));""")
        page = context.new_page()
        for chapter in CHAPTERS:
            page.goto(f'{BASE}/{chapter}', wait_until='domcontentloaded')
            page.wait_for_function('window.DemahsReader?.getPagination().ready')
            expect(page.locator('.dem-kicker')).to_contain_text('Sample text')
            expect(page.locator('#dem-content .dem-segment')).to_have_count(4)
            expect(page.locator('#dem-content p')).to_have_count(8)
            assert page.evaluate('DemahsReader.getPagination().total') == 4
            for index in (1, 2, 3, 4, 3, 2, 1):
                page.evaluate('index => DemahsReader.goToPage(index)', index)
                page.wait_for_function('index => DemahsReader.getPagination().page === index', arg=index)
                if view == 'pages':
                    visible = page.locator('#dem-content .dem-segment:visible')
                    expect(visible).to_have_attribute('data-legacy-page', str(index))
            page.goto(f'{BASE}/{chapter}?page=4', wait_until='domcontentloaded')
            page.wait_for_function('window.DemahsReader?.getPagination().page === 4')
        page.goto(f'{BASE}/greatness.html', wait_until='domcontentloaded')
        expect(page.locator('.dem-empty')).to_contain_text('This chapter is not yet available.')
        context.close()
        print(f'PASS: four sample pages in {view} layout at {width}×{height}, with body text set to {size}px.', flush=True)

    context = browser.new_context(service_workers='block', reduced_motion='reduce')
    context.route('https://**/*', lambda route: route.abort())
    context.add_init_script("""if (!localStorage.getItem('demahs.reader.annotations.v1')) {
      localStorage.setItem('demahs.reader.annotations.v1', JSON.stringify({
        highlights: [{id:'older', file:'advice.html', title:'Advice',
          anchor:{block:0,start:0,end:5,quote:'An excerpt from an earlier edition'}}]
      }));
    }""")
    page = context.new_page()
    page.goto(f'{BASE}/advice.html', wait_until='domcontentloaded')
    page.wait_for_function('window.DemahsReader?.getPagination().ready')
    expect(page.locator('mark[data-kind=highlight]')).to_have_count(0)
    page.locator('#dem-content p').first.evaluate("""paragraph => {
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const start = node.data.indexOf('decision');
        if (start === -1) continue;
        getSelection().setBaseAndExtent(node, start, node, start + 'decision'.length);
        return;
      }
    }""")
    page.locator('.dem-selection [data-action=highlight]').click()
    expect(page.locator('mark[data-kind=highlight]')).to_have_text('decision')
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('mark[data-kind=highlight]')).to_have_text('decision')
    assert page.evaluate("JSON.parse(localStorage.getItem('demahs.reader.annotations.v1')).highlights.length") == 2
    print('PASS: sample highlights persist and saved excerpts from earlier writing remain in the reader’s records.', flush=True)
