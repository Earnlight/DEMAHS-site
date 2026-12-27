/* Loaded only when the immersive reader or its catalogue is unavailable. */
const slug = document.body.dataset.cover;
const chapterTitle = document.querySelector('.cover-title').textContent.trim();
// CHROME VISIBILITY
// ══════════════════════════════════════════
(function () {
  let timer;
  function activity() {
    document.body.classList.remove('chrome-hidden');
    clearTimeout(timer);
    timer = setTimeout(() => document.body.classList.add('chrome-hidden'), 2500);
  }
  ['mousemove','mousedown','touchstart','touchmove','keydown','wheel'].forEach(ev =>
    document.addEventListener(ev, activity, { passive: true }));
  activity();
  window.__chromeActivity = activity;
})();

// ══════════════════════════════════════════
// THEME — locked to dark permanently
// ══════════════════════════════════════════
document.documentElement.setAttribute('data-theme', 'dark');

// ══════════════════════════════════════════
// AUTO PAGE NUMBERING — sets data-page on each .page element
// ══════════════════════════════════════════
(function () {
  Array.from(document.querySelectorAll('.page')).forEach((p, i) => {
    p.setAttribute('data-page', i);
  });
})();

// ══════════════════════════════════════════
// ESTIMATED READING TIME — counts words across every content page
// ══════════════════════════════════════════
(function () {
  const WPM = 220;
  const el = document.getElementById('reading-time-text');
  if (!el) return;
  const words = Array.from(document.querySelectorAll('.page-body'))
    .reduce((sum, body) => sum + ((body.textContent.match(/\S+/g) || []).length), 0);
  const minutes = Math.max(1, Math.round(words / WPM));
  el.textContent = minutes + ' min read';
})();

// ══════════════════════════════════════════
// FONT SIZE CONTROLS — scales the page text, remembers the choice
// ══════════════════════════════════════════
(function () {
  const FONT_KEY = 'noegenesis-font-scale-' + (slug === 'light-as-meaning' ? 'lam' : slug);
  const steps = [0.85, 0.925, 1, 1.1, 1.2, 1.35, 1.5];
  const root = document.documentElement;
  const pctEl = document.getElementById('font-size-pct');
  const decBtn = document.getElementById('font-dec-btn');
  const incBtn = document.getElementById('font-inc-btn');
  if (!decBtn || !incBtn) return;

  let idx = steps.indexOf(1);
  const saved = parseFloat(localStorage.getItem(FONT_KEY));
  if (!isNaN(saved)) {
    idx = steps.reduce((best, val, i) =>
      Math.abs(val - saved) < Math.abs(steps[best] - saved) ? i : best, idx);
  }

  function apply() {
    const scale = steps[idx];
    root.style.setProperty('--reader-font-scale', scale);
    if (pctEl) pctEl.textContent = Math.round(scale * 100) + '%';
    decBtn.disabled = idx === 0;
    incBtn.disabled = idx === steps.length - 1;
    localStorage.setItem(FONT_KEY, String(scale));
  }

  decBtn.addEventListener('click', () => { if (idx > 0) { idx--; apply(); } });
  incBtn.addEventListener('click', () => { if (idx < steps.length - 1) { idx++; apply(); } });
  apply();
})();

