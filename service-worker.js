// My Noegenesis — Service Worker
// Caches all pages for offline use and fast loading

const CACHE_NAME = 'demahs-reader-v47';

// List every file in your site here
const ASSETS = [
  '/',
  '/index.html',
  '/library.html',
  '/foreword.html',
  '/authors-notes.html',
  '/lexicon.html',
  '/your-light.html',
  '/introduction.html',
  '/light-as-meaning.html',
  '/how-to-build-your-light.html',
  '/advice.html',
  '/our-heart.html',
  '/the-continuum.html',
  '/imagination.html',
  '/the-pen.html',
  '/greatness.html',
  '/our-mind.html',
  '/truth.html',
  '/reality.html',
  '/thoughts.html',
  '/honour.html',
  '/power.html',
  '/reason.html',
  '/purity.html',
  '/belief.html',
  '/pleasure.html',
  '/understanding.html',
  '/morality.html',
  '/the-unseen.html',
  '/age-vs-evolution.html',
  '/the-conscience.html',
  '/gravitation.html',
  '/the-nature-of-life.html',
  '/reading.html',
  '/delusion.html',
  '/weakness.html',
  '/weight.html',
  '/hierarchy.html',
  '/the-finality.html',
  '/paradise.html',
  '/hellfire.html',
  '/manifest.json',
  '/updates.js',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/feed.xml',
  '/assets/styles/realm.css',
  '/assets/styles/framed-capitals.css',
  '/assets/scripts/appearance.js',
  '/assets/scripts/realm.js',
  '/assets/scripts/your-light-store.js',
  '/assets/scripts/your-light-notebook.js',
  '/assets/scripts/your-light-notes.js',
  '/assets/scripts/daily-gems.js',
  '/assets/scripts/chapter-text.js',
  '/assets/scripts/book-download.js',
  '/assets/scripts/download-books.js',
  '/assets/styles/your-light-notebook.css',
  '/assets/styles/daily-gems.css',
  '/assets/images/book-of-light.svg',
  '/assets/scripts/reader.js',
  '/assets/scripts/legacy-controls.js',
  '/assets/styles/chapter-base.css',
  '/assets/scripts/immersive-reader.js',
  '/assets/scripts/immersive-reader-bootstrap.js',
  '/assets/styles/immersive-reader.css',
  '/assets/reader-catalog.json',
  '/assets/images/manuscript-vine.svg',
  '/assets/styles/library-shelf.css',
  '/assets/scripts/library-shelf.js',
  '/assets/fonts/cinzel-latin-wght-normal.woff2',
  '/assets/fonts/fleur-de-leah-latin-400-normal.woff2',
  '/assets/fonts/cinzel-decorative-latin-400-normal.woff2',
  '/assets/fonts/cormorant-garamond-latin-wght-normal.woff2',
  '/assets/fonts/cormorant-garamond-latin-wght-italic.woff2',
  '/assets/images/web/celestial-realm.webp',
  '/assets/images/web/card-library.webp',
  '/assets/images/web/card-foundations.webp',
  '/assets/images/web/card-person.webp',
  '/assets/images/web/card-knowledge.webp',
  '/assets/images/web/card-character.webp',
  '/assets/images/web/card-destiny.webp',
  '/assets/images/web/celestial-realm-mobile.webp',
  '/assets/images/web/card-library-small.webp',
  '/assets/images/web/card-foundations-small.webp',
  '/assets/images/web/card-person-small.webp',
  '/assets/images/web/card-knowledge-small.webp',
  '/assets/images/web/card-character-small.webp',
  '/assets/images/web/card-destiny-small.webp',
  '/assets/images/web/covers/advice.webp',
  '/assets/images/web/covers/age-vs-evolution.webp',
  '/assets/images/web/covers/belief.webp',
  '/assets/images/web/covers/delusion.webp',
  '/assets/images/web/covers/gravitation.webp',
  '/assets/images/web/covers/greatness.webp',
  '/assets/images/web/covers/hellfire.webp',
  '/assets/images/web/covers/hierarchy.webp',
  '/assets/images/web/covers/honour.webp',
  '/assets/images/web/covers/how-to-build-your-light.webp',
  '/assets/images/web/covers/imagination.webp',
  '/assets/images/web/covers/light-as-meaning.webp',
  '/assets/images/web/covers/morality.webp',
  '/assets/images/web/covers/our-heart.webp',
  '/assets/images/web/covers/our-mind.webp',
  '/assets/images/web/covers/paradise.webp',
  '/assets/images/web/covers/pleasure.webp',
  '/assets/images/web/covers/power.webp',
  '/assets/images/web/covers/purity.webp',
  '/assets/images/web/covers/reading.webp',
  '/assets/images/web/covers/reality.webp',
  '/assets/images/web/covers/reason.webp',
  '/assets/images/web/covers/the-conscience.webp',
  '/assets/images/web/covers/the-continuum.webp',
  '/assets/images/web/covers/the-finality.webp',
  '/assets/images/web/covers/the-nature-of-life.webp',
  '/assets/images/web/covers/the-pen.webp',
  '/assets/images/web/covers/the-unseen.webp',
  '/assets/images/web/covers/thoughts.webp',
  '/assets/images/web/covers/truth.webp',
  '/assets/images/web/covers/understanding.webp',
  '/assets/images/web/covers/weakness.webp',
  '/assets/images/web/covers/weight.webp'
];


// Keep all chapter openings offline, using display-sized copies of the covers.
ASSETS.push(...ASSETS.filter(path => path.startsWith('/assets/images/web/covers/'))
  .map(path => path.replace('/web/covers/', '/panoramas/')));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Allow browser cache hits on first install and conditional requests on upgrade.
    const mode = self.registration.active ? 'no-cache' : 'default';
    let cursor = 0;
    async function warm() {
      while (cursor < ASSETS.length) {
        const path = ASSETS[cursor++];
        const response = await fetch(path, {cache: mode, priority: 'low'});
        if (!response.ok) throw new Error('Offline asset unavailable: ' + path);
        await cache.put(path, response);
      }
    }
    await Promise.all([warm(), warm()]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('demahs-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

const offline = new Set(ASSETS);
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !offline.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.pathname);
    // A new worker installs matching copies of the shared scripts, styles and artwork.
    if (cached && url.pathname.startsWith('/assets/')) return cached;

    // Preserve normal HTTP caching for pages. Fall back promptly on poor connections.
    const controller = new AbortController();
    const timer = cached && setTimeout(() => controller.abort(), 1800);
    try {
      const response = await fetch(request, {signal: controller.signal});
      if (response.ok) event.waitUntil(cache.put(url.pathname, response.clone()).catch(() => {}));
      return response;
    } catch (error) {
      if (cached) return cached;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  })());
});
