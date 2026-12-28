import { chapterText } from './chapter-text.js';
import { addPassage, bookKey, readBook, samePassage, showPassage, sourceLink } from './your-light-store.js';

const section = document.querySelector('#daily-expression');
const chapters = [...document.querySelectorAll('.library-section .book-btn')].map(link => ({
  file: link.getAttribute('href'),
  title: link.querySelector('.btn-title').textContent.trim()
}));
const advice = chapters.find(chapter => chapter.file === 'advice.html');
const rotationKey = 'demahs.library.expression.v1';
const archiveKey = 'demahs.library.gems.v1';
const dayMs = 86400000;
const archiveDays = 11;
const previewWordLimit = 60;
const now = new Date();
// Use a local calendar date, then count in UTC to avoid daylight-saving gaps.
const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs;
const dateFormat = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const loadedChapters = new Map();

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  catch { return {}; }
}

function saveRotation(next) {
  try { localStorage.setItem(rotationKey, JSON.stringify(next)); }
  catch { history.replaceState({...history.state, expression:next}, ''); }
}

function chapterForDay(day) {
  return chapters[((day % chapters.length) + chapters.length) % chapters.length];
}

function passages(chapter) {
  if (!loadedChapters.has(chapter.file)) {
    loadedChapters.set(chapter.file, chapterText(chapter).then(({paragraphs}) => paragraphs).catch(() => {
      loadedChapters.delete(chapter.file);
      return [];
    }));
  }
  return loadedChapters.get(chapter.file);
}

async function chooseToday() {
  const state = history.state?.expression || readStorage(rotationKey);
  const cursor = Number.isSafeInteger(state.next) ? state.next : today;
  const offsets = {...state.offsets};
  // Advance through the Library on refresh. Advice can supply a passage
  // while other chapters are still awaiting their text.
  const lastPublished = chapters.find(chapter => chapter.file === state.available);
  for (const chapter of new Set([chapterForDay(cursor), lastPublished, advice])) {
    if (!chapter) continue;
    const blocks = await passages(chapter);
    const start = Number.isSafeInteger(offsets[chapter.file]) ? offsets[chapter.file] : today;
    for (let i = 0; i < blocks.length; i++) {
      const index = (start + i) % blocks.length;
      const anchor = blocks[index];
      if (anchor.quote === state.last) continue;
      offsets[chapter.file] = index + 1;
      saveRotation({next:cursor + 1, offsets, last:anchor.quote,
        available:blocks.length > 1 ? chapter.file : state.available});
      return {...chapter, anchor};
    }
  }
  saveRotation({...state, next:cursor + 1});
}

function rememberGem(day, passage) {
  const archive = readStorage(archiveKey);
  archive[day] = passage;
  for (const date of Object.keys(archive)) {
    if (!Number.isInteger(Number(date)) || Number(date) < today - archiveDays || Number(date) > today) {
      delete archive[date];
    }
  }
  try { localStorage.setItem(archiveKey, JSON.stringify(archive)); }
  catch { /* The dated selection is still available without storage. */ }
}

async function gemForDate(day) {
  const saved = readStorage(archiveKey)[day];
  const source = saved && chapters.find(chapter => chapter.file === saved.file);
  if (source && Number.isSafeInteger(saved.anchor?.block) && saved.anchor.block >= 0 &&
      typeof saved.anchor.quote === 'string' && saved.anchor.quote.trim()) {
    return {...source, anchor:saved.anchor};
  }
  // Dates before the archive was installed, or days when the Library was
  // closed, receive a date-based selection from the original chapter text.
  for (const chapter of new Set([chapterForDay(day), advice])) {
    if (!chapter) continue;
    const blocks = await passages(chapter);
    if (blocks.length) return {...chapter, anchor:blocks[((day % blocks.length) + blocks.length) % blocks.length]};
  }
}

