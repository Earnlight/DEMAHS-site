import {
  addPassage, annotationsKey, bookKey, movePassage, readBook,
  removePassage, showPassage, sourceLink
} from './your-light-store.js';
import { deleteChapterNote, deleteHighlight, saveBookNote, saveChapterNote } from './your-light-notes.js';

const $ = selector => document.querySelector(selector);
const index = $('#light-list');
const status = $('#light-status');
const search = $('#history-search');
const filters = [...document.querySelectorAll('[data-filter]')];
const pages = $('#passage-pages');
const readingPage = $('.light-page');
const editor = $('#light-editor');
const input = $('#light-note');
const noteTitle = $('#light-note-title');
const sourceBase = $('link[rel=canonical]').href;
const share = $('#share-book');
const shareSummary = share.querySelector('summary');
const emailDialog = $('#book-email');
const attachment = $('#save-email-attachment');
const selectionKey = 'demahs.your-light.current';
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle:'medium'});

let collection = [];
let historyEntries = [];
let entries = new Map();
let selected;
let filter = 'all';
let editing;
let emailEntries = [];
let bookOptionsOpen = false;

function make(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function button(label, onClick, className) {
  const el = make('button', label, className);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

function entryKey(item) {
  if (item.kind === 'note') return JSON.stringify(['note', item.id]);
  // Keep the same passage identity as the anthology store.
  return JSON.stringify([item.file, item.anchor.block, item.anchor.start ?? 0, item.anchor.quote.trim()]);
}

function readerPassage(item) {
  return typeof item?.file === 'string' && /^[a-z0-9-]+\.html$/.test(item.file) &&
    typeof item.title === 'string' && Number.isSafeInteger(item.anchor?.block) &&
    item.anchor.block >= 0 && typeof item.anchor.quote === 'string' && item.anchor.quote.trim();
}

function validDate(value) {
  return Number.isFinite(value) && value > 0 && value <= 8.64e15 ? value : 0;
}

function mergeEntries(annotations) {
  const byPassage = new Map();
  const byHighlight = new Map();
  let order = 0;
  function register(item) {
    const key = entryKey(item);
    let entry = byPassage.get(key);
    if (!entry) {
      entry = {key, item, highlightIds:[], readerNotes:[], bookIndex:-1, date:0, order:0};
      byPassage.set(key, entry);
    }
    entry.date = Math.max(entry.date, validDate(item.createdAt));
    entry.order = order++;
    return entry;
  }

  const highlights = Array.isArray(annotations?.highlights) ? annotations.highlights : [];
  for (const item of highlights.filter(readerPassage)) {
    const entry = register(item);
    if (typeof item.id === 'string') {
      entry.highlightIds.push(item.id);
      byHighlight.set(item.file + '/' + item.id, entry);
    }
  }
  const notes = Array.isArray(annotations?.notes) ? annotations.notes : [];
  for (const note of notes) {
    if (typeof note?.text !== 'string' || !note.text.trim()) continue;
    const linked = byHighlight.get(note.file + '/' + note.highlightId);
    if (!linked && !readerPassage(note)) continue;
    const entry = linked || register(note);
    entry.readerNotes.push(note);
    entry.date = Math.max(entry.date, validDate(note.createdAt));
  }
  collection.forEach((item, i) => {
    const entry = register(item);
    entry.bookIndex = i;
    entry.bookNote = item.note;
  });
  return byPassage;
}

function rememberSelection(key) {
  try { sessionStorage.setItem(selectionKey, key); } catch { /* Per-tab state is optional. */ }
}

function lastSelection() {
  try { return sessionStorage.getItem(selectionKey); } catch { return null; }
}

function noteTexts(entry) {
  return [...new Set([entry.bookNote, ...entry.readerNotes.map(note => note.text)]
    .filter(text => typeof text === 'string' && text.trim()))];
}

function visibleEntries() {
  const query = search.value.trim().toLocaleLowerCase();
  const list = filter === 'book'
    ? collection.map(item => entries.get(entryKey(item)))
    : historyEntries;
  return list.filter(entry => {
    if (filter === 'highlights' && !entry.highlightIds.length) return false;
    if (filter === 'notes' && !noteTexts(entry).length) return false;
    if (!query) return true;
    return [entry.item.title, entry.item.anchor?.quote, ...noteTexts(entry)]
      .some(text => text?.toLocaleLowerCase().includes(query));
  });
}

function renderHistory(list = visibleEntries()) {
  const scrollTop = index.scrollTop;
  index.replaceChildren();
  for (const control of filters) control.setAttribute('aria-pressed', String(control.dataset.filter === filter));
  const messages = {
    all:'Your highlights and notes will appear here.',
    highlights:'Highlight text in the reader to see it here.',
    notes:'Write a note here or in a chapter to see it here.',
    book:'Open a passage and choose Add to my book to build your collection.'
  };
  $('#list-help').textContent = list.length
    ? list.length + (list.length === 1 ? ' entry' : ' entries')
    : search.value.trim() ? 'No entries match your search.' : messages[filter];

  for (const entry of list) {
    const row = make('li');
    const marker = make('span', '✧', 'index-marker');
    marker.setAttribute('aria-hidden', 'true');
    const label = make('span', '', 'index-label');
    const title = entry.item.title || 'Personal note';
    const excerpt = make('span', '', 'index-quote');
    const notes = noteTexts(entry);
    if ((filter === 'notes' || !entry.item.anchor) && notes.length) excerpt.textContent = notes[0];
    else showPassage(excerpt, entry.item.anchor.quote);
    const meta = [];
    if (entry.bookIndex >= 0 && filter !== 'book') meta.push('In my book');
    if (notes.length && entry.item.anchor && filter !== 'notes') meta.push(notes.length === 1 ? 'Has a note' : notes.length + ' notes');
    label.append(make('small', title), excerpt);
    if (meta.length) label.append(make('span', meta.join(' · '), 'index-meta'));
    const open = button('', () => select(entry.key, true), 'index-open');
    open.append(marker, label);
    if (entry.key === selected) open.setAttribute('aria-current', 'true');
    row.append(open);
    index.append(row);
  }
  index.scrollTop = scrollTop;
}

function select(key, focus = false) {
  selected = key;
  rememberSelection(key);
  renderHistory();
  renderEntry();
  if (focus) {
    readingPage.focus({preventScroll:true});
    const rect = readingPage.getBoundingClientRect();
    if (rect.top < 90 || rect.top > innerHeight / 2) readingPage.scrollIntoView({block:'start'});
  }
}

function change(action, message, key = selected) {
  try {
    action();
    refresh(key);
    status.textContent = message;
  } catch {
    status.textContent = 'Your change could not be saved. Check browser storage and try again.';
  }
}

function renderEntry() {
  const previousOptions = pages.querySelector('.book-options');
  if (previousOptions) bookOptionsOpen = previousOptions.open;
  pages.replaceChildren();
  const entry = entries.get(selected);
  $('#blank-page').hidden = !!entry;
  if (!entry) return;

  const {item, bookIndex} = entry;
  const article = make('article', '', 'is-current');
  const header = make('header', '', 'entry-heading');
  const title = make('h2', item.title || 'Personal note');
  header.append(title);
  if (entry.date) {
    const date = new Date(entry.date);
    const time = make('time', dateFormat.format(date));
    time.dateTime = date.toISOString();
    header.append(time);
  }
  article.append(header);

  const noteSection = make('section', '', 'entry-notes');
  noteSection.setAttribute('aria-label', 'Notes for this entry');
  noteSection.append(make('h3', item.anchor ? 'Notes' : 'My note'));
  const {readerNotes, highlightIds} = entry;
  for (const record of readerNotes) {
    const note = make('div', '', 'my-note');
    note.append(
      make('h4', 'Chapter note'),
      make('p', record.text),
      button('Edit chapter note', () => editNote(record, 'chapter'), 'note-action')
    );
    noteSection.append(note);
  }
  if (!readerNotes.length && highlightIds.length) {
    const record = {file:item.file, anchor:item.anchor, highlightId:highlightIds[0]};
    noteSection.append(button('Add chapter note', () => editNote(record, 'chapter'), 'note-action'));
  }
  if (entry.bookNote) {
    const note = make('div', '', 'my-note');
    if (item.anchor && readerNotes.length) note.append(make('h4', 'Book note'));
    note.append(make('p', entry.bookNote));
    noteSection.append(note);
  }
  if (!readerNotes.length && !entry.bookNote && !highlightIds.length) {
    noteSection.append(make('p', 'No note for this passage yet.', 'note-empty'));
  }
  if (bookIndex >= 0) {
    noteSection.append(button(entry.bookNote ? 'Edit note' : 'Add book note',
      () => editNote(collection[bookIndex]), 'note-action'));
  }

  const spread = make('div', '', 'entry-spread');
  if (item.anchor) {
    const passage = make('section', '', 'entry-passage');
    passage.append(make('h3', highlightIds.length ? 'Highlight' : 'Passage'));
    const quote = make('blockquote');
    showPassage(quote, item.anchor.quote);
    const source = make('a', 'Open chapter →', 'light-source');
    source.href = sourceLink(item);
    source.setAttribute('aria-label', 'Open chapter ' + item.title);
    passage.append(quote, source);
    spread.append(passage);
  }
  spread.append(noteSection);
  article.append(spread);

  const footer = make('div', '', 'entry-footer');
  if (bookIndex < 0) {
    footer.append(button('Add to my book', () => {
      change(() => addPassage(item), 'Passage added to your book.');
      pages.querySelector('summary')?.focus();
    }, 'note-action'));
  } else {
    const options = make('details', '', 'book-options');
    options.open = bookOptionsOpen;
    options.append(make('summary', 'Book options'));
    const actions = make('div', '', 'passage-actions');
    for (const [direction, label] of [[-1, 'Move earlier'], [1, 'Move later']]) {
      const move = button(label, () => {
        change(() => movePassage(item, direction), 'Passage moved.');
        pages.querySelector('summary')?.focus();
      });
      move.disabled = !collection[bookIndex + direction];
      actions.append(move);
    }
    actions.append(button('Remove from book', () => {
      const description = item.kind === 'note' ? 'this note' : entry.bookNote ? 'this passage and its book note' : 'this passage';
      if (confirm('Remove ' + description + ' from your book?')) {
        change(() => removePassage(item), 'Removed from your book.');
        readingPage.focus({preventScroll:true});
      }
    }));
    options.append(actions);
    footer.append(options);
    if (collection.length > 1) footer.append(bookNavigation(bookIndex));
  }
  if (highlightIds.length) {
    footer.append(button('Delete highlight', () => {
      if (confirm('Delete this highlight from the chapter? Its notes and any saved copy will stay.')) {
        change(() => deleteHighlight(item.file, highlightIds), 'Highlight deleted.');
        readingPage.focus({preventScroll:true});
      }
    }, 'delete-highlight'));
  }
  article.append(footer);
  pages.append(article);
}

function bookNavigation(i) {
  const nav = make('nav', '', 'light-turns');
  nav.setAttribute('aria-label', 'Book pages');
  for (const [direction, arrow, id, label] of [
    [-1, '←', 'earlier', 'Previous book page'],
    [1, '→', 'later', 'Next book page']
  ]) {
    if (direction === 1) nav.append(make('span', (i + 1) + ' of ' + collection.length));
    const target = collection[i + direction];
    const control = button(arrow, () => {
      filter = 'book';
      search.value = '';
      select(entryKey(target), true);
    });
    control.id = id;
    control.disabled = !target;
    control.setAttribute('aria-label', label);
    nav.append(control);
  }
  return nav;
}

function editNote(item, kind = 'book') {
  editing = {item, kind, key:selected};
  const text = kind === 'chapter' ? item?.text : item?.note;
  const personal = kind === 'book' && (!item || item.kind === 'note');
  $('#editor-title').textContent = kind === 'chapter'
    ? item.id ? 'Edit chapter note' : 'Add chapter note'
    : text ? 'Edit note' : item ? 'Add book note' : 'Write a note';
  $('#note-title-field').hidden = !personal;
  noteTitle.value = personal ? item?.title || '' : '';
  const context = $('#note-context');
  context.hidden = !item?.anchor;
  if (item?.anchor) showPassage(context, item.anchor.quote);
  $('#delete-note').hidden = !text;
  input.value = text || '';
  editor.querySelector('[role=alert]').textContent = '';
  editor.showModal();
}

function commitNote(text, deleting = false) {
  const {item, kind, key} = editing;
  try {
    let nextKey = key;
    if (kind === 'chapter') {
      if (deleting) deleteChapterNote(item);
      else saveChapterNote(item, text);
    } else if (deleting && item.kind === 'note') {
      removePassage(item);
    } else {
      nextKey = entryKey(saveBookNote(item, text, noteTitle.value.trim()));
    }
    editor.close();
    if (filter === 'highlights') filter = 'all';
    search.value = '';
    refresh(nextKey);
    readingPage.focus({preventScroll:true});
    status.textContent = deleting ? 'Note deleted.' : 'Note saved.';
  } catch {
    editor.querySelector('[role=alert]').textContent = 'Unable to update this note. Check browser storage and refresh Your Light to try again.';
  }
}

$('#new-note').addEventListener('click', () => editNote());
$('#cancel-note').addEventListener('click', () => editor.close());
$('#delete-note').addEventListener('click', () => {
  const prompt = editing.item.anchor ? 'Delete this note and keep the passage?' : 'Delete this personal note?';
  if (confirm(prompt)) commitNote('', true);
});
editor.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  if (input.value.trim()) commitNote(input.value.trim());
  else editor.querySelector('[role=alert]').textContent = 'Write a note before saving.';
});

