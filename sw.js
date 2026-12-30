// Keeps a copy of the site on the device, so it opens without a signal.
// Always asks the network first, so a change on GitHub shows up the next time the app is opened online.
const CACHE = 'recipes-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'qr.svg', 'icons/nosh-192.png', 'css/style.css', 'fonts/cabin.woff2',
  'js/app.js', 'js/recipe.js', 'js/units.js', 'js/pdf.js', 'js/vendor/jspdf.umd.min.js', 'fonts/cabin-regular.ttf', 'fonts/cabin-bold.ttf', 'tags.md', 'conversions.md', 'recipes/_template.md'];
const VERSION = '';               // filled in when the site is published
const PATIENCE = 4000;            // ms to wait on a poor signal before using the saved copy

const fresh = url => fetch(url, { cache: 'no-cache' });
const recipeUrl = r => new URL(`recipes/${encodeURIComponent(r.file)}`, self.registration.scope).href;

// Saves every recipe that is new or has changed, and drops the ones that have gone.
async function saveRecipes(before, after) {
  const cache = await caches.open(CACHE), had = new Map(before.map(r => [r.file, r.version]));
  const now = new Set(after.map(r => r.file));
  await Promise.all(before.filter(r => !now.has(r.file)).map(r => cache.delete(recipeUrl(r))));
  await Promise.all(after.map(async r => {
    if (had.get(r.file) === r.version && await cache.match(recipeUrl(r))) return;
    const res = await fresh(`${recipeUrl(r)}?v=${r.version}`).catch(() => null);
    if (res?.ok) await cache.put(recipeUrl(r), res);
  }));
}
async function saveIndex(res) {
  const cache = await caches.open(CACHE), old = await cache.match('index.json');
  const before = old ? (await old.json()).recipes : [], after = (await res.clone().json()).recipes;
  await saveRecipes(before, after);
  await cache.put('index.json', res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(SHELL.map(async u => { const r = await fresh(`${u}?v=${VERSION}`); if (!r.ok) throw new Error(u); await cache.put(u, r); }));
  await saveIndex(await fresh('index.json'));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('recipes-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  url.hash = ''; const asked = url.href;
  url.search = '';                // one saved copy of each file, whichever version it was asked for by
  const network = fresh(asked).then(res => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(url.pathname.endsWith('/index.json') ? saveIndex(copy) : caches.open(CACHE).then(c => c.put(url.href, copy)));
    }
    return res;
  });
  e.waitUntil(network.catch(() => {}));
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(url.href);
    if (!saved) return network;
    const late = new Promise(done => setTimeout(done, PATIENCE, saved));
    return Promise.race([network.then(r => (r.ok || r.status === 404 ? r : saved)).catch(() => saved), late]);
  })());
});
