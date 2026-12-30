import { parseRecipe, parseTagGroups, formatMinutes, blocks, matches } from './recipe.js';
import { loadConversions, formatIngredient, addUp, convertText } from './units.js';
import { prepare, makePdf } from './pdf.js';

const app = document.getElementById('app'), foot = document.getElementById('foot');
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: carry on without saving */ } },
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = async path => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let units = ['metric', 'uk', 'us'].includes(store.get('units')) ? store.get('units') : 'metric';
const wide = matchMedia('(min-width: 54rem)');
let tagsOpen = false;             // phones: whether the tag list is unfolded
let index, groups, open = null;   // open: the recipe on screen, { id, file, recipe }

/* Things that sit outside the page: spoken updates, and a message with an action */
const spoken = document.getElementById('spoken'), toast = document.getElementById('toast');
let speakSoon, toastGone;
const say = text => { clearTimeout(speakSoon); speakSoon = setTimeout(() => { spoken.textContent = text; }, 400); };
function hideToast() { clearTimeout(toastGone); toast.hidden = true; toast.replaceChildren(); }
function showToast(text, action, run) {
  hideToast();
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: action });
  b.addEventListener('click', () => { hideToast(); run(); });
  toast.append(Object.assign(document.createElement('span'), { textContent: text }), b);
  toast.hidden = false; toastGone = setTimeout(hideToast, 8000);
}

/* Front page */
let find = { tags: [], q: '' };
function front(tags, q) {
  open = null; document.title = 'Nosh';
  const used = new Set(index.recipes.flatMap(r => r.tags)), errors = index.problems.filter(p => p.level === 'error');
  find = { tags: tags.filter(t => used.has(t)), q };
  app.innerHTML = `<div class="front">
    ${errors.length ? `<details class="notice"><summary>${plural(errors.length, 'thing')} to fix in the recipe files</summary><ul>${errors.map(p => `<li><b>${esc(p.file)}</b><br>${esc(p.message)}</li>`).join('')}</ul></details>` : ''}
    <div class="find">
      <label class="hidden" for="search">Search recipes and ingredients</label>
      <input id="search" type="search" placeholder="Search recipes" autocomplete="off" enterkeyhint="search" value="${esc(q)}">
      <details class="filter"${wide.matches || tagsOpen ? ' open' : ''}><summary></summary><nav class="tags" aria-label="Filter by tag"></nav>
        <p class="done"><button class="action" type="button" data-show-results></button></p></details>
    </div>
    <section class="results"></section></div>`;
  results(); footer();
}
// Everything that depends on the search and the chosen tags. The search box itself is left alone, so typing isn't interrupted.
function results() {
  const { tags: chosen, q } = find, all = index.recipes, shown = all.filter(r => matches(r, find));
  const known = new Set(groups.flatMap(g => g.tags)), used = new Set(all.flatMap(r => r.tags));
  const other = [...used].filter(t => !known.has(t)).sort();
  const sections = [...groups, { name: 'Other', tags: other }].map(g => ({ ...g, tags: g.tags.filter(t => used.has(t)) })).filter(g => g.tags.length);
  const chip = t => {
    const on = chosen.includes(t), any = all.some(r => matches(r, { q, tags: [...chosen, t] }));
    return `<li><button class="chip" type="button" data-tag="${esc(t)}" aria-pressed="${on}"${!on && !any ? ' disabled' : ''}>${esc(t)}</button></li>`;
  };
  const about = [q.trim() && `matching “${q.trim()}”`, chosen.length && `tagged ${chosen.join(' and ')}`].filter(Boolean).join(', ');
  const title = about ? `${plural(shown.length, 'recipe')} ${about}` : 'All recipes';
  app.querySelector('.filter summary').textContent = `Filter by tag${chosen.length ? ` (${chosen.length} chosen)` : ''}`;
  app.querySelector('.tags').innerHTML = sections.map(g => `<section><h2>${esc(g.name)}</h2><ul class="chips">${g.tags.map(chip).join('')}</ul></section>`).join('');
  app.querySelector('[data-show-results]').textContent = shown.length ? `Show ${plural(shown.length, 'recipe')}` : 'No recipes match';
  app.querySelector('.results').innerHTML = `
    <div class="found"><h1 tabindex="-1">${esc(title)}</h1>${about ? '<button class="link" type="button" data-clear>Clear</button>' : ''}</div>
    <ul class="list">${shown.map(r => `<li><a href="#/recipe/${r.id}"><strong>${esc(r.title)}</strong><span class="time">${formatMinutes(r.minutes)}${r.timeIncomplete ? '+' : ''}</span><span class="what">${esc(r.description)}</span><span class="serves">Serves ${esc(r.servings.replace(/\s*\(.*\)$/, ''))}</span></a></li>`).join('')}</ul>
    ${all.length ? shown.length ? '' : '<p class="message">Nothing matches. Try fewer words, or clear the search and tags.</p>' : '<p class="message">There are no recipes yet. Add one to the recipes folder and it will appear here.</p>'}`;
  return title;
}
function refind(change) {
  find = { ...find, ...change };
  const p = [find.tags.length && `tags=${find.tags.map(encodeURIComponent).join(',')}`, find.q.trim() && `q=${encodeURIComponent(find.q.trim())}`].filter(Boolean).join('&');
  history.replaceState(null, '', p ? `#/?${p}` : '#/'); shownHash = location.hash;
  say(results());
}

