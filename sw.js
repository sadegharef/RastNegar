// Bump the version when a bundled asset changes so offline launches use one release.
const cachePrefix = 'rastnegar:' + self.registration.scope + ':';
const cacheName = cachePrefix + '5';
const assets = [
  'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'style.css', 'dock.css', 'vendor-marked.js', 'vendor-purify.js', 'vendor-footnote.js',
  'fonts.js', 'editor.js', 'reading-direction.js', 'dock.js', 'guide.js', 'covers.js',
  'file-import.js', 'app.js', 'Vazirmatn.woff2',
  ...['Shabnam', 'Samim', 'Parastoo'].map(font => 'fonts/'+font+'/'+font+'-Bold.woff2'),
  ...['Shabnam','Sahel','Samim','Parastoo','Gandom','Tanha','Nahid','Behdad']
    .map(font => 'fonts/'+font+'/'+font+'.woff2'),
  'fonts/Lalezar/Lalezar.ttf'
].map(path => new URL(path, self.registration.scope).href);
const bundled = new Set(assets);
const entry = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(url => new Request(url, {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const resource = url.href === self.registration.scope ? entry : url.href;
  if (!bundled.has(resource)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(resource) || fetch(event.request)));
});