// ══════════════════════════════════════════
// READER
// ══════════════════════════════════════════
const ReaderState = (function () {
  const pages        = Array.from(document.querySelectorAll('.page'));
  const total        = pages.length;
  const totalContent = total - 1;
  const indicator    = document.getElementById('spread-indicator');

  let current   = 0;
  let animating = false;

  function pageLabel(i) { return i === 0 ? 'Cover' : 'Page ' + i + ' of ' + totalContent; }

  function updateUI() {
    const label = pageLabel(current);
    if (indicator) indicator.textContent = label;
    const fsInd = document.getElementById('fs-indicator');
    if (fsInd) fsInd.textContent = label;
    // Bar page-number label
    const bpn = document.getElementById('bar-page-num');
    if (bpn && !bpn.querySelector('input')) {
      bpn.textContent = current === 0 ? 'Cover' : current + ' of ' + totalContent;
    }
    // All prev/next buttons (bar + any others)
    document.querySelectorAll('.page-prev-btn').forEach(b => { b.disabled = current === 0; });
    document.querySelectorAll('.page-next-btn').forEach(b => { b.disabled = current === total - 1; });
    const fp = document.getElementById('fs-prev');
    const fn = document.getElementById('fs-next');
    if (fp) fp.disabled = current === 0;
    if (fn) fn.disabled = current === total - 1;
    // Refresh bookmark bar button state
    if (typeof window.__refreshBookmarkBar === 'function') window.__refreshBookmarkBar();
    // Go-to-page button always shows fresh
    const gp = document.getElementById('goto-page-btn');
    if (gp && !gp.querySelector('input')) { gp.textContent = 'Go to Page'; }
    // Progress tracker — slim top bar + toolbar fill/label
    const pct = totalContent > 0 ? Math.round((current / totalContent) * 100) : 0;
    const slimBar = document.getElementById('reading-progress-bar');
    if (slimBar) { slimBar.style.width = pct + '%'; slimBar.setAttribute('aria-valuenow', pct); }
    const rtFill = document.getElementById('rt-fill');
    if (rtFill) rtFill.style.width = pct + '%';
    const rtPct = document.getElementById('rt-progress-text');
    if (rtPct) rtPct.textContent = pct + '%';
  }

  // Reveal a page's paragraphs one after another, the same gentle fade-up
  // used on the introduction/foreword/author's-notes pages -- there it's
  // triggered by scrolling a paragraph into view; here, since a page's text
  // is already all on screen at once, turning to the page is the trigger.
  function revealParagraphs(pageEl) {
    const items = pageEl.classList.contains('page-cover')
      ? pageEl.querySelectorAll('.cover-ornament, .cover-title, .cover-divider, .cover-author, .cover-summary p')
      : pageEl.querySelectorAll('.page-body p');
    items.forEach((el, i) => {
      el.classList.remove('visible');
      void el.offsetWidth; // restart the transition even on a page seen before
      setTimeout(() => el.classList.add('visible'), 70 + i * 90);
    });
  }

  function goTo(index, direction) {
    if (animating || index === current || index < 0 || index >= total) return;
    animating = true;
    const leaving  = pages[current];
    const arriving = pages[index];
    const forward  = direction === 'next';

    // Show the destination page immediately (inline style, not the `active`
    // class) so it's already there the instant it's needed. Left off the
    // `active` class until the very end since other code (the
    // reading-progress MutationObserver) relies on exactly one .page
    // carrying `active` at a time.
    arriving.style.opacity = '1';
    arriving.style.pointerEvents = 'none';

    // Forward: the current page rotates away (flipForward: 0deg -> -180deg),
    // revealing the next page waiting beneath it. Backward: the previous
    // page rotates back into view (flipBack: -180deg -> 0deg), covering the
    // current page, which just sits still beneath it. Animating `leaving`
    // for both directions (as this used to) meant a 'prev' turn started the
    // flipBack animation from leaving's resting 0deg transform against a
    // keyframe range starting at -180deg -- an instant snap that flashed
    // the old page back into view before the turn had even finished.
    const animated  = forward ? leaving : arriving;
    animated.classList.add(forward ? 'flipping' : 'flipping-back');

    setTimeout(() => {
      leaving.classList.remove('active', 'flipping');
      arriving.classList.remove('flipping-back');
      arriving.style.opacity = '';
      arriving.style.pointerEvents = '';
      arriving.classList.add('active');
      revealParagraphs(arriving);
      current = index;
      updateUI();
      animating = false;
    }, 620);
  }

  function jumpToPage(n) {
    if (isNaN(n) || n < 1 || n > totalContent) return;
    goTo(n, n > current ? 'next' : 'prev');
  }

  // Wire the in-page footer nav buttons (injected by auto-numbering IIFE above)
  document.querySelectorAll('.page-prev-btn').forEach(b => b.addEventListener('click', () => goTo(current - 1, 'prev')));
  document.querySelectorAll('.page-next-btn').forEach(b => b.addEventListener('click', () => goTo(current + 1, 'next')));
  const coverBtn = document.getElementById('cover-btn');
  if (coverBtn) coverBtn.addEventListener('click', () => goTo(0, 'prev'));

  // Tap bar page-number → jump-to-page input
  const barPn = document.getElementById('bar-page-num');
  if (barPn) {
    barPn.setAttribute('title', 'Tap to jump to a page');
    barPn.addEventListener('click', () => {
      if (barPn.querySelector('input')) return;
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = 1; inp.max = totalContent;
      inp.placeholder = '1\u2013' + totalContent;
      inp.className = 'page-jump-input';
      inp.style.cssText = 'color:#f5dd8c;border-bottom-color:rgba(227,193,77,0.4);width:5em';
      barPn.textContent = ''; barPn.appendChild(inp); inp.focus();
      let done = false;
      function restore() { if (!done) { done = true; updateUI(); } }
      function commit()  { const n = parseInt(inp.value, 10); restore(); jumpToPage(n); }
      inp.addEventListener('click', e => e.stopPropagation());
      inp.addEventListener('keydown', e => { if (e.key==='Enter'){e.preventDefault();commit();} if(e.key==='Escape')restore(); });
      inp.addEventListener('blur', restore);
    });
  }

  // Go-to-page button beneath controls
  const gpBtn = document.getElementById('goto-page-btn');
  if (gpBtn) {
    gpBtn.addEventListener('click', () => {
      if (gpBtn.querySelector('input')) return;
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = 1; inp.max = totalContent;
      inp.placeholder = '1\u2013' + totalContent;
      inp.className = 'page-jump-input';
      gpBtn.textContent = ''; gpBtn.appendChild(inp); inp.focus();
      let done = false;
      // Directly reset button text — updateUI() would fail because input is still in DOM at blur time
      function restore() { if (!done) { done = true; gpBtn.textContent = 'Go to Page'; } }
      function commit()  { const n = parseInt(inp.value, 10); restore(); jumpToPage(n); }
      inp.addEventListener('click', e => e.stopPropagation());
      inp.addEventListener('keydown', e => { if (e.key==='Enter'){e.preventDefault();commit();} if(e.key==='Escape')restore(); });
      inp.addEventListener('blur', restore);
    });
  }

  document.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') goTo(current + 1, 'next');
    if (e.key === 'ArrowLeft')  goTo(current - 1, 'prev');
  });

  let touchStartX = 0;
  document.getElementById('book').addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });
  document.getElementById('book').addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 40) dx < 0 ? goTo(current + 1, 'next') : goTo(current - 1, 'prev');
  }, { passive: true });

  updateUI();
  // Cover starts active without ever passing through goTo() -- reveal it now.
  revealParagraphs(pages[0]);

  return { goTo, jumpToPage, pages, total, getCurrent: () => current };
})();

// ══════════════════════════════════════════
// CONTINUE READING — remembers this book's furthest position for the library page,
// and resumes from it when opened via "<file>.html?resume=1"
// ══════════════════════════════════════════
(function () {
  const CURRENT_FILE = slug + '.html';
  const PAGE_TITLE    = chapterTitle;
  const LASTREAD_KEY  = 'noegenesis-lastread';
  const PROGRESS_KEY  = 'noegenesis-progress';
  const book = document.getElementById('book');
  if (!book) return;
  const totalContent = book.querySelectorAll('.page').length - 1;

  function record() {
    const activeEl = book.querySelector('.page.active');
    const idx = activeEl ? parseInt(activeEl.getAttribute('data-page'), 10) : NaN;
    if (isNaN(idx) || idx <= 0) return;
    try {
      localStorage.setItem(LASTREAD_KEY, JSON.stringify({ file: CURRENT_FILE, title: PAGE_TITLE, page: idx, total: totalContent, ts: Date.now() }));
      const allProg = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
      allProg[CURRENT_FILE] = { page: idx, total: totalContent };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(allProg));
    } catch {}
  }
  new MutationObserver(record).observe(book, { attributes: true, attributeFilter: ['class'], subtree: true });

  const urlParams = new URLSearchParams(location.search);
  if (urlParams.has('page')) {
    // Deep link from the library's "Recent Updates" feed — jump straight to the given page.
    const n = parseInt(urlParams.get('page'), 10);
    if (!isNaN(n)) ReaderState.jumpToPage(n);
  } else if (urlParams.get('resume') === '1') {
    try {
      const rec = JSON.parse(localStorage.getItem(LASTREAD_KEY));
      if (rec && rec.file === CURRENT_FILE && rec.page > 0) ReaderState.jumpToPage(rec.page);
    } catch {}
  }
})();