/* Recipe page */
const inline = s => esc(convertText(s, units))
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/\[([^\]]+)\]\((https?:[^)\s]+|&#35;\/[^)\s]+|#\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
const prose = text => blocks(text).map(b => {
  if (b.type === 'h3') return `<h3>${inline(b.text)}</h3>`;
  if (b.type === 'p') return `<p>${inline(b.text)}</p>`;
  return `<${b.type}>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</${b.type}>`;
}).join('');
const words = i => `<b class="text amount">${esc(i.amount)}</b> <span class="text">${esc(i.name)}${i.prep ? `<i>, ${esc(convertText(i.prep, units))}</i>` : ''}</span>`;

// Phones and tablets get the share menu; computers save the file.
const canShareFiles = matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] });
const pdfLabel = () => (canShareFiles ? 'Share as PDF' : 'Save as PDF');
let pdfWaiting = null;            // a PDF that was made, but the phone wants another tap before sharing it
async function pdf(button) {
  const say = (text, reset) => { button.textContent = text; if (reset) setTimeout(() => { button.textContent = pdfLabel(); }, 4000); };
  button.disabled = true;
  try {
    let file = pdfWaiting; pdfWaiting = null;
    if (!file) {
      say('Making the PDF…');
      file = await makePdf(open.recipe, { units, site: siteUrl(), link: `${siteUrl()}#/recipe/${open.id}` });
    }
    if (!canShareFiles) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return say('PDF saved', true);
    }
    try { await navigator.share({ files: [file], title: open.recipe.title }); say(pdfLabel()); }
    catch (e) { if (e.name === 'NotAllowedError') { pdfWaiting = file; say('PDF ready. Tap to share'); } else say(pdfLabel()); }
  } catch { say('Couldn’t make the PDF. Try again', true); }
  finally { button.disabled = false; }
}

