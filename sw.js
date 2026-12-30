// Keeps a copy of the site on the device, so it opens without a signal.
// Always asks the network first, so a change on GitHub shows up the next time the app is opened online.
const CACHE = 'recipes-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'qr.svg', 'icons/nosh-192.png', 'css/style.css', 'fonts/cabin.woff2',
  'js/app.js', 'js/recipe.js', 'js/units.js', 'js/pdf.js', 'js/vendor/jspdf.umd.min.js', 'fonts/cabin-regular.ttf', 'fonts/cabin-bold.ttf', 'tags.md', 'conversions.md', 'recipes/_template.md'];
const VERSION = '';               // filled in when the site is published
const PATIENCE = 4000;            // ms to wait on a poor signal before using the saved copy

// Each version is published in a folder of its own, such as v1.23/. Only one copy of each file is saved, without that part.
const plainUrl = href => { const u = new URL(href), base = new URL(self.registration.scope).pathname; u.search = u.hash = ''; u.pathname = base + u.pathname.slice(base.length).replace(/^v[^/]+\//, ''); return u.href; };
const inVersion = (f, version = VERSION) => (version && /^(css|js|recipes)\/|^(tags|conversions)\.md$/.test(f) ? `v${version}/${f}` : f);
const fresh = url => fetch(url, { cache: 'no-cache' });
const recipeUrl = r => new URL(`recipes/${encodeURIComponent(r.file)}`, self.registration.scope).href;

// Saves every recipe that is new or has changed, and drops the ones that have gone.
async function saveRecipes(before, after, version) {
  const cache = await caches.open(CACHE), had = new Map(before.map(r => [r.file, r.version]));
  const now = new Set(after.map(r => r.file));
  await Promise.all(before.filter(r => !now.has(r.file)).map(r => cache.delete(recipeUrl(r))));
  await Promise.all(after.map(async r => {
    if (had.get(r.file) === r.version && await cache.match(recipeUrl(r))) return;
    const res = await fresh(inVersion(`recipes/${encodeURIComponent(r.file)}`, version)).catch(() => null);
    if (res?.ok) await cache.put(recipeUrl(r), res);
  }));
}
async function saveIndex(res) {
  const cache = await caches.open(CACHE), old = await cache.match('index.json');
  const before = old ? (await old.json()).recipes : [], { recipes: after, build } = await res.clone().json();
  await saveRecipes(before, after, build.version);
  await cache.put('index.json', res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(SHELL.map(async u => { const r = await fresh(inVersion(u)); if (!r.ok) throw new Error(u); await cache.put(u, r); }));
  await saveIndex(await fresh(VERSION ? `v${VERSION}/index.json` : 'index.json'));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('recipes-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const key = plainUrl(url.href), ownFolder = plainUrl(url.origin + url.pathname) !== url.origin + url.pathname;
  const network = fresh(url.href.split('#')[0]).then(res => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(url.pathname.endsWith('/index.json') ? saveIndex(copy) : caches.open(CACHE).then(c => c.put(key, copy)));
    }
    return res;
  });
  e.waitUntil(network.catch(() => {}));
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return network;
    const late = new Promise(done => setTimeout(done, PATIENCE, saved));
    return Promise.race([network.then(r => (r.ok || (r.status === 404 && !ownFolder) ? r : saved)).catch(() => saved), late]);
  })());
});