// ══════════════════════════════════════════
// FULLSCREEN
// Shared, PWA-safe controller: assets/scripts/reader.js

// ══════════════════════════════════════════
// HIGHLIGHT FEATURE — fixed: wraps per text-node, text never disappears
// ══════════════════════════════════════════
(function () {
  const HL_KEY  = 'noegenesis-highlights-' + slug;
  const action  = document.getElementById('hl-action');
  const actBtn   = document.getElementById('hl-btn-highlight');
  const shareBtn = document.getElementById('hl-btn-share');
  const menu    = document.getElementById('highlights-menu');
  const menuBtn = document.getElementById('highlights-btn');
  let highlights = [];   // {id, pageIndex, text, spans:[...]}
  let nextId = 1;

  function load() { try { return JSON.parse(localStorage.getItem(HL_KEY)) || []; } catch { return []; } }
  function persist() {
    localStorage.setItem(HL_KEY, JSON.stringify(highlights.map(h => ({ id: h.id, pageIndex: h.pageIndex, text: h.text }))));
  }

  function makeDraggable(span, fullText) {
    span.setAttribute('draggable', 'true');
    span.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', fullText);
      e.dataTransfer.effectAllowed = 'copy';
    });
  }

  // Safely wrap a portion of ONE text node — no block element extraction, text never vanishes
  function wrapPortion(textNode, start, end, id, fullText) {
    const r = document.createRange();
    r.setStart(textNode, start);
    r.setEnd(textNode, end);
    const span = document.createElement('span');
    span.className = 'user-highlight';
    span.dataset.hlId = id;
    r.surroundContents(span);           // safe: single text node only
    makeDraggable(span, fullText);
    return span;
  }

  // Collect all text nodes inside a range (handles multi-paragraph selections)
  function getTextNodes(range) {
    let root = range.commonAncestorContainer;
    if (root.nodeType === Node.TEXT_NODE) root = root.parentNode;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  // Highlight a range by wrapping each intersecting text node individually
  function highlightRangeSafe(range, id, fullText) {
    const textNodes = getTextNodes(range);
    const spans = [];
    textNodes.forEach(tn => {
      let s = 0, e = tn.length;
      if (tn === range.startContainer) s = range.startOffset;
      if (tn === range.endContainer)   e = range.endOffset;
      if (s >= e) return;
      try { spans.push(wrapPortion(tn, s, e, id, fullText)); } catch (err) {}
    });
    return spans;
  }

  // Shared by addFromSelection() and the tap-a-paragraph shortcut below.
  function addHighlight(range, pageIndex, text) {
    const id = nextId++;
    const spans = highlightRangeSafe(range, id, text);
    if (!spans.length) return null;
    const h = { id, pageIndex, text, spans };
    highlights.push(h);
    persist();
    return h;
  }

  function addFromSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().trim();
    if (!text) return;
    const range = sel.getRangeAt(0);
    let node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentNode;
    const pageEl = node.closest ? node.closest('.page') : null;
    if (!pageEl) return;
    const pageIndex = parseInt(pageEl.getAttribute('data-page'), 10);
    if (!addHighlight(range, pageIndex, text)) { hideAction(); return; }
    sel.removeAllRanges();
    hideAction();
  }

  // Best-effort single-node find for reapply on reload
  function findAndWrapSingle(root, text, id) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      const idx = n.textContent.indexOf(text);
      if (idx !== -1) {
        try { return wrapPortion(n, idx, idx + text.length, id, text); } catch (e) { return null; }
      }
    }
    return null;
  }

  function reapply() {
    load().forEach(item => {
      const pageEl = document.querySelector('.page[data-page="' + item.pageIndex + '"]');
      if (!pageEl) return;
      const body = pageEl.querySelector('.page-body') || pageEl;
      const id = nextId++;
      const span = findAndWrapSingle(body, item.text, id);
      if (span) highlights.push({ id, pageIndex: item.pageIndex, text: item.text, spans: [span] });
    });
    persist();
  }

  function showActionAt(rect) {
    action.style.display = 'flex';
    const aw = action.offsetWidth;
    let left = rect.left + rect.width / 2 - aw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - aw - 8));
    action.style.left = left + 'px';
    action.style.top  = Math.max(8, rect.top - action.offsetHeight - 8) + 'px';
  }
  function hideAction() { action.style.display = 'none'; }
  function onSelect() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim()) { hideAction(); return; }
    let el = sel.anchorNode;
    if (el && el.nodeType === 3) el = el.parentNode;
    if (!el || !el.closest || !el.closest('.page-body')) { hideAction(); return; }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) { hideAction(); return; }
    showActionAt(rect);
  }
  document.addEventListener('mouseup', () => setTimeout(onSelect, 10));
  document.addEventListener('touchend', () => setTimeout(onSelect, 10), { passive: true });
  document.addEventListener('selectionchange', () => { if (window.getSelection().isCollapsed) hideAction(); });
  actBtn.addEventListener('mousedown', e => e.preventDefault());
  actBtn.addEventListener('click', addFromSelection);
  if (shareBtn) {
    shareBtn.addEventListener('mousedown', e => e.preventDefault()); // keep selection alive
    shareBtn.addEventListener('click', () => {
      const sel  = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      hideAction();
      if (text && window.__sharePassage) window.__sharePassage(text);
    });
  }
  const copyBtn = document.getElementById('hl-btn-copy');
  if (copyBtn) {
    copyBtn.addEventListener('mousedown', e => e.preventDefault()); // keep selection alive
    copyBtn.addEventListener('click', () => {
      const sel  = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (!text) { hideAction(); return; }
      hideAction();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          if (window.__showToast) window.__showToast('Copied to clipboard');
        }).catch(() => fallbackCopy(text));
      } else { fallbackCopy(text); }
    });
    function fallbackCopy(text) {
      const t = document.createElement('textarea'); t.value = text;
      t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t);
      t.focus(); t.select(); document.execCommand('copy'); document.body.removeChild(t);
      if (window.__showToast) window.__showToast('Copied to clipboard');
    }
  }

  function goToHighlight(h) {
    const target = h.spans && h.spans[0];
    const cur = ReaderState.getCurrent();
    if (h.pageIndex !== cur) {
      ReaderState.goTo(h.pageIndex, h.pageIndex > cur ? 'next' : 'prev');
      setTimeout(() => { if (target) target.scrollIntoView({ block: 'center' }); }, 560);
    } else if (target) {
      target.scrollIntoView({ block: 'center' });
    }
  }
  function removeHighlight(h) {
    (h.spans || []).forEach(span => {
      if (span && span.parentNode) {
        const tn = document.createTextNode(span.textContent);
        span.parentNode.replaceChild(tn, span);
        tn.parentNode.normalize();
      }
    });
    highlights = highlights.filter(x => x !== h);
    persist();
  }

  // -- Tap a paragraph to highlight it whole -- a quicker alternative to
  // selecting text by hand, especially on touch. Tapping an already
  // highlighted paragraph removes that highlight (toggle). Only fires on
  // a plain tap with no active text selection, so it never interferes
  // with the existing drag-to-select flow.
  function toggleParagraphHighlight(p) {
    const covering = highlights.find(h => (h.spans || []).some(s => p.contains(s)));
    if (covering) { removeHighlight(covering); return; }
    const pageEl = p.closest('.page');
    if (!pageEl) return;
    const pageIndex = parseInt(pageEl.getAttribute('data-page'), 10);
    const text = p.textContent.trim();
    if (!text) return;
    const range = document.createRange();
    range.selectNodeContents(p);
    addHighlight(range, pageIndex, text);
  }
  document.addEventListener('click', e => {
    if (e.__dblTapFullscreen) return; // handled as a double-tap-to-fullscreen above
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return; // a real selection is being made
    if (e.target.closest('button, a, input, [role="button"]')) return;
    const p = e.target.closest('.page-body p');
    if (p) toggleParagraphHighlight(p);
  });

  function renderMenu() {
    menu.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'hl-title'; title.textContent = 'Highlights';
    menu.appendChild(title);
    if (!highlights.length) {
      const e = document.createElement('div');
      e.className = 'hl-empty';
      e.textContent = 'No highlights yet. Select text in the book, then tap "Highlight".';
      menu.appendChild(e); return;
    }
    highlights.forEach(h => {
      const item = document.createElement('div'); item.className = 'hl-item';
      const pg = document.createElement('span'); pg.className = 'hl-page';
      pg.textContent = h.pageIndex === 0 ? 'Cover' : 'P.\u2009' + h.pageIndex;
      const t  = document.createElement('span'); t.className  = 'hl-text';   t.textContent = h.text;
      const sh = document.createElement('span'); sh.className = 'hl-share';  sh.textContent = '↑'; sh.title = 'Share this passage';
      const rm = document.createElement('span'); rm.className = 'hl-remove'; rm.textContent = '✕';
      item.appendChild(pg); item.appendChild(t); item.appendChild(sh); item.appendChild(rm);
      t.addEventListener('click', () => { goToHighlight(h); menu.classList.remove('open'); });
      sh.addEventListener('click', e => { e.stopPropagation(); if (window.__sharePassage) window.__sharePassage(h.text); });
      rm.addEventListener('click', e => { e.stopPropagation(); removeHighlight(h); renderMenu(); });
      menu.appendChild(item);
    });
  }
  // highlights-btn removed — highlights now live in the bookmark panel
  reapply();
  // ── Highlights panel renderer — state-driven re-render for delete confirmation ──
  const _hlConfirming = new Set();
  window.__renderHighlightsInPanel = function (container) {
    container.innerHTML = '';
    if (!highlights.length) {
      const empty = document.createElement('div');
      empty.className = 'bm-empty';
      empty.style.padding = '10px';
      empty.textContent = 'No highlights yet. Select text in the book, then tap Highlight.';
      container.appendChild(empty);
      return;
    }
    highlights.forEach(h => {
      const item = document.createElement('div'); item.className = 'bm-hl-item';
      const pg   = document.createElement('span'); pg.className = 'bm-pg';
      pg.textContent = h.pageIndex === 0 ? 'Cover' : 'P. ' + h.pageIndex;
      const txt  = document.createElement('span'); txt.className = 'bm-hl-text';
      txt.textContent = h.text;
      const acts = document.createElement('div'); acts.className = 'bm-item-actions';

      if (_hlConfirming.has(h)) {
        // Confirmation state — re-render replaces buttons with Delete?/Yes/No
        const wrap  = document.createElement('span'); wrap.className = 'bm-confirm-wrap';
        const label = document.createElement('span'); label.className = 'bm-confirm-label'; label.textContent = 'Delete?';
        const yes   = document.createElement('button'); yes.className = 'bm-confirm-yes'; yes.textContent = 'Yes';
        const no    = document.createElement('button'); no.className  = 'bm-confirm-no';  no.textContent  = 'No';
        yes.addEventListener('click', ev => {
          ev.stopPropagation();
          _hlConfirming.delete(h);
          removeHighlight(h);
          window.__renderHighlightsInPanel(container);
        });
        no.addEventListener('click', ev => {
          ev.stopPropagation();
          _hlConfirming.delete(h);
          window.__renderHighlightsInPanel(container);
        });
        wrap.appendChild(label); wrap.appendChild(yes); wrap.appendChild(no);
        acts.appendChild(wrap);
      } else {
        // Normal state — share + delete buttons
        const sh = document.createElement('button'); sh.className = 'bm-del'; sh.textContent = '\u2191'; sh.title = 'Share';
        sh.addEventListener('click', ev => { ev.stopPropagation(); if (window.__sharePassage) window.__sharePassage(h.text); });
        const rm = document.createElement('button'); rm.className = 'bm-del'; rm.textContent = '\u2715'; rm.title = 'Remove';
        rm.addEventListener('click', ev => {
          ev.stopPropagation();
          _hlConfirming.add(h);
          window.__renderHighlightsInPanel(container);
        });
        acts.appendChild(sh); acts.appendChild(rm);
      }

      item.appendChild(pg); item.appendChild(txt); item.appendChild(acts);
      item.addEventListener('click', e => {
        if (e.target.closest('.bm-item-actions')) return;
        _hlConfirming.delete(h);
        goToHighlight(h);
        const bm = document.getElementById('bookmark-menu');
        if (bm) bm.classList.remove('open');
      });
      container.appendChild(item);
    });
  };
})();