function show() {
  pdfWaiting = null;
  const { id, file, recipe: r } = open, done = new Set(store.get(`done:${id}`, []));
  const box = key => `<input type="checkbox" data-key="${esc(key)}"${done.has(key) ? ' checked' : ''}>`;
  const finish = (key, label, about) => `<label class="finish">${label}<span class="hidden"> with ${esc(about)}</span>${box(key)}</label>`;
  const fold = key => (done.has(key) ? ' folded' : '');
  const totals = addUp(r.steps.flatMap(s => s.ingredients), units), half = Math.ceil(totals.length / 2);
  const prep = r.steps.map((s, n) => [s, n]).filter(([s]) => s.ingredients.length);
  const related = r.related.map(x => index.recipes.find(y => y.id === x)).filter(Boolean);
  document.title = `${r.title} – Nosh`;
  app.innerHTML = `<article class="recipe">
    <h1>${esc(r.title)}</h1>
    ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ''}
    <dl class="facts"><div><dt>Serves</dt><dd>${esc(r.servings)}</dd></div><div><dt>Total time</dt><dd>${r.timeIncomplete ? 'at least ' : ''}${formatMinutes(r.minutes)}</dd></div></dl>
    <ul class="chips" aria-label="Tags">${r.tags.map(t => `<li><a class="chip" href="#/?tags=${encodeURIComponent(t)}">${esc(t)}</a></li>`).join('')}</ul>
    <p class="actions"><button class="action" type="button" data-pdf>${pdfLabel()}</button></p>
    <nav class="jump" aria-label="Parts of this recipe"><button type="button" data-jump="ingredients">Ingredients</button><button type="button" data-jump="prep">Mise en place</button><button type="button" data-jump="steps">Steps</button><button type="button" class="clear" data-clear-ticks aria-label="Clear ticks">Clear<span class="long"> ticks</span></button></nav>

    <section class="part${fold('all:ingredients')}" id="ingredients"><header><h2>Ingredients</h2>${finish('all:ingredients', 'Got it all', 'ingredients')}</header>
      <div class="totals">${[totals.slice(0, half), totals.slice(half)].map(list => `<ul class="items">${list.map(i => `<li><label>${box('i:' + i.key)}${words(i)}</label></li>`).join('')}</ul>`).join('')}</div></section>

    <section class="part${fold('all:prep')}" id="prep"><header><h2>Mise en place</h2><p>Portion these before you start</p>${finish('all:prep', 'All ready', 'mise en place')}</header>
      <div class="trays">${prep.map(([s, n]) => `<section class="tray"><h3>${n + 1}. ${esc(s.title)}</h3><ul class="items">${s.ingredients.map((i, k) => `<li><label>${box(`p:${s.title}:${k}:${i.raw}`)}${words(formatIngredient(i, units))}</label></li>`).join('')}</ul></section>`).join('')}</div></section>

    <section class="part" id="steps"><header><h2>Steps</h2></header>
      ${r.steps.map((s, n) => `<section class="step${fold('s:' + s.title)}"><header><h3>${n + 1}. ${esc(s.title)}</h3>${!s.minutes ? '' : `<span class="mins">${formatMinutes(s.minutes)}</span>`}${finish('s:' + s.title, 'Done', s.title)}</header>
        <div class="body${s.ingredients.length ? ' split' : ''}">${s.ingredients.length ? `<ul class="uses items">${s.ingredients.map(i => `<li>${words(formatIngredient(i, units))}</li>`).join('')}</ul>` : ''}<div class="prose">${prose(s.text)}</div></div></section>`).join('')}</section>
    ${r.notes ? `<section class="part"><h2>Notes</h2><div class="prose">${prose(r.notes)}</div></section>` : ''}
    ${related.length ? `<section class="part"><h2>Related recipes</h2><ul class="related">${related.map(x => `<li><a href="#/recipe/${x.id}">${esc(x.title)}</a></li>`).join('')}</ul></section>` : ''}
  </article>`;
  footer(file);
}

