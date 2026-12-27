#!/usr/bin/env python3
"""Compare the redesign with the audited pre-redesign Git revision (stdlib only)."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import os
import re
import json
import subprocess

ROOT = Path(__file__).resolve().parent.parent
BASELINE = os.environ.get('DEMAHS_AUDIT_BASELINE')


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args])


def normalize(text):
    return re.sub(r'\s+', ' ', text).strip()


class Content(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.excluded = 0
        self.text = []
        self.links = Counter()
        self.metadata = Counter()
        self.ids = Counter()
        self.controls = Counter()
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag in ('style', 'script'):
            self.excluded += 1
        if tag == 'a':
            self.links[tuple(sorted(attrs))] += 1
        if tag == 'link' and attributes.get('href', '').startswith('https://fonts.googleapis.com/'):
            return  # Replaced by the local @font-face rules in realm.css.
        if tag in ('meta', 'link'):
            # The sole leaf-green appearance intentionally replaces the browser chrome colour.
            if not (tag == 'meta' and attributes.get('name') == 'theme-color'):
                if tag == 'meta' and attributes.get('name') == 'viewport':
                    attrs = [(key, value.replace(', viewport-fit=cover', '') if key == 'content' else value) for key, value in attrs]
                self.metadata[(tag, tuple(sorted(attrs)))] += 1
        if tag in ('form', 'input', 'textarea', 'button', 'select'):
            self.controls[(tag, tuple(sorted(attrs)))] += 1
        if 'id' in attributes:
            self.ids[attributes['id']] += 1

    def handle_endtag(self, tag):
        if tag in ('style', 'script'):
            self.excluded -= 1

    def handle_data(self, text):
        if not self.excluded:
            self.text.append(text)


def verify():
    if not BASELINE:
        print('Historical audit skipped. Set DEMAHS_AUDIT_BASELINE to a locally available pre-redesign revision to run it.')
        return
    files = git('ls-tree', '-r', '--name-only', BASELINE).decode().splitlines()
    checked_pages = 0
    script_count = 0
    for filename in files:
        path = ROOT / filename
        assert path.is_file(), f'Missing original file: {filename}'
        before_bytes = git('show', f'{BASELINE}:{filename}')
        after_bytes = path.read_bytes()
        if not filename.endswith('.html'):
            if filename == 'manifest.json':
                before_manifest, after_manifest = json.loads(before_bytes), json.loads(after_bytes)
                for key in ('background_color', 'theme_color'):
                    assert after_manifest.pop(key) == '#101f14'
                    before_manifest.pop(key)
                assert before_manifest == after_manifest, 'Non-colour manifest fields changed'
            elif filename != 'service-worker.js':
                assert before_bytes == after_bytes, f'Original data/asset changed: {filename}'
            continue
        before, after = before_bytes.decode(), after_bytes.decode()
        if 'data-sample-page' in after:
            assert len(re.findall(r'data-page="[1-4]" data-sample-page', after)) == 4, filename
            before = re.sub(r'(<div class="cover-summary">)\s*<p>.*?</p>\s*(</div>)', r'\1\2', before, count=1, flags=re.S)
            before = re.sub(r'(const CHAPTER_TEXT\s*=\s*)`[\s\S]*?`;', r'\1``;', before, count=1)
            if filename == 'light-as-meaning.html':
                expected_description = 'Four sample reading pages exploring how people discover and share meaning.'
                descriptions = r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*'
                before = re.sub(descriptions, lambda match: match[1] + expected_description, before)
        original, current = Content(before), Content(after)
        assert '<html lang="en" data-appearance="dark">' in after, filename
        assert '<meta name="theme-color" content="#101f14">' in after, filename
        # Keep literal paragraphs/text fragments, including original placeholder copy.
        text = normalize(''.join(current.text))
        for fragment in original.text:
            phrase = normalize(fragment)
            if phrase:
                assert phrase in text, f'Lost text in {filename}: {phrase[:100]!r}'
        for name in ('links', 'metadata', 'ids', 'controls'):
            missing = getattr(original, name) - getattr(current, name)
            assert not missing, f'Lost {name} in {filename}: {missing}'
        assert re.search(r'<title>(.*?)</title>', before, re.S)[1] == re.search(r'<title>(.*?)</title>', after, re.S)[1], filename
        assert 'fonts.googleapis.com' not in after
        # Compare manuscripts byte for byte, including whitespace and author markup.
        chapter = r"const PAGE_HEADER[\s\S]*?const CHAPTER_TEXT\s*=\s*`[\s\S]*?`;"
        assert re.findall(chapter, before) == re.findall(chapter, after), filename
        if re.search(chapter, before):
            assert 'assets/styles/chapter-base.css' in after and 'window.chapterSource =' in after
            assert 'assets/scripts/immersive-reader-bootstrap.js' in after
        # Check the remaining inline logic after accounting for shared startup code.
        def inline(html):
            for source in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>', html, re.S):
                source = re.sub(r"  if \('serviceWorker' in navigator\) \{\s*navigator.serviceWorker.register\('/service-worker.js'\);\s*\}", '', source)
                if '// AUTO PAGINATOR' in source:
                    source = source[source.index('// COMMENT FORM'):]
                    source = source.replace("document.addEventListener('demahs:discussion', function () {", "(function () {")
                    source = source.replace('}, {once:true});', '})();')
                    source = source.replace("        if (window.DemahsReader) { location.href = '?page=' + pg; return; }\n", '')
                source = source.replace('  if (window.chapterSource) return;\n', '')
                source = source.replace("  if (canvas?.closest('.cosmic-bg')?.checkVisibility?.() === false) return;\n", '')
                source = source.replace('(siblings.indexOf(el) % 3) * 30','siblings.indexOf(el) * 70')
                if 'SITE_UPDATES' in source and 'DOMContentLoaded' in source:
                    source = source.replace('document.addEventListener("DOMContentLoaded", function () {', '(function () {').rstrip().removesuffix('});') + '})();'
                source = source.replace("fetch(targetFile, { priority: 'low' })", "fetch(targetFile, { cache: 'no-store' })")
                source = source.replace("  window.addEventListener('load', () => {\n    resize();\n    window.addEventListener('resize', resize);\n    requestAnimationFrame(draw);\n  }, {once:true});", "  resize();\n  window.addEventListener('resize', resize);\n  requestAnimationFrame(draw);")
                # The private anthology is not a published chapter to index.
                source = source.replace('.book-btn:not([href="your-light.html"])', '.book-btn')
                if source.strip():
                    yield source.strip()
        assert not (Counter(inline(before)) - Counter(inline(after))), filename
        for style in re.findall(r'<style>(.*?)</style>', before, re.S):
            if style in after:
                continue
            # Two minor variants of the legacy base have been consolidated.
            shared = (ROOT / 'assets/styles/chapter-base.css').read_text()
            def base(css):
                return normalize(css.replace('--reader-font-scale: 1;', '').replace('body.reader-fullscreen #reader-toolbar,', '').replace('ATMOSPHERE —', 'ATMOSPHERE ──'))
            assert base(style) == base(shared), filename
        assert current.ids['main-content'] == 1, f'Missing/duplicate main landmark: {filename}'
        assert len(current.ids) == sum(current.ids.values()), f'Duplicate IDs: {filename}'
        checked_pages += 1
        script_count += len(list(inline(before)))
    print(f'PASS: all {len(files)} original files remain; all {checked_pages} pages preserve URLs, controls and IDs with the requested sample text replacements.')
    print(f'PASS: all {script_count} inline sources checked after shared reader extraction.')
    print('PASS: RSS, updates, sitemap, robots, custom domain, icons and feed generator are unchanged; only manifest colours changed.')


if __name__ == '__main__':
    verify()