function refresh(key = selected) {
  try {
    collection = readBook();
  } catch {
    status.textContent = 'Unable to open Your Light. Check that this browser allows site storage.';
    return;
  }
  status.textContent = '';
  let annotations;
  try {
    annotations = JSON.parse(localStorage.getItem(annotationsKey));
  } catch {
    status.textContent = 'Chapter highlights and notes could not be read.';
  }

  entries = mergeEntries(annotations);
  historyEntries = [...entries.values()].sort((a, b) => b.date - a.date || b.order - a.order);
  selected = entries.has(key) ? key : historyEntries[0]?.key;
  if (selected) rememberSelection(selected);
  share.hidden = collection.length === 0;
  if (share.hidden) share.open = false;
  const hasHistory = historyEntries.length > 0;
  $('#organiser').hidden = !hasHistory;
  $('#frontispiece').hidden = hasHistory;
  $('#history-link').hidden = !hasHistory;
  $('#new-note').hidden = false;
  renderHistory();
  renderEntry();
}

for (const control of filters) {
  control.addEventListener('click', () => {
    filter = control.dataset.filter;
    index.scrollTop = 0;
    const visible = visibleEntries();
    if (visible.length && !visible.some(entry => entry.key === selected)) select(visible[0].key);
    else renderHistory(visible);
  });
}
search.addEventListener('input', () => {
  index.scrollTop = 0;
  renderHistory();
});
window.addEventListener('beforeprint', () => {
  const print = $('#light-print');
  print.replaceChildren();
  for (const item of collection) {
    const section = make('article');
    section.append(make('h2', item.title || 'Personal note'));
    if (item.anchor) {
      const quote = make('blockquote');
      showPassage(quote, item.anchor.quote);
      section.append(quote);
    }
    if (item.note) section.append(make('p', item.note));
    print.append(section);
  }
});

