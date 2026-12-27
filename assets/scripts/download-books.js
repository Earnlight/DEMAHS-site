import { chapterText } from './chapter-text.js';
import { showPassage, sourceLink } from './your-light-store.js';

// A single, script-free document keeps the illustrations, links and type layout
// available in any browser without a network connection or a reader account.
const credit = 'Written by Lucius Earn, all rights reserved';
const printStyles = `
  *{box-sizing:border-box}
  body{background:#faf4e5;color:#28251c;font:normal 1.18rem/1.7 Georgia,serif;margin:0 auto;max-width:46em;padding:clamp(16px,4vw,44px);overflow-wrap:anywhere}
  header,footer,h2,aside{text-align:center}
  header{border-block:3px double #aa8744;padding:30px 12px;color:#21462d}
  h1,h2,h3{font-weight:400;line-height:1.2;color:#224733}
  h1{font-size:clamp(2rem,6vw,3.2rem);letter-spacing:.06em;margin:12px 0}
  header p,footer{font-style:italic;font-size:1rem}
  .book-credit{margin:8px 0 0;color:#624925}
  h2{font-size:1.8rem;margin-block:22px}
  h3{border-bottom:1px solid #af9764;margin:24px 0 6px;font-size:1.35rem}
  aside{color:#775524;font-variant:small-caps;letter-spacing:.08em}
  img{width:100%;height:auto;display:block;margin:0 auto 24px;border:1px solid #b59855}
  a{display:block;padding:4px;color:#275334;text-underline-offset:4px;text-decoration-color:#a48d60}
  article{margin:54px auto}
  .summary{font-style:italic;color:#665132}
  footer{padding:20px 0;border-top:1px solid #b59855}
  @media print{body{font-size:12pt;background:white}article{break-before:page;margin:0}p{widows:3;orphans:3}a{color:inherit;text-decoration:none}article a{display:none}nav{font-size:11pt;line-height:1.1}h3{break-after:avoid}}
`;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function appendCredit(container, label) {
  if (label) container.append(element('p', label));
  const line = element('p', credit);
  line.className = 'book-credit';
  container.append(line);
}

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to load ' + url);
  return response;
}

