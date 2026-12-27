/* Enhance the existing catalogue links; titles, sections and destinations stay intact. */
const linkedHeading = document.getElementById(location.hash.slice(1));
if (linkedHeading?.matches('#library-title, .library-section .section-title')) {
  // Keep the linked heading in place while the gem, fonts and shelf change the layout.
  const alignHeading = () => linkedHeading.scrollIntoView({block: 'start', behavior: 'instant'});
  alignHeading();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(alignHeading);
    observer.observe(document.querySelector('.library-opening'));
    observer.observe(document.querySelector('main.library'));
    const events = new AbortController();
    const releaseHeading = () => {
      observer.disconnect();
      events.abort();
    };
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange', 'pagehide']) {
      window.addEventListener(type, releaseHeading, {once: true, passive: true, signal: events.signal});
    }
  }
}

(async () => {
  'use strict';
  if(!document.body.classList.contains('realm-library'))return;
  let catalog;try{const response=await fetch('assets/reader-catalog.json');if(!response.ok)return;catalog=await response.json();}catch(_){return;}
  let positions;try{positions=JSON.parse(localStorage.getItem('demahs.reader.positions.v1'))||{};}catch(_){positions={};}
  const lookup=new Map(catalog.map(item=>[item.file,item]));
  const covers=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const image=entry.target;image.src=image.dataset.src;covers.unobserve(image);}},{rootMargin:'240px'}):null;
  document.querySelectorAll('.library-section .book-btn').forEach(link=>{
    const item=lookup.get(link.getAttribute('href'));if(!item)return;
    const image=document.createElement('img');image.className='shelf-cover';image.dataset.src=item.thumbnail;if(!covers)image.src=item.thumbnail;image.alt='';image.width=1024;image.height=1536;image.loading='lazy';image.decoding='async';link.prepend(image);link.classList.add('shelf-book');covers?.observe(image);
    const number = link.querySelector('.btn-number');
    if (number) link.querySelector('.btn-title').after(number);
    const saved=positions.entries?.[item.file];
    if(saved){let label=link.querySelector('.btn-progress-label');if(!label){label=document.createElement('span');label.className='btn-progress-label';link.querySelector('.btn-text').append(label);}label.textContent=saved.progress>=100?'Finished':Math.round(saved.progress)+'% read';let bar=link.querySelector('.btn-progress-bar');if(!bar){bar=document.createElement('div');bar.className='btn-progress-bar';link.append(bar);}bar.style.width=Math.max(0,Math.min(100,saved.progress))+'%';}
  });
  const nav=document.createElement('nav');nav.className='shelf-sections';nav.setAttribute('aria-label','Browse chapter collections');
  document.querySelectorAll('.library-section .section-title[id]').forEach(heading => {
    const link = document.createElement('a');
    link.href = '#' + heading.id;
    link.textContent = heading.textContent;
    nav.append(link);
  });
  document.querySelector('.library .section-label').after(nav);
  // Resume at exact character anchors without converting them
  // to the legacy reader's page numbering, which changes with text size and viewport.
  const last=positions.entries?.[positions.last];let legacyTime=0;
  try{const legacy=JSON.parse(localStorage.getItem('noegenesis-lastread'));legacyTime=Number(legacy?.updatedAt||legacy?.timestamp||legacy?.ts||0);}catch(_){}
  if(last&&last.updatedAt>legacyTime&&lookup.has(positions.last)){
    const row=document.getElementById('continue-reading'),a=document.getElementById('continue-reading-link');
    if(row&&a){a.href=positions.last+'?resume=1';document.getElementById('continue-reading-label').textContent='Continue Reading';document.getElementById('continue-reading-title').textContent=last.title;document.getElementById('continue-reading-progress').textContent=Math.round(last.progress)+'% read';document.getElementById('continue-reading-bar').style.width=last.progress+'%';row.style.display='block';document.getElementById('start-reading').style.display='none';}
  }
})();

const download = document.querySelector('#download-library');
download.addEventListener('click', async () => {
  const status = document.querySelector('#library-download-status');
  download.disabled = true;
  status.textContent = 'Preparing your offline book…';
  try {
    const {downloadBook} = await import('./book-download.js');
    await downloadBook();
    status.textContent = 'Library download started.';
  } catch {
    status.textContent = 'Unable to download the full library. Check your connection and try again.';
  } finally {
    download.disabled = false;
  }
});