// ══════════════════════════════════════════
// DRAG HIGHLIGHTS INTO COMMENT BOX
// ══════════════════════════════════════════
(function () {
  const ta = document.getElementById('c-message');
  if (!ta) return;
  ta.addEventListener('dragenter', () => ta.classList.add('drag-over'));
  ta.addEventListener('dragover',  () => ta.classList.add('drag-over'));
  ta.addEventListener('dragleave', () => ta.classList.remove('drag-over'));
  ta.addEventListener('drop',      () => setTimeout(() => ta.classList.remove('drag-over'), 0));
})();

// ══════════════════════════════════════════
// BOOKMARK — multi-page bookmarks with names and text previews
// ══════════════════════════════════════════
(function () {
  const STORAGE_KEY = 'noegenesis-bookmarks-v2-' + slug;
  const ribbon      = document.getElementById('bookmark-ribbon');
  const ribbonNum   = document.getElementById('bm-num');
  const bmMenu      = document.getElementById('bookmark-menu');
  const bmList      = document.getElementById('bm-list');
  const bmAddBtn    = document.getElementById('bm-add-btn');
  const bmClose     = document.getElementById('bm-panel-close');
  let longPressTimer = null;
  let longPressFired = false;
  let tapTimer       = null;
  let activeTab      = 'bookmarks'; // tracks which panel tab is shown

  // ── Storage ──
  function load() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; }
  }
  function save(arr) { localStorage.setItem(STORAGE_KEY, JSON.stringify(arr)); }

  // Migrate from old single-bookmark format
  (function migrate() {
    const oldKey = 'noegenesis-bookmark-' + slug;
    const oldVal = localStorage.getItem(oldKey);
    if (oldVal && !localStorage.getItem(STORAGE_KEY)) {
      const p = parseInt(oldVal, 10);
      if (!isNaN(p) && p >= 0) save([{ id: Date.now(), page: p, name: '', addedAt: Date.now() }]);
      localStorage.removeItem(oldKey);
    }
  })();

  // ── Helpers ──
  function getMostRecent(arr) {
    if (!arr.length) return null;
    return arr.reduce((a, b) => b.addedAt > a.addedAt ? b : a);
  }

  function getTextPreview(pageIndex) {
    if (pageIndex === 0) return 'Book cover';
    const pg = document.querySelector('.page[data-page="' + pageIndex + '"]');
    if (!pg) return '';
    const el = pg.querySelector('.page-body p, .page-body .chapter-title, .page-body .chapter-ornament + p');
    const text = el ? el.textContent.trim() : '';
    return text.length > 70 ? text.slice(0, 70) + '\u2026' : text;
  }

  // ── Ribbon refresh ──
  function refresh() {
    const arr = load();
    const recent = getMostRecent(arr);
    const has = arr.length > 0;
    ribbon.classList.toggle('has-bookmark', has);
    if (ribbonNum) ribbonNum.textContent = has && recent.page > 0 ? recent.page : '';
    ribbon.setAttribute('aria-label', has
      ? arr.length + ' bookmark' + (arr.length > 1 ? 's' : '') + ' · tap to go to most recent · long-press for list'
      : 'No bookmarks · tap to add one');
  }
  window.__refreshBookmarkBar = refresh;

  // ── Add / remove ──
  function addBookmark(page) {
    const arr = load();
    // Update timestamp if already bookmarked, otherwise add new
    const existing = arr.find(b => b.page === page);
    if (existing) {
      existing.addedAt = Date.now();
      save(arr);
    } else {
      arr.push({ id: Date.now(), page, name: '', addedAt: Date.now() });
      save(arr);
    }
    refresh();
    renderMenu();
  }
  function removeBookmark(id) {
    save(load().filter(b => b.id !== id));
    refresh();
    renderMenu();
  }
  function toggleBookmark(page) {
    const existing = load().find(b => b.page === page);
    if (existing) removeBookmark(existing.id);
    else addBookmark(page);
  }
  function updateName(id, name) {
    const arr = load();
    const b = arr.find(b => b.id === id);
    if (b) { b.name = name; save(arr); }
  }

  // ── Menu ──
  function switchTab(tab) {
    activeTab = tab;
    const listEl  = document.getElementById('bm-list');
    const hlEl    = document.getElementById('bm-hl-list');
    const addBtn  = document.getElementById('bm-add-btn');
    const tabBm   = document.getElementById('bm-tab-bookmarks');
    const tabHl   = document.getElementById('bm-tab-highlights');
    if (tab === 'bookmarks') {
      if (listEl)  listEl.style.display  = '';
      if (hlEl)    hlEl.style.display    = 'none';
      if (addBtn)  addBtn.style.display  = '';
      if (tabBm)   tabBm.classList.add('active');
      if (tabHl)   tabHl.classList.remove('active');
      renderMenu();
    } else {
      if (listEl)  listEl.style.display  = 'none';
      if (hlEl)    hlEl.style.display    = '';
      if (addBtn)  addBtn.style.display  = 'none';
      if (tabBm)   tabBm.classList.remove('active');
      if (tabHl)   tabHl.classList.add('active');
      if (hlEl && window.__renderHighlightsInPanel) window.__renderHighlightsInPanel(hlEl);
    }
  }

  function openMenu() {
    if (bmMenu) bmMenu.classList.add('open');
    switchTab('bookmarks'); // long-press always surfaces the bookmarked pages first
  }
  function closeMenu() { if (bmMenu) bmMenu.classList.remove('open'); }

  function renderMenu() {
    if (!bmList) return;
    const arr = load().slice().sort((a, b) => b.addedAt - a.addedAt); // most recent first
    bmList.innerHTML = '';
    if (!arr.length) {
      bmList.innerHTML = '<div class="bm-empty">No bookmarks yet.<br>Tap "Bookmark this page" to add one.</div>';
      return;
    }
    arr.forEach(bm => {
      const item = document.createElement('div');
      item.className = 'bm-item';

      // Top row: page badge | name input | actions
      const top = document.createElement('div'); top.className = 'bm-item-top';

      const pg = document.createElement('span'); pg.className = 'bm-pg';
      pg.textContent = bm.page === 0 ? 'Cover' : 'P. ' + bm.page;

      const nameInp = document.createElement('input');
      nameInp.type = 'text'; nameInp.className = 'bm-name-input';
      nameInp.value = bm.name;
      nameInp.placeholder = bm.page === 0 ? 'Cover' : 'Page ' + bm.page;
      nameInp.addEventListener('change', () => updateName(bm.id, nameInp.value.trim()));
      nameInp.addEventListener('click', e => e.stopPropagation());
      nameInp.addEventListener('keydown', e => { if (e.key === 'Enter') nameInp.blur(); });

      // Delete button only — whole item is the navigate target
      const actions = document.createElement('div'); actions.className = 'bm-item-actions';
      const delBtn = document.createElement('button'); delBtn.className = 'bm-del'; delBtn.textContent = '✕';
      delBtn.title = 'Remove bookmark';
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        // Replace actions with inline confirmation
        actions.innerHTML = '';
        const wrap  = document.createElement('span'); wrap.className = 'bm-confirm-wrap';
        const label = document.createElement('span'); label.className = 'bm-confirm-label'; label.textContent = 'Delete?';
        const yes   = document.createElement('button'); yes.className = 'bm-confirm-yes'; yes.textContent = 'Yes';
        const no    = document.createElement('button'); no.className  = 'bm-confirm-no';  no.textContent  = 'No';
        yes.addEventListener('click', ev => { ev.stopPropagation(); removeBookmark(bm.id); });
        no.addEventListener('click',  ev => { ev.stopPropagation(); actions.innerHTML = ''; actions.appendChild(delBtn); });
        wrap.appendChild(label); wrap.appendChild(yes); wrap.appendChild(no);
        actions.appendChild(wrap);
      });

      actions.appendChild(delBtn);
      top.appendChild(pg); top.appendChild(nameInp); top.appendChild(actions);

      // Whole item taps to navigate — except the name input and delete/confirm buttons
      item.addEventListener('click', e => {
        if (e.target.closest('.bm-item-actions, .bm-name-input')) return;
        closeMenu();
        ReaderState.goTo(bm.page, bm.page > ReaderState.getCurrent() ? 'next' : 'prev');
      });

      // Preview row
      const preview = document.createElement('div'); preview.className = 'bm-preview';
      preview.textContent = getTextPreview(bm.page);

      item.appendChild(top); item.appendChild(preview);
      bmList.appendChild(item);
    });
  }

  if (bmAddBtn) bmAddBtn.addEventListener('click', e => {
    e.stopPropagation();
    addBookmark(ReaderState.getCurrent());
  });
  if (bmClose) bmClose.addEventListener('click', e => { e.stopPropagation(); closeMenu(); });
  const tabBmBtn = document.getElementById('bm-tab-bookmarks');
  const tabHlBtn = document.getElementById('bm-tab-highlights');
  if (tabBmBtn) tabBmBtn.addEventListener('click', e => { e.stopPropagation(); switchTab('bookmarks'); });
  if (tabHlBtn) tabHlBtn.addEventListener('click', e => { e.stopPropagation(); switchTab('highlights'); });
  document.addEventListener('click', e => {
    if (bmMenu && !bmMenu.contains(e.target) && !ribbon.contains(e.target)) closeMenu();
  });

  // ── Long-press (touch + mouse) — opens the panel ──
  // Track last touchend to block synthetic mousedown that DuckDuckGo fires ~300ms later;
  // without this, mousedown re-starts the long-press timer, it fires 600ms later setting
  // longPressFired=true, and the second tap's click is swallowed — killing double-tap.
  let lastTouchEnd = 0;

  function startLongPress() {
    longPressTimer = setTimeout(() => {
      longPressFired = true;
      if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; }
      openMenu();
    }, 600);
  }
  function cancelLongPress() {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  }

  ribbon.addEventListener('touchstart', startLongPress, { passive: true });
  ['touchend','touchcancel','touchmove'].forEach(ev =>
    ribbon.addEventListener(ev, () => {
      if (ev === 'touchend') lastTouchEnd = Date.now();
      cancelLongPress();
    }, { passive: true }));

  // Only use mousedown for genuine mouse (not synthetic post-touch events)
  ribbon.addEventListener('mousedown', () => {
    if (Date.now() - lastTouchEnd < 600) return; // skip synthetic
    startLongPress();
  });
  ['mouseup','mouseleave'].forEach(ev => ribbon.addEventListener(ev, cancelLongPress));

  // ── Tap: single = navigate to most recent; double = toggle a bookmark on the current page ──
  // 500ms window — generous enough for DuckDuckGo's slower click delivery
  ribbon.addEventListener('click', () => {
    if (longPressFired) { longPressFired = false; return; }
    if (tapTimer) {
      // Double-tap → bookmark the current page, or remove its bookmark if it already has one
      clearTimeout(tapTimer); tapTimer = null;
      toggleBookmark(ReaderState.getCurrent());
    } else {
      tapTimer = setTimeout(() => {
        tapTimer = null;
        const arr = load();
        const recent = getMostRecent(arr);
        if (recent) {
          ReaderState.goTo(recent.page, recent.page > ReaderState.getCurrent() ? 'next' : 'prev');
        } else {
          // No bookmarks — add one for current page
          addBookmark(ReaderState.getCurrent());
        }
      }, 500);
    }
  });

  ribbon.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(); }
  });

  refresh();
})();