async function panorama(slug) {
  const response = await get('assets/images/panoramas/' + slug + '.webp');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

async function chapterArticle(item, fullBook) {
  const [{summary, paragraphs}, art] = await Promise.all([chapterText(item), panorama(item.slug)]);
  const article = element('article');
  const image = element('img');
  image.alt = '';
  image.src = art;
  article.append(image, element('aside', item.section));
  if (fullBook) article.append(element('h2', item.title));
  if (summary) {
    const synopsis = element('p', summary);
    synopsis.className = 'summary';
    article.append(synopsis);
  }
  for (const {quote} of paragraphs) {
    const p = element('p');
    showPassage(p, quote);
    article.append(p);
  }
  if (!paragraphs.length) article.append(element('p', 'This chapter is not yet available.'));
  return article;
}

// Include introductory writing and definitions when published. Exclude the
// original authoring instructions, site controls and personal reader data.
async function frontArticle(item) {
  const response = await get(item.file);
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const article = element('article');
  article.append(element('h2', item.title));
  for (const node of doc.querySelectorAll('.manuscript :is(p, blockquote, dt, dd, h2, h3)')) {
    const text = node.textContent.trim();
    if (!text || /Replace this placeholder paragraph|^Continue in this second paragraph\.|^You may write as much or as little as you like\. There is no page limit|^Use a section break like the one above|^A quotation or a line you want to set apart|^Close your writing however feels right\./.test(text)) continue;
    article.append(element(node.matches('dt, h2, h3') ? 'h3' : node.matches('blockquote') ? 'blockquote' : 'p', text));
  }
  return article.childElementCount > 1 ? article : null;
}

async function addLibrary(body) {
  const catalog = await (await get('assets/reader-catalog.json')).json();
  const front = [...document.querySelectorAll('.front-matter a:not([href="your-light.html"])')]
    .map(a => ({file:a.getAttribute('href'), title:a.querySelector('.btn-title').textContent.trim()}));
  const books = [...front, ...catalog];
  const articles = [];
  let cursor = 0;
  async function load() {
    while (cursor < books.length) {
      const index = cursor++;
      const item = books[index];
      articles[index] = item.slug ? await chapterArticle(item, true) : await frontArticle(item);
    }
  }
  await Promise.all(Array.from({length:4}, load));

  const contents = element('nav');
  contents.id = 'contents';
  contents.append(element('h2', 'Contents'));
  body.append(contents);
  let section;
  articles.forEach((article, i) => {
    if (!article) return;
    const item = books[i];
    if (item.section !== section) {
      section = item.section;
      contents.append(element('h3', section));
    }
    article.id = item.file.replace('.html', '');
    const link = element('a', item.title);
    link.href = '#' + article.id;
    contents.append(link);
    const back = element('a', '↑ Contents');
    back.href = '#contents';
    article.append(back);
    body.append(article);
  });
}

export async function downloadBook(chapter) {
  const title = chapter?.title || 'The DEMAHS';
  const doc = document.implementation.createHTMLDocument(title);
  doc.documentElement.lang = 'en';
  doc.head.insertAdjacentHTML('afterbegin', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="author" content="Lucius Earn">');
  doc.head.append(element('style', printStyles));
  const header = element('header');
  if (chapter) header.append(element('aside', 'The DEMAHS'));
  header.append(element('h1', title));
  appendCredit(header);
  doc.body.append(header);
  if (chapter) doc.body.append(await chapterArticle(chapter, false));
  else await addLibrary(doc.body);
  const footer = element('footer');
  appendCredit(footer);
  doc.body.append(footer);
  downloadDocument(doc, 'DEMAHS-' + (chapter?.slug || 'library') + '.html');
}

export function downloadAnthology(entries, sourceBase) {
  const doc = document.implementation.createHTMLDocument('Your Light');
  doc.documentElement.lang = 'en';
  doc.head.insertAdjacentHTML('afterbegin', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">');
  doc.head.append(element('style', printStyles + `
    article{border-block-end:1px solid #b59855;margin:0;padding:24px 0}
    article h2{text-align:start;font-size:1.35rem;margin:0}
    article h2 a{padding:0;color:inherit}
    blockquote{margin:16px 0;padding-inline-start:16px;border-inline-start:2px solid #b59855;white-space:pre-wrap}
    .reader-note{white-space:pre-wrap}
    article h3{font-size:1rem;border:0}
    @media print{article{break-before:auto}article a{display:inline}}
  `));
  const header = element('header');
  header.append(element('aside', '✧'), element('h1', 'Your Light'), element('p', 'Personal anthology'));
  const containsPassages = entries.some(entry => entry.kind !== 'note');
  if (containsPassages) appendCredit(header, 'Passages from The DEMAHS');
  doc.body.append(header);
  const main = element('main');
  for (const entry of entries) {
    const article = element('article');
    if (entry.kind === 'note') {
      article.append(element('h2', entry.title || 'My note'));
    } else {
      const heading = element('h2');
      const source = element('a', entry.title);
      source.href = new URL(sourceLink(entry), sourceBase).href;
      heading.append(source);
      const quote = element('blockquote');
      showPassage(quote, entry.anchor.quote);
      article.append(heading, quote);
      if (entry.note) article.append(element('h3', 'My note'));
    }
    if (entry.note) {
      const note = element('p', entry.note);
      note.className = 'reader-note';
      article.append(note);
    }
    main.append(article);
  }
  doc.body.append(main);
  if (containsPassages) {
    const footer = element('footer');
    appendCredit(footer, 'Passages from The DEMAHS');
    doc.body.append(footer);
  }
  downloadDocument(doc, 'Your Light.html');
}

function downloadDocument(doc, filename) {
  const file = new Blob(['<!DOCTYPE html>\n', doc.documentElement.outerHTML], {type:'text/html;charset=utf-8'});
  const link = element('a');
  link.download = filename;
  link.href = URL.createObjectURL(file);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
