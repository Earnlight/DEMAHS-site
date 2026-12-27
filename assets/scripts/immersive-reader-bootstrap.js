/* Only measure the legacy layout for old deep links and saved records. */
(() => {
'use strict';
function buildPages(measure) {
  const {PAGE_HEADER, CHAPTER_TITLE, CHAPTER_TEXT} = window.chapterSource;
  if (!CHAPTER_TEXT.trim()) return; // empty → use manual page divs

  const book = document.getElementById('book');
  if (!book) return;

  // Remove existing content pages, keep the cover
  Array.from(book.querySelectorAll('.page:not(.page-cover)')).forEach(p => p.remove());

  // Split text on blank lines → paragraphs
  const paras = CHAPTER_TEXT.trim().split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
  if (!paras.length) return;

  const pages = measure ? legacyPages(paras, book, PAGE_HEADER, CHAPTER_TITLE)
                        : [{ paras, isFirst: true }];

  // ── Build actual page elements ──
  pages.forEach(({ paras: ps, isFirst: first }) => {
    const pageEl = document.createElement('div'); pageEl.className = 'page';
    const inner  = document.createElement('div'); inner.className = 'page-inner';
    const hdr    = document.createElement('div'); hdr.className = 'page-header'; hdr.textContent = PAGE_HEADER;
    const body   = document.createElement('div'); body.className = 'page-body';

    if (first && CHAPTER_TITLE) {
      const t = document.createElement('div'); t.className = 'chapter-title';   t.textContent = CHAPTER_TITLE;
      const o = document.createElement('div'); o.className = 'chapter-ornament'; o.textContent = '— ✦ —';
      body.appendChild(t); body.appendChild(o);
    }
    ps.forEach(text => { const p = document.createElement('p'); p.textContent = text; body.appendChild(p); });

    inner.appendChild(hdr); inner.appendChild(body);
    pageEl.appendChild(inner); book.appendChild(pageEl);
  });

}

function legacyPages(paras, book, PAGE_HEADER, CHAPTER_TITLE) {
  // ── Measurement: create an invisible page to learn available body height ──
  const probe = document.createElement('div'); probe.className = 'page active';
  probe.style.cssText = 'position:absolute;inset:0;visibility:hidden;pointer-events:none;';
  const probeInner  = document.createElement('div'); probeInner.className  = 'page-inner';
  const probeHdr    = document.createElement('div'); probeHdr.className    = 'page-header'; probeHdr.textContent = PAGE_HEADER;
  const probeBody   = document.createElement('div'); probeBody.className   = 'page-body';
  probeInner.appendChild(probeHdr); probeInner.appendChild(probeBody);
  probe.appendChild(probeInner); book.appendChild(probe);
  const maxH = probeBody.clientHeight; // available height per page

  // Seed first-page probe with the chapter title + ornament (they take space)
  if (CHAPTER_TITLE) {
    const t = document.createElement('div'); t.className = 'chapter-title';   t.textContent = CHAPTER_TITLE;
    const o = document.createElement('div'); o.className = 'chapter-ornament'; o.textContent = '— ✦ —';
    probeBody.appendChild(t); probeBody.appendChild(o);
  }

  // ── Distribute paragraphs across pages ──
  const pages  = [];   // [{paras[], isFirst}]
  let bucket   = [];
  let isFirst  = true;

  paras.forEach(text => {
    const p = document.createElement('p'); p.textContent = text;
    probeBody.appendChild(p);

    const overflow = probeBody.scrollHeight > maxH;

    if (overflow && bucket.length > 0) {
      // This paragraph pushed over the limit — save current page, start new one
      probeBody.removeChild(p);
      pages.push({ paras: bucket, isFirst });
      bucket  = [text];
      isFirst = false;
      probeBody.innerHTML = '';
      const np = document.createElement('p'); np.textContent = text; probeBody.appendChild(np);
    } else if (overflow) {
      // Single paragraph already fills the page — commit it as its own page
      pages.push({ paras: [text], isFirst });
      bucket  = [];
      isFirst = false;
      probeBody.innerHTML = '';
    } else {
      bucket.push(text);
    }
  });
  if (bucket.length) pages.push({ paras: bucket, isFirst });

  book.removeChild(probe);

  return pages;
}

let started = false;
function fallback() {
  if (started) return;
  started = true;
  document.body.classList.add('legacy-reader');
  buildPages(true);
  for (const name of ['legacy-controls', 'reader']) {
    const script = document.createElement('script');
    script.async = false;
    script.src = 'assets/scripts/' + name + '.js';
    document.head.append(script);
  }
  document.dispatchEvent(new Event('demahs:discussion'));
}

window.DemahsReaderBoot = {
  fallback,
  prepare(slug) {
    started = true;
    const query = new URLSearchParams(location.search);
    let measure = query.has('page') || query.has('resume');
    try {
      const imported = JSON.parse(localStorage.getItem('demahs.reader.annotations.v1'))?.imported;
      if (!imported?.includes(slug + '.html')) {
        measure ||= ['bookmarks-v2', 'bookmark', 'highlights'].some(kind =>
          localStorage.getItem('noegenesis-' + kind + '-' + slug) !== null);
      }
    } catch (_) { /* Storage is optional. */ }
    buildPages(measure);
    document.querySelectorAll('#book .page').forEach((page, i) => page.dataset.page = i);
  }
};
document.addEventListener('DOMContentLoaded', () => {
  if (!window.immersiveReaderLoading) fallback();
});
})();
