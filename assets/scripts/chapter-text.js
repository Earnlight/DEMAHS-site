const placeholders = new Set([
  'This is the opening of your first chapter. Replace this placeholder text with your own writing.',
  'You may write as much or as little as you like on each page.',
  'Continue your story here, adding as many paragraphs as the page will hold comfortably.',
  'The story continues on this page.',
  'Use this space to develop your ideas.',
  'INPUT'
]);

// Use the same paragraph boundaries and block numbers as the reader, including
// the optional chapter heading and ornament. Never run a chapter's scripts here.
export async function chapterText(chapter) {
  const response = await fetch(chapter.file);
  if (!response.ok) throw new Error('Unable to load ' + chapter.file);
  const html = (await response.text()).replace(/\r\n?/g, '\n');
  const text = html.match(/const CHAPTER_TEXT\s*=\s*`([\s\S]*?)`\s*;/)?.[1].trim();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const summary = doc.querySelector('.cover-summary:not([hidden])')?.textContent.trim();
  let blocks;
  if (text) {
    const offset = /const CHAPTER_TITLE\s*=\s*['"][^'"]/.test(html) ? 2 : 0;
    blocks = text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
      .map((quote, i) => ({block: i + offset, quote}));
  } else {
    blocks = [...doc.querySelectorAll('#book .page:not(.page-cover) .page-body > *')]
      .flatMap((node, block) => node.matches('p') ? [{block, quote:node.textContent.trim()}] : []);
  }
  return {
    summary: summary && summary !== 'INPUT' ? summary : '',
    paragraphs: blocks.filter(({quote}) => quote && !placeholders.has(quote.replace(/\s+/g, ' ')))
  };
}
