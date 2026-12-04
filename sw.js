const cachePrefix = 'rastnegar:' + self.registration.scope + ':';
// Pages stamps each published commit. Bump the local version for standalone releases.
const release = 'local';
const localVersion = 15;
const cacheName = cachePrefix + (release === 'local' ? localVersion : release);
const shareCacheName = 'rastnegar-share:' + self.registration.scope;
const shareTarget = new URL('share-markdown', self.registration.scope);
const assets = [
  'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'markdown-file.png',
  'style.css', 'dock.css', 'vendor-marked.js', 'vendor-purify.js', 'vendor-footnote.js',
  'fonts.js', 'editor.js', 'reading-direction.js', 'reading-annotations.js', 'reading-scroll.js', 'dock.js', 'guide.js', 'covers.js',
  'file-import.js', 'app.js', 'app-update.js', 'Vazirmatn.woff2',
  ...['Shabnam', 'Samim', 'Parastoo'].map(font => 'fonts/'+font+'/'+font+'-Bold.woff2'),
  ...['Shabnam','Sahel','Samim','Parastoo','Gandom','Tanha','Nahid','Behdad']
    .map(font => 'fonts/'+font+'/'+font+'.woff2'),
  'fonts/Lalezar/Lalezar.ttf'
].map(path => new URL(path, self.registration.scope).href);
const bundled = new Set(assets);
const entry = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      const entries = await Promise.all(assets.map(async url => {
        const requestUrl = new URL(url);
        if (release !== 'local') requestUrl.searchParams.set('release', release);
        const response = await fetch(requestUrl, {cache:'reload'});
        if (!response.ok) throw new Error('Could not cache ' + url);
        return [url, response];
      }));
      await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'activate-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key === cacheName) break;
      if (key.startsWith(cachePrefix)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method === 'POST' && event.request.url === shareTarget.href) {
    event.respondWith(storeSharedFiles(event.request));
    return;
  }
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const resource = url.href === self.registration.scope ? entry : url.href;
  if (!bundled.has(resource)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(resource) || fetch(event.request)));
});

async function storeSharedFiles(request) {
  const destination = new URL(entry);
  try {
    const cache = await caches.open(shareCacheName);
    const now = Date.now();
    const id = now + '-' + crypto.randomUUID();
    for (const saved of await cache.keys()) {
      const savedId = new URL(saved.url).searchParams.get('id');
      if (now - Number(savedId?.split('-')[0]) > 10 * 60_000) await cache.delete(saved);
    }
    const transfer = new URL(shareTarget);
    transfer.searchParams.set('id', id);
    const body = await request.blob();
    await cache.put(transfer.href, new Response(body, {
      headers: {'Content-Type':request.headers.get('Content-Type')}
    }));
    destination.searchParams.set('shared', id);
  } catch (error) {
    console.warn('Could not store shared documents:', error);
    destination.searchParams.set('shared', 'failed');
  }
  return Response.redirect(destination.href, 303);
}