// ══════════════════════════════════════════
// SHARE UTILITY — used by selection popup and highlights menu
// ══════════════════════════════════════════
(function () {
  const toast = document.getElementById('share-toast');
  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('visible');
    setTimeout(() => toast.classList.remove('visible'), 2800);
  }
  async function sharePassage(text) {
    const payload = {
      title: 'From \u201c' + chapterTitle + '\u201d by EARNLIGHT',
      text: text + '\n\n\u2014 From \u201c' + chapterTitle + '\u201d by EARNLIGHT\nhttps://www.mynoegenesis.com',
    };
    if (navigator.share) {
      try { await navigator.share(payload); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    const t = document.createElement('textarea');
    t.value = payload.text; t.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(t); t.focus(); t.select();
    try { const ok = document.execCommand('copy'); showToast(ok ? 'Passage copied to clipboard' : 'Could not copy'); }
    catch { showToast('Could not copy'); }
    document.body.removeChild(t);
  }
  // Exposed globally
  window.__sharePassage = sharePassage;
  window.__showToast    = showToast;
})();

// ══════════════════════════════════════════
// TEXT SEARCH — Search always fresh-searches; Prev/Next navigate; ✕ always clears
// ══════════════════════════════════════════
(function () {
  const input    = document.getElementById('search-input');
  const btn      = document.getElementById('search-btn');
  const clearBtn = document.getElementById('search-clear');
  const resultEl = document.getElementById('search-result');
  const navEl    = document.getElementById('search-nav');
  const countEl  = document.getElementById('search-count');
  const prevBtn  = document.getElementById('search-prev-btn');
  const nextBtn  = document.getElementById('search-next-btn');
  let matches = [], matchIndex = 0;

  function showClearBtn(visible) { clearBtn.classList.toggle('visible', visible); }

  function clearHighlights() {
    // While-loop: always query fresh so detached/nested marks can't slip through.
    // Each iteration removes exactly the FIRST mark found until none remain.
    let m;
    while ((m = document.querySelector('mark.search-highlight'))) {
      const parent = m.parentNode;
      if (!parent) { try { m.remove(); } catch(e) {} continue; }
      // Move mark's children before the mark (handles any nested content)
      while (m.firstChild) parent.insertBefore(m.firstChild, m);
      parent.removeChild(m);
    }
    // Merge any split text nodes left behind
    document.querySelectorAll('.page-body').forEach(b => { try { b.normalize(); } catch(e) {} });
  }

  function clearSearch() {
    matches = []; matchIndex = 0;   // reset state FIRST so nothing can re-use stale matches
    clearHighlights();
    input.value = '';
    resultEl.textContent = ''; countEl.textContent = '';
    navEl.style.display = 'none';
    showClearBtn(false);
  }

  function highlightAll(query) {
    clearHighlights(); matches = [];
    const q = query.toLowerCase();
    document.querySelectorAll('.page-body').forEach(body => {
      const pageEl    = body.closest('.page');
      const pageIndex = parseInt(pageEl.getAttribute('data-page'), 10);
      // Filter: never walk into an existing mark (prevents nesting)
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          let p = node.parentNode;
          while (p && p !== body) {
            if (p.nodeName === 'MARK') return NodeFilter.FILTER_REJECT;
            p = p.parentNode;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = []; let n;
      while ((n = walker.nextNode())) nodes.push(n);
      nodes.forEach(tn => {
        const text = tn.textContent, lower = text.toLowerCase();
        if (!lower.includes(q)) return;
        const frag = document.createDocumentFragment();
        let pos = 0, idx;
        while ((idx = lower.indexOf(q, pos)) !== -1) {
          if (idx > pos) frag.appendChild(document.createTextNode(text.slice(pos, idx)));
          const mark = document.createElement('mark');
          mark.className = 'search-highlight';
          mark.textContent = text.slice(idx, idx + q.length);
          frag.appendChild(mark);
          matches.push({ el: mark, pageIndex });
          pos = idx + q.length;
        }
        if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
        tn.parentNode.replaceChild(frag, tn);
      });
    });
  }

  function goToMatch(idx) {
    if (!matches.length) return;
    matchIndex = (idx + matches.length) % matches.length;
    countEl.textContent = (matchIndex + 1) + ' of ' + matches.length;
    matches.forEach(m => { if (m.el.isConnected) m.el.classList.remove('current'); });
    const cur = matches[matchIndex];
    // Guard: if this mark was removed by a clearSearch during animation, do nothing
    if (!cur.el.isConnected) return;
    cur.el.classList.add('current');
    const pi = cur.pageIndex;
    if (pi !== ReaderState.getCurrent()) {
      ReaderState.goTo(pi, pi > ReaderState.getCurrent() ? 'next' : 'prev');
      setTimeout(() => { if (cur.el.isConnected) cur.el.scrollIntoView({ block: 'center' }); }, 560);
    } else {
      cur.el.scrollIntoView({ block: 'center' });
    }
  }

  // Search button always does a FRESH search — no "same term → advance" logic
  function doSearch() {
    const query = input.value.trim();
    if (!query) { clearSearch(); return; }
    clearHighlights(); matches = []; matchIndex = 0;
    navEl.style.display = 'none'; countEl.textContent = ''; resultEl.textContent = '';
    addRecent(query);
    highlightAll(query);
    showClearBtn(true);
    if (!matches.length) { resultEl.textContent = 'Not found'; return; }
    resultEl.textContent = matches.length + (matches.length === 1 ? ' result' : ' results');
    navEl.style.display = 'flex';
    goToMatch(0);
  }

  btn.addEventListener('click', doSearch);
  clearBtn.addEventListener('click', clearSearch);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
  // Show/hide clear button whenever input content changes
  input.addEventListener('input', () => {
    showClearBtn(!!input.value);
    if (!input.value) { clearHighlights(); matches = []; matchIndex = 0; resultEl.textContent = ''; countEl.textContent = ''; navEl.style.display = 'none'; }
  });
  nextBtn.addEventListener('click', () => goToMatch(matchIndex + 1));
  prevBtn.addEventListener('click', () => goToMatch(matchIndex - 1));

  // Previous searches
  const RECENT_KEY = 'noegenesis-recent-searches';
  const recentBtn  = document.getElementById('recent-btn');
  const recentMenu = document.getElementById('recent-menu');
  function getRecent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } }
  function saveRecent(list) { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); }
  function addRecent(q) {
    let list = getRecent().filter(item => item.toLowerCase() !== q.toLowerCase());
    list.unshift(q); saveRecent(list.slice(0, 10));
  }
  function renderRecent() {
    const list = getRecent(); recentMenu.innerHTML = '';
    if (!list.length) { recentMenu.innerHTML = '<div class="recent-empty">No previous searches</div>'; return; }
    const title = document.createElement('div'); title.className = 'recent-title'; title.textContent = 'Previous Searches';
    recentMenu.appendChild(title);
    list.forEach(q => {
      const item = document.createElement('div'); item.className = 'recent-item';
      const term = document.createElement('span'); term.className = 'term'; term.textContent = q;
      const rm   = document.createElement('span'); rm.className = 'remove'; rm.textContent = '✕';
      item.appendChild(term); item.appendChild(rm);
      term.addEventListener('click', () => { input.value = q; recentMenu.classList.remove('open'); doSearch(); });
      rm.addEventListener('click', e => { e.stopPropagation(); saveRecent(getRecent().filter(x => x !== q)); renderRecent(); });
      recentMenu.appendChild(item);
    });
    const clear = document.createElement('button');
    clear.className = 'recent-clear'; clear.textContent = 'Clear history';
    clear.addEventListener('click', () => { localStorage.removeItem(RECENT_KEY); renderRecent(); });
    recentMenu.appendChild(clear);
  }
  recentBtn.addEventListener('click', e => {
    e.stopPropagation();
    const willOpen = !recentMenu.classList.contains('open');
    if (willOpen) renderRecent();
    recentMenu.classList.toggle('open', willOpen);
  });
  document.addEventListener('click', e => {
    if (!recentMenu.contains(e.target) && e.target !== recentBtn) recentMenu.classList.remove('open');
  });
})();