async function randomGem(excludedQuote) {
  const candidates = [...chapters];
  while (candidates.length) {
    const index = Math.floor(Math.random() * candidates.length);
    const [chapter] = candidates.splice(index, 1);
    const blocks = (await passages(chapter)).filter(block => block.quote !== excludedQuote);
    if (blocks.length) {
      const anchor = blocks[Math.floor(Math.random() * blocks.length)];
      return {...chapter, anchor};
    }
  }
}

function showGemPreview(element, text) {
  showPassage(element, text);
  const lastWord = [...element.textContent.matchAll(/\S+/g)][previewWordLimit - 1];
  if (!lastWord) return;

  // Trim the rendered text so emphasis remains intact across the cutoff.
  let end = lastWord.index + lastWord[0].length;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (end <= node.length) {
      const range = document.createRange();
      range.selectNodeContents(element);
      range.setStart(node, end);
      range.deleteContents();
      element.append('…');
      return;
    }
    end -= node.length;
  }
}

const todayGem = await chooseToday() || await gemForDate(today);
if (todayGem) {
  const picker = section.querySelector('#gem-date');
  const time = section.querySelector('time');
  const collection = section.querySelector('.expression-collection');
  const quote = section.querySelector('blockquote');
  const quoteText = quote.querySelector('p');
  const gemLink = section.querySelector('.expression-source');
  const save = section.querySelector('.expression-save');
  const saved = section.querySelector('.expression-saved');
  const another = section.querySelector('.expression-another');
  const status = section.querySelector('.expression-status');
  let activeGem;
  let displayedDay = today;
  let requestId = 0;

  for (let offset = 0; offset <= archiveDays; offset++) {
    const day = today - offset;
    const date = dateFormat.format(day * dayMs);
    picker.add(new Option(offset === 0 ? 'Today · ' + date : date, String(day)));
  }
  const collectionOption = new Option('From the collection', '');
  collectionOption.hidden = true;
  collectionOption.disabled = true;

  function sync() {
    try { save.hidden = readBook().some(item => samePassage(item, activeGem)); }
    catch { save.hidden = false; }
    saved.hidden = !save.hidden;
  }

  function display(day, passage) {
    activeGem = passage;
    displayedDay = day;
    if (day === null) picker.add(collectionOption);
    else collectionOption.remove();
    picker.value = day ?? '';
    time.hidden = day === null;
    collection.hidden = day !== null;
    if (day !== null) {
      time.dateTime = new Date(day * dayMs).toISOString().slice(0, 10);
      time.textContent = dateFormat.format(day * dayMs);
    }
    showGemPreview(quoteText, passage.anchor.quote);
    quote.classList.toggle('expression-long', quoteText.textContent.length > 210);
    gemLink.href = sourceLink(passage);
    gemLink.title = 'Go to this gem in ' + passage.title;
    status.textContent = '';
    sync();
  }

  picker.addEventListener('change', async () => {
    const request = ++requestId;
    const day = Number(picker.value);
    status.textContent = 'Opening your selected gem…';
    const passage = day === today ? todayGem : await gemForDate(day);
    if (request !== requestId) return;
    if (!passage) {
      picker.value = displayedDay ?? '';
      status.textContent = 'This gem could not be loaded. Try again when connected.';
      return;
    }
    rememberGem(day, passage);
    display(day, passage);
  });

  another.addEventListener('click', async () => {
    const request = ++requestId;
    status.textContent = 'Finding another gem…';
    const passage = await randomGem(activeGem.anchor.quote);
    if (request !== requestId) return;
    if (!passage) {
      picker.value = displayedDay ?? '';
      status.textContent = 'No other gem is available right now.';
      return;
    }
    display(null, passage);
  });

  save.addEventListener('click', () => {
    try {
      addPassage(activeGem);
      sync();
      saved.focus({preventScroll:true});
      status.textContent = '';
    } catch {
      status.textContent = 'Unable to save this passage. Check browser storage and try again.';
    }
  });
  window.addEventListener('storage', event => { if (!event.key || event.key === bookKey) sync(); });
  window.addEventListener('pageshow', sync);
  rememberGem(today, todayGem);
  display(today, todayGem);
  section.hidden = false;
}
