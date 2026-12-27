#!/usr/bin/env python3
"""Verify the entire reader collection against a local static server in Chromium."""
from pathlib import Path
import json
import os
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = os.environ.get("DEMAHS_TEST_URL", "http://127.0.0.1:8000").rstrip("/")
catalog = json.loads((ROOT / "assets/reader-catalog.json").read_text())
covers = {(ROOT / item["cover"]).read_bytes() for item in catalog}
banners = {(ROOT / "assets/images/panoramas" / (item["slug"] + ".webp")).read_bytes()
           for item in catalog}
assert len(banners) == len(catalog) == 33 and banners.isdisjoint(covers)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"))
    context = browser.new_context(reduced_motion="reduce")
    context.add_init_script("if (location.origin !== 'null') localStorage.setItem('demahs.welcome.seen', '1')")
    context.route("https://**/*", lambda route: route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(BASE + "/library.html")
    page.wait_for_function("navigator.serviceWorker.controller", timeout=90000)
    context.set_offline(True)
    for width, height in [(1440, 900), (390, 844)]:
        page.set_viewport_size(dict(width=width, height=height))
        for item in catalog:
            name = item["file"]
            page.goto(BASE + "/" + name, wait_until="domcontentloaded")
            page.wait_for_function("window.DemahsReader?.getPagination().ready", timeout=10000)
            assert page.evaluate("DemahsReader.file") == name, name
            assert page.locator("#dem-title").inner_text().lower() == item["title"].lower(), name
            tools = ("bookmarks", "notes", "highlights", "dictionary", "definitions",
                     "bookmark", "settings", "mode", "search")
            actions = ", ".join(f"[data-action={action}]" for action in tools)
            expect(page.get_by_role("button", name="Bookmark this location").and_(page.locator(".dem-bookmark-top"))).to_be_visible()
            outside_header = page.locator(f"#dem-app :is({actions}):not(.dem-bookmark-top):visible")
            assert outside_header.count() == (len(tools) if width > 760 else 0), name
            art = page.locator(".dem-panorama img")
            art.evaluate("img => img.decode()")
            assert art.get_attribute("src") == f"assets/images/panoramas/{item['slug']}.webp", name
            assert art.evaluate("img => img.naturalWidth === 1536 && img.naturalHeight === 320"), name
            assert art.is_visible() and art.bounding_box()["height"] >= 150, name
            assert page.locator(".dem-cover img").get_attribute("src") == item["cover"], name
            if width > 760:
                cover = page.locator(".dem-cover img")
                cover.evaluate("img => img.decode()")
                assert cover.evaluate("img => img.currentSrc").endswith(item["thumbnail"]), name
            else:
                assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/covers/'))"), name
            assert not page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), name
            assert "Replace this placeholder" not in page.locator("#dem-reading").inner_text(), name
            if page.locator(".dem-empty").count():
                routes = page.locator(".dem-empty a").evaluate_all("links => links.map(a=>a.getAttribute('href'))")
                assert routes == list(filter(None, [item["previous"], "library.html", item["next"]])), name
            else:
                assert page.locator("#dem-content p").count() > 0, name
            page.locator(".dem-menu").click()
            assert page.locator(f".dem-menu-tools :is({actions}):visible").count() == len(tools), name
            chapters = page.locator(".dem-panel-body > .dem-chapter-dropdown:last-child")
            expect(chapters).to_be_visible()
            expect(chapters.get_by_role("navigation", name="Chapter list")).to_have_count(0)
            if item["slug"] == "advice":
                chapters.locator("summary").click()
                expect(chapters.get_by_role("navigation", name="Chapter list").get_by_role("link")).to_have_count(33)
                chapters.locator("summary").click()
                expect(chapters.get_by_role("navigation", name="Chapter list")).to_be_hidden()
            page.get_by_role("button", name="Close panel").click()
            if item["slug"] == "advice":
                bookmark = page.locator(".dem-bookmark-top")
                expect(bookmark).to_have_attribute("aria-pressed", "false")
                bookmark.click()
                expect(bookmark).to_have_attribute("aria-pressed", "true")
                bookmark.click()
                expect(bookmark).to_have_attribute("aria-pressed", "false")
                if width > 760:
                    sidebar_chapters = page.locator(".dem-sidebar > .dem-chapter-dropdown:last-child")
                    sidebar_chapters.locator("summary").press("Enter")
                    expect(sidebar_chapters.get_by_role("navigation", name="Chapter list").get_by_role("link")).to_have_count(33)
                    sidebar_chapters.locator("summary").press("Enter")
                    expect(sidebar_chapters.get_by_role("navigation", name="Chapter list")).to_be_hidden()
            if item["slug"] == "advice":
                assert page.locator(".dem-scroll").evaluate("""viewport => {
                    const ornaments = [...viewport.querySelectorAll('.dem-marginalia')];
                    const before = ornaments.map(ornament => ornament.getBoundingClientRect().y);
                    const offset = viewport.scrollTop;
                    viewport.scrollTop = offset === 0 ? 240 : 0;
                    const distance = viewport.scrollTop - offset;
                    const movesWithText = distance !== 0 && ornaments.every((ornament, i) =>
                        Math.abs(before[i] - ornament.getBoundingClientRect().y - distance) < 1);
                    viewport.scrollTop = offset;
                    return movesWithText;
                }"""), name
            assert not errors, (name, errors)
        print(f"PASS: {len(catalog)} offline readers and distinct panoramas at {width}×{height}", flush=True)
    page.goto(BASE + "/library.html")
    page.wait_for_selector(".shelf-book")
    assert page.locator("#continue-reading-link").get_attribute("href") == catalog[-1]["file"] + "?resume=1"
    print("PASS: library resumes the last chapter outside Advice")
    lexicon = page.locator('.front-matter a[href="authors-notes.html"] + a[href="lexicon.html"]')
    expect(lexicon).to_have_text("The Lexicon →")
    page.goto(BASE + "/" + lexicon.get_attribute("href"))
    expect(page.get_by_role("heading", name="The Lexicon")).to_be_visible()
    expect(page.get_by_role("link", name="Back to the Library")).to_have_attribute("href", "library.html")
    print("PASS: The Lexicon is linked beneath Author's Notes and available offline")
    browser.close()