// ══════════════════════════════════════════
// DEFINITION LOOKUP
// ══════════════════════════════════════════
(function () {
  const bubble  = document.getElementById('definition-bubble');
  const defWord = document.getElementById('def-word');
  const defType = document.getElementById('def-type');
  const defText = document.getElementById('def-text');
  const defLoad = document.getElementById('def-loading');
  let longPressTimer = null, lastWord = '';

  function cleanWord(w) { return w.replace(/[^a-zA-Z'-]/g, '').toLowerCase(); }
  function getSelectedWord() {
    const sel = window.getSelection();
    if (sel && sel.toString().trim()) return cleanWord(sel.toString().trim().split(/\s+/)[0]);
    return null;
  }
  function showBubble(x, y) {
    bubble.style.display = 'block';
    const bw = 260; let left = x - bw / 2;
    if (left < 8) left = 8;
    if (left + bw > window.innerWidth - 8) left = window.innerWidth - bw - 8;
    bubble.style.left = left + 'px';
    requestAnimationFrame(() => { bubble.style.top = (y - bubble.offsetHeight - 16) + 'px'; });
  }
  function hideBubble() { bubble.style.display = 'none'; lastWord = ''; }

  async function lookupWord(word, x, y) {
    if (!word || word === lastWord) return;
    lastWord = word;
    defWord.textContent = word; defType.textContent = ''; defText.textContent = '';
    defLoad.style.display = 'block'; bubble.style.display = 'block'; showBubble(x, y);
    try {
      const res  = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word));
      const data = await res.json();
      defLoad.style.display = 'none';
      if (!Array.isArray(data) || !data[0]) { defText.textContent = 'No definition found.'; showBubble(x, y); return; }
      const m = data[0].meanings[0];
      defWord.textContent = data[0].word; defType.textContent = m.partOfSpeech; defText.textContent = m.definitions[0].definition;
      showBubble(x, y);
    } catch { defLoad.style.display = 'none'; defText.textContent = 'Could not fetch definition.'; showBubble(x, y); }
  }

  document.getElementById('book').addEventListener('contextmenu', e => {
    const word = getSelectedWord(); if (!word) return; e.preventDefault(); lookupWord(word, e.clientX, e.clientY);
  });
  // On mobile, long-press natively selects the word and onSelect() shows the highlight popup.
  // No custom long-press timer needed here — it would compete with that flow.
  document.addEventListener('click', e => { if (!bubble.contains(e.target)) hideBubble(); });
  document.addEventListener('touchend', e => {
    if (!bubble.contains(e.target) && !document.getElementById('book').contains(e.target)) hideBubble();
  }, { passive: true });
})();
