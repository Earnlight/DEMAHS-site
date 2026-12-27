import { annotationsKey, bookKey, readBook, samePassage } from './your-light-store.js';

function noteId() {
  return crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function saveBookNote(item, text, title) {
  const book = readBook();
  let page = item && book.find(entry => samePassage(entry, item));
  if (!page) {
    if (item) throw new Error('This page was removed.');
    page = {kind:'note', id:noteId(), createdAt:Date.now()};
    book.push(page);
  }
  page.note = text;
  if (page.kind === 'note') page.title = title;
  localStorage.setItem(bookKey, JSON.stringify(book));
  return page;
}

function readAnnotations() {
  const annotations = JSON.parse(localStorage.getItem(annotationsKey));
  if (!annotations || !Array.isArray(annotations.highlights) || !Array.isArray(annotations.notes)) {
    throw new Error('Unable to read chapter annotations.');
  }
  return annotations;
}

export function saveChapterNote({id, file, highlightId, text:previous}, text) {
  const annotations = readAnnotations();
  if (id) {
    const note = annotations.notes.find(note => note.id === id && note.file === file);
    if (!note || note.text !== previous) throw new Error('This note changed elsewhere.');
    note.text = text;
  } else {
    const highlight = annotations.highlights.find(item => item.file === file && item.id === highlightId);
    if (!highlight) throw new Error('This highlight was removed.');
    if (annotations.notes.some(note => note.file === file && note.highlightId === highlightId)) {
      throw new Error('This highlight already has a note.');
    }
    const {title, anchor} = highlight;
    annotations.notes.push({id:noteId(), highlightId, file, title, anchor, text, createdAt:Date.now()});
  }
  localStorage.setItem(annotationsKey, JSON.stringify(annotations));
}

export function deleteChapterNote({file, id}) {
  const annotations = readAnnotations();
  annotations.notes = annotations.notes.filter(note => note.id !== id || note.file !== file);
  localStorage.setItem(annotationsKey, JSON.stringify(annotations));
}

export function deleteHighlight(file, ids) {
  const annotations = readAnnotations();
  annotations.highlights = annotations.highlights.filter(item => item.file !== file || !ids.includes(item.id));
  localStorage.setItem(annotationsKey, JSON.stringify(annotations));
}