/* About page */
const siteUrl = () => new URL('.', location.href.split('#')[0]).href.replace(/\?.*$/, '');
function about() {
  open = null; document.title = 'About – Nosh';
  const b = index.build, when = new Date(b.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  app.innerHTML = `<article class="recipe about">
    <h1>About Nosh</h1>
    <p class="lead">${plural(index.recipes.length, 'recipe')}, with shopping totals, a prep list and steps you can tick off as you cook.</p>
    <section class="part"><h2>Share it</h2>
      <div class="share"><img src="qr.svg" alt="QR code that opens this site" width="240" height="240">
        <div class="prose"><p>Point a phone camera at the code to open the site, or send the link.</p>
        <p><a href="${esc(siteUrl())}">${esc(siteUrl().replace(/^https?:\/\/|\/$/g, ''))}</a></p>
        <p><button class="action" type="button" data-share>${navigator.share ? 'Share link' : 'Copy link'}</button></p></div></div></section>
    <section class="part"><h2>Put it on your phone</h2>
      <div class="prose"><p><strong>iPhone or iPad:</strong> open the site in Safari, tap Share, then Add to Home Screen.</p>
      <p><strong>Android:</strong> open the site in Chrome, tap the ⋮ menu, then Add to Home screen or Install app.</p>
      <p>It keeps a copy of every recipe, so it works without a signal.</p></div></section>
    <section class="part"><h2>Version</h2>
      <div class="prose"><p><strong>${esc(b.version)}</strong>, published ${when}${index.repo && b.commit ? ` (<a href="https://github.com/${esc(index.repo)}/commit/${esc(b.commit)}">see what changed</a>)` : ''}</p></div></section>
  </article>`;
  footer();
}
async function share(button) {
  const url = siteUrl();
  if (navigator.share) { try { await navigator.share({ title: 'Nosh', url }); } catch { /* closed without sharing */ } return; }
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; }
  catch { button.textContent = 'Couldn’t copy. Select the link instead'; }
  setTimeout(() => { button.textContent = 'Copy link'; }, 3000);
}

const problem = text => { open = null; app.innerHTML = `<div class="message"><p>${text}</p><p><a href="#/">See all recipes</a></p></div>`; };

async function footer(file) {
  const base = index.repo && `https://github.com/${index.repo}`;
  const info = '<a href="#/about">About</a>';
  if (!base) { foot.innerHTML = info; return; }
  foot.innerHTML = file
    ? `<a href="${esc(`${base}/edit/main/recipes/${encodeURIComponent(file)}`)}">Edit this recipe</a>${info}`
    : `<a href="${base}/new/main/recipes?filename=new-recipe.md" data-new>Add a recipe</a><a href="${base}/edit/main/conversions.md">Edit conversions</a><a href="${base}/edit/main/tags.md">Edit tag groups</a>${info}`;
  if (!file) try {
    const template = await (await load('recipes/_template.md')).text(), a = foot.querySelector('[data-new]');
    if (a) a.href += `&value=${encodeURIComponent(template)}`;
  } catch { /* the plain link still works */ }
}

/* Moving around */
let shownHash = null;             // the page on screen, as opposed to one still loading
async function route() { await go(); shownHash = location.hash; stayAwake(); }
async function go() {
  const hash = location.hash.slice(1) || '/', [path, query = ''] = hash.split('?');
  if (path === '/about') return about();
  const m = path.match(/^\/recipe\/(.+)$/);
  const params = new URLSearchParams(query);
  if (!m) return front((params.get('tags') || '').split(',').filter(Boolean), params.get('q') || '');
  const entry = index.recipes.find(r => r.id === decodeURIComponent(m[1]));
  if (!entry) return problem('That recipe isn’t here. It may have been renamed or removed.');
  try {
    const recipe = parseRecipe(await (await load(`recipes/${encodeURIComponent(entry.file)}`)).text());
    if (location.hash.slice(1) !== hash) return;     // moved on while it was loading
    open = { id: entry.id, file: entry.file, recipe }; show();
    prepare().catch(() => { /* tried again when the button is tapped */ });
  } catch { problem('This recipe couldn’t be loaded. Check your connection and try again.'); }
}
// Remembers how far down each page was, so that Back (or a reload) returns to the same place. Following a link starts at the top.
const places = (() => { try { return JSON.parse(sessionStorage.getItem('places')) || {}; } catch { return {}; } })();
history.scrollRestoration = 'manual';
let followed = false;
addEventListener('scroll', () => { if (shownHash === location.hash) places[shownHash] = Math.round(scrollY); }, { passive: true });
addEventListener('pagehide', () => { try { sessionStorage.setItem('places', JSON.stringify(places)); } catch { /* not saved */ } });
addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (a.hash === location.hash) scrollTo(0, 0); else followed = true;      // already there: just go back to the top
}, true);
addEventListener('hashchange', async () => {
  const link = followed; followed = false; hideToast();
  await route();
  if (link) { scrollTo(0, 0); app.focus({ preventScroll: true }); } else scrollTo(0, places[location.hash] || 0);
});
app.addEventListener('input', e => { if (e.target.id === 'search') refind({ q: e.target.value }); });
app.addEventListener('keydown', e => { if (e.target.id === 'search' && e.key === 'Enter') e.target.blur(); });