async function saveBook(entries, feedback) {
  try {
    if (!entries.length) return;
    const { downloadAnthology } = await import('./download-books.js');
    downloadAnthology(entries, sourceBase);
    feedback.textContent = 'Download started for Your Light.html.';
  } catch {
    feedback.textContent = 'Your book could not be downloaded. Please try again.';
  }
}

function emailDraft(entries) {
  const entriesText = entries.map(entry => {
    if (entry.kind === 'note') return (entry.title || 'My note') + '\n' + entry.note;
    const quote = make('span');
    showPassage(quote, entry.anchor.quote);
    const source = new URL(sourceLink(entry), sourceBase);
    const passage = [entry.title, quote.textContent, source.href].join('\n');
    return entry.note ? passage + '\n\nMy note\n' + entry.note : passage;
  });
  const parts = ['Your Light', ...entriesText];
  if (entries.some(entry => entry.kind !== 'note')) {
    parts.push('Passages from The DEMAHS, written by Lucius Earn.');
  }
  const body = parts.join('\n\n').replace(/\r\n|\r|\n/g, '\r\n');
  const mailto = 'mailto:?subject=Your%20Light&body=';
  const url = mailto + encodeURIComponent(body.toWellFormed?.() ?? body);
  // Longer drafts can be truncated by mail clients. Offer the complete HTML file.
  const needsAttachment = url.length > 1800;
  return { needsAttachment, url: needsAttachment
    ? mailto + encodeURIComponent('I’m sharing my Your Light anthology with you.')
    : url };
}

$('#save-book').addEventListener('click', () => {
  saveBook(collection, status);
  share.open = false;
  shareSummary.focus();
});
$('#email-book').addEventListener('click', () => {
  emailEntries = collection.slice();
  const draft = emailDraft(emailEntries);
  attachment.hidden = !draft.needsAttachment;
  $('#email-status').textContent = '';
  $('#email-draft').href = draft.url;
  $('#email-instructions').textContent = draft.needsAttachment
    ? 'Download Your Light.html and attach it to your email to include the full book.'
    : 'Your email draft will include your saved passages and notes.';
  share.open = false;
  shareSummary.focus();
  emailDialog.showModal();
});
attachment.addEventListener('click', () => saveBook(emailEntries, $('#email-status')));
emailDialog.addEventListener('close', () => { emailEntries = []; });
document.addEventListener('click', event => {
  if (share.open && !share.contains(event.target)) share.open = false;
});
share.addEventListener('keydown', event => {
  if (event.key === 'Escape' && share.open) {
    share.open = false;
    shareSummary.focus();
  }
});
window.addEventListener('storage', event => {
  if (!event.key || [bookKey, annotationsKey].includes(event.key)) refresh();
});
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
refresh(lastSelection());
