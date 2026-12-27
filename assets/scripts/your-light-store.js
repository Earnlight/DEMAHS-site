// Keep an independent copy so a reader can clear a highlight without losing a page.
export const bookKey = 'demahs.reader.your-light.v1';
export const annotationsKey = 'demahs.reader.annotations.v1';

function validPassage(item) {
  return typeof item?.file === 'string' && /^[a-z0-9-]+\.html$/.test(item.file) && typeof item.title === 'string'
    && Number.isSafeInteger(item.anchor?.block) && item.anchor.block >= 0
    && typeof item.anchor.quote === 'string' && item.anchor.quote.trim();
}

export function readBook() {
  const book = JSON.parse(localStorage.getItem(bookKey) ?? '[]');
  if (!Array.isArray(book) || !book.every(item => item?.kind === 'note'
    ? typeof item.id === 'string' && typeof item.note === 'string'
    : validPassage(item))) {
    throw new Error('Unable to read the anthology.');
  }
  return book;
}

export function readHighlights() {
  const highlights = JSON.parse(localStorage.getItem(annotationsKey))?.highlights;
  return Array.isArray(highlights) ? highlights.filter(validPassage) : [];
}

export function samePassage(a, b) {
  if (a.kind === 'note' || b.kind === 'note') return a.kind === b.kind && a.id === b.id;
  return a.file === b.file && a.anchor.block === b.anchor.block
    && (a.anchor.start ?? 0) === (b.anchor.start ?? 0)
    && a.anchor.quote.trim() === b.anchor.quote.trim();
}

export function addPassage({file, title, anchor}) {
  const item = {file, title, anchor, createdAt:Date.now()};
  if (!validPassage(item)) throw new Error('Invalid passage.');
  const book = readBook();
  if (book.some(page => samePassage(page, item))) return false;
  book.push(item);
  localStorage.setItem(bookKey, JSON.stringify(book));
  return true;
}

export function removePassage(item) {
  const book = readBook().filter(page => !samePassage(page, item));
  localStorage.setItem(bookKey, JSON.stringify(book));
}

export function sourceLink({file, anchor}) {
  const offset = Number.isSafeInteger(anchor.start) && anchor.start > 0 ? '-char-' + anchor.start : '';
  return file + '#dem-block-' + anchor.block + offset;
}

// Render the manuscript's emphasis markers without interpreting HTML in saved selections.
export function showPassage(element, quote) {
  element.replaceChildren();
  for (const [i, part] of quote.split(/\*\*([^\n*]+)\*\*/g).entries()) {
    if (i % 2 === 0) element.append(part);
    else {
      const emphasis = document.createElement('strong');
      emphasis.textContent = part;
      element.append(emphasis);
    }
  }
}

export function movePassage(item, direction) {
  const book = readBook();
  const from = book.findIndex(page => samePassage(page, item));
  const to = from + direction;
  if (from < 0 || !book[to]) return;
  [book[from], book[to]] = [book[to], book[from]];
  localStorage.setItem(bookKey, JSON.stringify(book));
}