/* Keeps the screen on while a recipe is open */
let awake = null;
async function stayAwake() {
  if (!open) { awake?.release().catch(() => {}); awake = null; return; }
  if (document.visibilityState !== 'visible' || (awake && !awake.released)) return;
  try { awake = await navigator.wakeLock?.request('screen') ?? null; if (!open) stayAwake(); } catch { /* not allowed, for example on low battery */ }
}
document.addEventListener('visibilitychange', stayAwake);

app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tag) {
    const t = b.dataset.tag;
    refind({ tags: find.tags.includes(t) ? find.tags.filter(x => x !== t) : [...find.tags, t] });
    app.querySelector(`[data-tag="${CSS.escape(t)}"]`)?.focus({ preventScroll: true });
  } else if ('clear' in b.dataset) {
    app.querySelector('#search').value = ''; refind({ tags: [], q: '' }); app.querySelector('.found h1').focus({ preventScroll: true });
  } else if ('showResults' in b.dataset) {
    tagsOpen = false; app.querySelector('.filter').open = false; scrollTo(0, 0); app.querySelector('.found h1').focus({ preventScroll: true });
  }
  else if (b.dataset.jump) document.getElementById(b.dataset.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if ('share' in b.dataset) share(b);
  else if ('pdf' in b.dataset) pdf(b);
  else if ('clearTicks' in b.dataset) {
    const key = `done:${open.id}`, before = store.get(key, []);
    if (!before.length) return;
    store.set(key, []); show(); app.querySelector('.clear').focus({ preventScroll: true });
    showToast('Ticks cleared', 'Undo', () => { store.set(key, [...new Set([...before, ...store.get(key, [])])]); if (open) show(); });
  }
});
app.addEventListener('change', e => {
  const key = e.target.dataset.key; if (!key || !open) return;
  const done = new Set(store.get(`done:${open.id}`, []));
  if (e.target.checked) done.add(key); else done.delete(key);
  store.set(`done:${open.id}`, [...done]);
  if (e.target.closest('.finish')) e.target.closest('section').classList.toggle('folded', e.target.checked);
});

app.addEventListener('toggle', e => { if (e.target.matches('.filter') && !wide.matches) tagsOpen = e.target.open; }, true);
wide.addEventListener('change', () => { const f = app.querySelector('.filter'); if (f) f.open = wide.matches || tagsOpen; });

/* Installed app: keep a copy on the device for when there is no signal */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* works online without it */ });

/* Settings */
for (const input of document.querySelectorAll('[name="units"]')) {
  input.checked = input.value === units;
  input.addEventListener('change', () => { units = input.value; store.set('units', units); if (open) { const y = scrollY; show(); scrollTo(0, y); } });
}
const themeButton = document.querySelector('.theme'), device = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme || (device.matches ? 'dark' : 'light')) === 'dark';
const label = () => {
  document.querySelector('meta[name="theme-color"]').content = isDark() ? '#121a2e' : '#f3f6fb';
  themeButton.textContent = isDark() ? 'Go light' : 'Go dark'; themeButton.title = `Use the ${isDark() ? 'light' : 'dark'} theme`; };
themeButton.addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* not saved */ } label(); });
device.addEventListener('change', label); label();

try {
  const [i, tags, conversions] = await Promise.all([load('index.json').then(r => r.json()), load('tags.md').then(r => r.text()), load('conversions.md').then(r => r.text())]);
  index = i; groups = parseTagGroups(tags); loadConversions(conversions); await route(); scrollTo(0, places[location.hash] || 0);
} catch { app.innerHTML = '<p class="message">The recipes couldn’t be loaded. Check your connection and refresh the page.</p>'; }
