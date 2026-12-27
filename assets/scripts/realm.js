/* Shared navigation, search and Library welcome guide. */
(() => {
  'use strict';
  const root = document.documentElement;
  const body = document.body;
  const mount = document.getElementById('realm-navigation');
  if (!mount) return;
  const brandReturnsToLibrary = body.matches('.realm-manuscript, .realm-light');

  const icons = {
    crown: '<svg class="realm-crown" viewBox="0 0 56 46" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M7 34 3 12l14 11L28 4l11 19 14-11-4 22Z"/><path d="m8 30 41 0M10 36h36v5H10ZM8 26l11 4 9-17 9 17 12-4M15 27l-1-9m28 9 1-9"/><path d="m28 0 1.8 3.5L33 5l-3.2 1.5L28 10l-1.8-3.5L23 5l3.2-1.5Z" fill="currentColor"/><circle cx="3" cy="11" r="2"/><circle cx="53" cy="11" r="2"/><circle cx="17" cy="19" r="1.7"/><circle cx="39" cy="19" r="1.7"/><path d="m14 38 2-2 2 2-2 2Zm12 0 2-2 2 2-2 2Zm12 0 2-2 2 2-2 2Z" fill="currentColor"/></g></svg>',
    chevron: '<svg class="realm-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>',
    search: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="11.5" cy="11.5" r="8"/><path d="m17.5 17.5 7 7"/></svg>',
    menu: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 7h20M4 14h20M4 21h20"/></svg>',
    close: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="m7 7 14 14M21 7 7 21"/></svg>',
  };
  const parts = [
    ['Foundations', 'foundations'], ['The Person', 'the-person'], ['Knowledge', 'knowledge'],
    ['Expression', 'expression'], ['Character', 'character'], ['Power & Order', 'power-order'], ['Destiny', 'destiny'],
  ];
  const links = parts.map(([title, id]) => `<a href="library.html#${id}">${title.replace('&', '&amp;')}</a>`).join('');
  mount.innerHTML = `<a class="realm-skip" href="#main-content">Skip to content</a>
    <header class="realm-header">
      <a class="realm-brand" href="${brandReturnsToLibrary ? 'library.html' : 'index.html'}" aria-label="DEMAHS ${brandReturnsToLibrary ? 'Library' : 'home'}">${icons.crown}<span>DEMAHS</span></a>
      <nav class="realm-menu" id="realm-menu" aria-label="Main navigation">
        <details class="realm-dropdown"><summary>Library ${icons.chevron}</summary><div class="realm-dropdown-panel"><a href="library.html">The complete library</a><a href="introduction.html">Introduction</a><a href="advice.html">Advice</a><a href="library.html#library-search">Search every chapter</a></div></details>
        <details class="realm-dropdown"><summary>Explore ${icons.chevron}</summary><div class="realm-dropdown-panel">${links}</div></details>
        <details class="realm-dropdown"><summary>About ${icons.chevron}</summary><div class="realm-dropdown-panel"><a href="index.html#about">About This Work</a><a href="foreword.html">Foreword</a><a href="authors-notes.html">Author's Notes</a></div></details>
        <a class="realm-nav-link" href="library.html#updates">News</a>
        <a class="realm-nav-link" href="library.html#connect">Connect</a>
      </nav>
      <div class="realm-header-actions">
        <button type="button" class="realm-icon-button" id="realm-search-open" aria-label="Search the library">${icons.search}</button>
        <a class="realm-enter" href="introduction.html">Enter the Light <span aria-hidden="true">✧</span></a>
        <button type="button" class="realm-icon-button realm-menu-toggle" id="realm-menu-toggle" aria-label="Open navigation" aria-expanded="false" aria-controls="realm-menu">${icons.menu}</button>
      </div>
    </header>`;

  const menu = document.getElementById('realm-menu');
  const menuButton = document.getElementById('realm-menu-toggle');
  function closeMenu(returnFocus = false) {
    menu.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
    menuButton.innerHTML = icons.menu;
    menu.querySelectorAll('details[open]').forEach(details => { details.open = false; });
    if (returnFocus) menuButton.focus();
  }
  menuButton.addEventListener('click', () => {
    if (menu.classList.contains('is-open')) { closeMenu(); return; }
    menu.classList.add('is-open');
    menuButton.setAttribute('aria-expanded', 'true');
    menuButton.setAttribute('aria-label', 'Close navigation');
    menuButton.innerHTML = icons.close;
  });
  menu.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  const dropdowns = [...menu.querySelectorAll('details')];
  dropdowns.forEach(details => {
    details.addEventListener('toggle', () => {
      if (details.open) dropdowns.forEach(other => { if (other !== details) other.open = false; });
    });
  });
  document.addEventListener('click', event => {
    // The toggle replaces its SVG, so its original target may be detached by now.
    if (!event.composedPath().includes(mount)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = menu.querySelector('details[open]');
    if (open) { open.open = false; open.querySelector('summary').focus(); }
    else if (menu.classList.contains('is-open')) closeMenu(true);
  });
  matchMedia('(min-width: 961px)').addEventListener('change', () => closeMenu());
  let scrolled = false;
  const updateHeader = () => {
    const next = window.scrollY > 35;
    if (next !== scrolled) { body.classList.toggle('realm-scrolled', next); scrolled = next; }
  };
  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();

  if (body.classList.contains('realm-reader') || body.classList.contains('realm-manuscript')) {
    const footer = document.createElement('footer');
    footer.id = 'realm-footer';
    footer.innerHTML = '<nav aria-label="Footer navigation"><a href="library.html">Library</a><a href="index.html#about">About This Work</a><a href="library.html#connect">Connect</a><a href="feed.xml">RSS</a></nav><p>The DEMAHS &nbsp;·&nbsp; EARNLIGHT &nbsp;·&nbsp; All rights reserved</p>';
    body.appendChild(footer);
  }

  // Frontmatter gets the same adjustable reading size as the chapter readers.
  if (body.classList.contains('realm-manuscript')) {
    const manuscript = document.querySelector('.manuscript-wrap');
    const tools = document.createElement('div');
    tools.className = 'realm-manuscript-tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Reading text size');
    tools.innerHTML = '<button type="button" aria-label="Decrease text size">A−</button><span aria-live="polite">100%</span><button type="button" aria-label="Increase text size">A+</button>';
    manuscript.before(tools);
    const steps = [.9, 1, 1.1, 1.2, 1.35];
    let scale = 1;
    try { const saved = Number(localStorage.getItem('demahs-manuscript-scale')); if (steps.includes(saved)) scale = saved; } catch (_) {}
    const buttons = tools.querySelectorAll('button');
    function updateSize() {
      root.style.setProperty('--manuscript-scale', scale);
      tools.querySelector('span').textContent = `${Math.round(scale * 100)}%`;
      buttons[0].disabled = scale === steps[0];
      buttons[1].disabled = scale === steps[steps.length - 1];
      try { localStorage.setItem('demahs-manuscript-scale', String(scale)); } catch (_) {}
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      scale = steps[Math.min(steps.length - 1, Math.max(0, steps.indexOf(scale) + (i ? 1 : -1)))];
      updateSize();
    }));
    updateSize();
  }

  // Search the real chapter source on demand. No generated index to become stale.
  const dialog = document.createElement('dialog');
  dialog.className = 'realm-search-dialog';
  dialog.id = 'realm-search-dialog';
  dialog.setAttribute('aria-labelledby', 'realm-search-title');
  dialog.innerHTML = `<div class="realm-search-head"><h2 id="realm-search-title">Search the library</h2><button class="realm-icon-button" type="button" aria-label="Close search">${icons.close}</button></div>
    <form class="realm-search-form" role="search"><label class="realm-sr-only" for="realm-search-input">Search every chapter</label><input id="realm-search-input" name="q" type="search" placeholder="A chapter title or passage…" autocomplete="off"><button type="submit">Search</button></form>
    <p class="realm-search-status" role="status" aria-live="polite">Search chapter titles and passages.</p><div class="realm-search-results"></div>
    <div class="realm-search-pager" hidden><button type="button" data-direction="-1">← Previous</button><span></span><button type="button" data-direction="1">Next →</button></div>`;
  body.appendChild(dialog);
  const opener = document.getElementById('realm-search-open');
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('.realm-search-status');
  const results = dialog.querySelector('.realm-search-results');
  const pager = dialog.querySelector('.realm-search-pager');
  opener.addEventListener('click', () => {
    closeMenu();
    if (!dialog.showModal) { location.href = 'library.html#library-search'; return; }
    dialog.showModal();
    input.focus();
  });
  dialog.querySelector('[aria-label="Close search"]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    // A search input can otherwise consume the first Escape to clear its value.
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => opener.focus());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });

  let cataloguePromise, indexPromise;
  function extractUnits(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const script of doc.querySelectorAll('script:not([src])')) {
      const match = script.textContent.match(/const CHAPTER_TEXT\s*=\s*`([\s\S]*?)`\s*;/);
      if (!match) continue;
      if (!match[1].trim()) break;
      return match[1].trim().split(/\n{2,}/).map(text => ({ page: null, text: text.replace(/\s+/g, ' ').trim() })).filter(unit => unit.text);
    }
    const pages = [...doc.querySelectorAll('.page[data-page]')];
    if (pages.length) return pages.filter(page => Number(page.dataset.page) > 0).map(page => ({ page: Number(page.dataset.page), text: (page.querySelector('.page-body') || page).textContent.replace(/\s+/g, ' ').trim() }));
    const manuscript = doc.querySelector('.manuscript');
    return manuscript ? [{ page: null, text: manuscript.textContent.replace(/\s+/g, ' ').trim() }] : [];
  }
  function getCatalogue() {
    if (!cataloguePromise) cataloguePromise = (async () => {
      let library = document;
      if (!body.classList.contains('realm-library')) {
        const response = await fetch('library.html', {cache:'no-cache'});
        if (!response.ok) throw new Error('Library could not be loaded.');
        library = new DOMParser().parseFromString(await response.text(), 'text/html');
      }
      return [...library.querySelectorAll('.book-btn:not([href="your-light.html"])')].map(link => ({
        file:link.getAttribute('href'),
        title:link.querySelector('.btn-title').textContent.trim(),
        chapter:!!link.closest('.library-section')
      }));
    })().catch(error => { cataloguePromise = null; throw error; });
    return cataloguePromise;
  }

  function getIndex(books) {
    if (!indexPromise) indexPromise = Promise.all(books.map(async book => {
      try {
        const response = await fetch(book.file, {cache:'no-cache'});
        if (!response.ok) return null;
        return extractUnits(await response.text()).map(unit => ({...unit, ...book}));
      } catch (_) {
        return null;
      }
    })).then(records => ({
      units:records.filter(Boolean).flat(),
      unavailable:records.filter(record => record === null).length
    }));
    return indexPromise;
  }

  function titleKey(value) {
    return value.toLocaleLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  }

  function searchTitles(books, query) {
    const needle = titleKey(query);
    const ranked = books.map(book => {
      const title = titleKey(book.title);
      const rank = title === needle ? 0 : title.startsWith(needle) ? 1 : 2;
      return {book, rank, title};
    });
    return ranked.filter(hit => hit.title.includes(needle))
      .sort((a, b) => a.rank - b.rank)
      .map(({book}) => ({...book, kind:'title'}));
  }

  let titles = [], passages = [], query = '', pageNumber = 0, generation = 0, timer;
  let indexing = false, unavailable = 0;
  const perPage = 6;

  function renderResults() {
    const focused = results.contains(document.activeElement) ? document.activeElement : null;
    results.replaceChildren();
    const matches = [...titles, ...passages];
    const start = pageNumber * perPage;
    let lastKind = '';
    let returnFocus;
    for (const unit of matches.slice(start, start + perPage)) {
      if (unit.kind !== lastKind) {
        const heading = document.createElement('h3');
        heading.textContent = unit.kind === 'title' ? 'Matching titles' : 'Matching passages';
        results.append(heading);
        lastKind = unit.kind;
      }
      const link = document.createElement('a');
      link.dataset.resultKind = unit.kind;
      const title = document.createElement('strong');
      const detail = document.createElement('p');
      if (unit.kind === 'title') {
        link.href = unit.file;
        title.textContent = unit.title;
        detail.textContent = unit.chapter ? 'Open full chapter →' : 'Open page →';
      } else {
        link.href = unit.file + (unit.page ? `?page=${unit.page}` : '');
        title.textContent = unit.title + (unit.page ? ` · Page ${unit.page}` : '');
        const at = unit.text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
        const begin = Math.max(0, at - 65), end = Math.min(unit.text.length, at + query.length + 120);
        detail.textContent = (begin ? '…' : '') + unit.text.slice(begin, end) + (end < unit.text.length ? '…' : '');
      }
      link.append(title, detail);
      results.append(link);
      if (focused?.href === link.href && focused.dataset.resultKind === unit.kind) returnFocus = link;
    }
    returnFocus?.focus({preventScroll:true});
    const count = matches.length;
    const titleCount = `${titles.length} ${titles.length === 1 ? 'title' : 'titles'}`;
    const passageCount = `${passages.length} ${passages.length === 1 ? 'passage' : 'passages'}`;
    status.textContent = indexing ? `${titleCount} found · Looking for passages…`
      : `${titleCount} and ${passageCount} found${unavailable ? ` · Text unavailable for ${unavailable} ${unavailable === 1 ? 'page' : 'pages'}` : ''}.`;
    pager.hidden = count <= perPage;
    pager.querySelector('span').textContent = `Page ${pageNumber + 1} of ${Math.max(1, Math.ceil(count / perPage))}`;
    pager.querySelector('[data-direction="-1"]').disabled = pageNumber === 0;
    pager.querySelector('[data-direction="1"]').disabled = start + perPage >= count;
  }

  async function search() {
    const current = ++generation;
    query = input.value.trim();
    titles = [];
    passages = [];
    pageNumber = 0;
    unavailable = 0;
    indexing = false;
    results.replaceChildren();
    pager.hidden = true;
    if (query.length < 2) {
      status.textContent = 'Enter at least two characters to explore the library.';
      return;
    }
    status.textContent = 'Looking through the library…';
    try {
      const books = await getCatalogue();
      if (current !== generation) return;
      titles = searchTitles(books, query);
      indexing = true;
      renderResults();
      const index = await getIndex(books);
      if (current !== generation) return;
      const needle = query.toLocaleLowerCase();
      passages = index.units.filter(unit => unit.text.toLocaleLowerCase().includes(needle))
        .map(unit => ({...unit, kind:'passage'}));
      unavailable = index.unavailable;
      indexing = false;
      renderResults();
    } catch (_) {
      if (current === generation) status.textContent = 'The library could not be reached. Please try again when connected.';
    }
  }
  input.addEventListener('input', () => { ++generation; clearTimeout(timer); timer = setTimeout(search, 220); });
  dialog.querySelector('form').addEventListener('submit', event => { event.preventDefault(); clearTimeout(timer); search(); });
  pager.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    pageNumber += Number(button.dataset.direction);
    renderResults();
    dialog.scrollTop = 0;
  }));

  // Deep links from the header and URL search are also supported by the original search.
  if (body.classList.contains('realm-library')) {
    const query = new URLSearchParams(location.search).get('q');
    if (query) {
      const libraryInput = document.getElementById('ls-input');
      libraryInput.value = query;
      libraryInput.dispatchEvent(new Event('input', { bubbles: true }));
      libraryInput.scrollIntoView({block:'center'});
    }
  }

  function showWelcomeGuide() {
    const seenKey = 'demahs.welcome.seen';
    const visitsKey = 'demahs.library.visits';
    const guide = document.createElement('dialog');
    if (!guide.showModal) return;

    const stores = [];
    // Session storage covers browsers that allow it but block persistent storage.
    for (const name of ['localStorage', 'sessionStorage']) {
      try {
        const candidate = window[name];
        if (candidate.getItem(seenKey)) return;
        stores.push(candidate);
      } catch (_) {}
    }
    let storage;
    for (const candidate of stores) {
      try {
        const visits = (Number(candidate.getItem(visitsKey)) || 0) + 1;
        candidate.setItem(visitsKey, String(visits));
        if (visits < 3) return;
        storage = candidate;
        break;
      } catch (_) {}
    }
    if (!storage) return;
    const library = {
      label: 'Library', title: 'Find your next chapter', tips: [
        ['Search by title or passage', 'Use the magnifying glass in the site header. Choose <strong>Open full chapter</strong> from a title result.'],
        ['Start where you’re curious', 'Browse the Library by subject or begin with the Introduction. <strong>Continue Reading</strong> takes you back to your place.'],
        ['Take the writing with you', 'Find <strong>Download library</strong> at the bottom of the Library, or <strong>Download chapter</strong> in the reader menu.']
      ]
    };
    const reader = {
      label: 'E-reader', title: 'Read the way you like', tips: [
        ['Set up the page', 'In <strong>Reader settings</strong>, adjust type, choose Pages or Continuous scroll, or switch between Sepia and Dark. Try fullscreen for focused reading.'],
        ['Find your place again', 'Tap the top-right bookmark. Reopen it from <strong>Bookmarks</strong> in the left menu, or use <strong>Search chapters</strong> to find a phrase.'],
        ['Mark a passage or add a note', 'Select text and choose <strong>Highlight</strong> or <strong>Note</strong>. Tap an entry under Highlights to jump back to it.'],
        ['Look up a word as you read', 'Select a word and choose <strong>Define</strong>. Keep it in <strong>Saved definitions</strong>.']
      ]
    };
    const anthology = {
      label: 'Your Light', title: 'Keep what speaks to you', tips: [
        ['Collect words and passages', 'Select text in a chapter and choose <strong>Your Light</strong> to add it to your anthology.'],
        ['Write beside what you save', 'Open <strong>Your Light</strong> from the Library to see passages beside your notes. Use History to find an entry or <strong>Write a note</strong> for a thought of your own.'],
        ['Keep a copy of your book', 'Under <strong>Share</strong>, choose Save book or Email book. Your working collection is saved in this browser.']
      ]
    };
    const gems = {
      label: 'Daily Gems', title: 'A passage for each day', tips: [
        ['Read the Daily Gem', 'Find a passage near the top of the Library. Follow its chapter link to read it in context.'],
        ['Go back eleven days', 'Open <strong>Previous Daily Gems</strong> and choose a date to revisit an earlier passage.'],
        ['Give a gem a place in your book', 'Choose <strong>Save to Your Light</strong>, then add your own reflection alongside the passage.']
      ]
    };
    const steps = [library, reader, anthology, gems];

    guide.id = 'realm-welcome-guide';
    guide.className = 'realm-guide';
    guide.setAttribute('aria-labelledby', 'realm-guide-title');
    guide.innerHTML = `<div class="realm-guide-frame">
      <div class="realm-guide-body">
        <aside class="realm-guide-side">
          <div class="realm-guide-art" aria-hidden="true">${icons.crown}</div>
          <nav class="realm-guide-topics" aria-label="Guide topics">
            ${steps.map(({label}) => `<button type="button">${label}</button>`).join('')}
          </nav>
        </aside>
        <section class="realm-guide-page" aria-labelledby="realm-guide-heading">
          <h2 id="realm-guide-title" tabindex="-1" autofocus>A guide to DEMAHS</h2>
          <h3 id="realm-guide-heading" tabindex="-1"></h3>
          <div class="realm-guide-rule" aria-hidden="true">✦</div>
          <dl class="realm-guide-tips"></dl>
        </section>
      </div>
      <div class="realm-guide-footer">
        <span class="realm-guide-progress"></span>
        <div class="realm-guide-actions">
          <button class="realm-guide-back" type="button">Skip guide</button>
          <button class="realm-guide-next" type="button"><span>Continue</span><span aria-hidden="true">→</span></button>
        </div>
      </div>
    </div>
    <button class="realm-guide-close" type="button" aria-label="Close guide">${icons.close}</button>`;

    const topics = [...guide.querySelectorAll('.realm-guide-topics button')];
    const pane = guide.querySelector('.realm-guide-body');
    const heading = guide.querySelector('#realm-guide-heading');
    const tips = guide.querySelector('.realm-guide-tips');
    const progress = guide.querySelector('.realm-guide-progress');
    const back = guide.querySelector('.realm-guide-back');
    const next = guide.querySelector('.realm-guide-next');
    const nextLabel = next.querySelector('span');
    let step = 0;
    function showStep(index, moveFocus = true) {
      step = index;
      const content = steps[step];
      heading.textContent = content.title;
      tips.innerHTML = content.tips.map(([title, text]) => `<div><dt>${title}</dt><dd>${text}</dd></div>`).join('');
      topics.forEach((button, i) => {
        if (i === step) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      progress.textContent = `${step + 1} of ${steps.length}`;
      back.textContent = step === 0 ? 'Skip guide' : 'Back';
      nextLabel.textContent = step === steps.length - 1 ? 'Start exploring' : 'Continue';
      if (moveFocus) {
        heading.focus({preventScroll: true});
        pane.scrollTop = 0;
        if (heading.getBoundingClientRect().bottom > pane.getBoundingClientRect().bottom) {
          heading.scrollIntoView({block: 'start'});
        }
      }
    }

    topics.forEach((button, i) => button.addEventListener('click', () => showStep(i)));
    back.addEventListener('click', () => step === 0 ? guide.close() : showStep(step - 1));
    next.addEventListener('click', () => step === steps.length - 1 ? guide.close() : showStep(step + 1));
    const closeGuide = () => guide.close();
    guide.querySelector('.realm-guide-close').addEventListener('click', closeGuide);
    window.addEventListener('pagehide', closeGuide, {once: true});
    guide.addEventListener('close', () => {
      window.removeEventListener('pagehide', closeGuide);
      guide.remove();
      document.getElementById('main-content').focus({preventScroll: true});
    });

    showStep(0, false);
    function openGuide() {
      body.append(guide);
      guide.showModal();
      guide.querySelector('#realm-guide-title').focus({preventScroll: true});
      try { storage.setItem(seenKey, '1'); }
      catch (_) { try { sessionStorage.setItem(seenKey, '1'); } catch (_) {} }
    }
    // Let the initial fragment navigation settle before moving focus into the dialog.
    if (document.readyState === 'complete') openGuide();
    else window.addEventListener('pageshow', openGuide, {once: true});
  }
  if (body.classList.contains('realm-library')) {
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') showWelcomeGuide();
    window.addEventListener('pageshow', event => {
      if (event.persisted) showWelcomeGuide();
    });
  }

  // Keep the offline collection off the foreground page's critical path.
  if ('serviceWorker' in navigator) {
    const register = () => navigator.serviceWorker.register('/service-worker.js').catch(() => {});
    const schedule = () => {
      if ('requestIdleCallback' in window) requestIdleCallback(register, {timeout: 3000});
      else setTimeout(register, 1000);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, {once: true});
  }
})();
