import { parseRecipe, parseTagGroups, formatMinutes, blocks } from './recipe.js';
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

/* Front page */
function front(chosen) {
  open = null; document.title = 'Nosh';
  const all = index.recipes, has = (r, tags) => tags.every(t => r.tags.includes(t));
  const known = new Set(groups.flatMap(g => g.tags)), used = new Set(all.flatMap(r => r.tags));
  chosen = chosen.filter(t => used.has(t));
  const shown = all.filter(r => has(r, chosen));
  const other = [...used].filter(t => !known.has(t)).sort();
  const sections = [...groups, { name: 'Other', tags: other }].map(g => ({ ...g, tags: g.tags.filter(t => used.has(t)) })).filter(g => g.tags.length);
  const chip = t => {
    const on = chosen.includes(t), n = all.filter(r => has(r, [...chosen, t])).length;
    return `<li><button class="chip" type="button" data-tag="${esc(t)}" aria-pressed="${on}"${!on && !n ? ' disabled' : ''}>${esc(t)}</button></li>`;
  };
  const errors = index.problems.filter(p => p.level === 'error');
  app.innerHTML = `<div class="front">
    ${errors.length ? `<details class="notice"><summary>${plural(errors.length, 'thing')} to fix in the recipe files</summary><ul>${errors.map(p => `<li><b>${esc(p.file)}</b><br>${esc(p.message)}</li>`).join('')}</ul></details>` : ''}
    <details class="filter"${wide.matches || tagsOpen ? ' open' : ''}><summary>Filter by tag${chosen.length ? ` (${chosen.length} chosen)` : ''}</summary><nav class="tags" aria-label="Filter by tag">${sections.map(g => `<section><h2>${esc(g.name)}</h2><ul class="chips">${g.tags.map(chip).join('')}</ul></section>`).join('')}</nav></details>
    <section>
      <div class="found"><h1 aria-live="polite">${chosen.length ? `${plural(shown.length, 'recipe')} tagged ${esc(chosen.join(' and '))}` : 'All recipes'}</h1>${chosen.length ? '<button class="link" type="button" data-clear-tags>Clear tags</button>' : ''}</div>
      <ul class="list">${shown.map(r => `<li><a href="#/recipe/${r.id}"><strong>${esc(r.title)}</strong><span class="time">${formatMinutes(r.minutes)}${r.timeIncomplete ? '+' : ''}</span><span class="what">${esc(r.description)}</span><span class="serves">Serves ${esc(r.servings.replace(/\s*\(.*\)$/, ''))}</span></a></li>`).join('')}</ul>
      ${all.length ? '' : '<p class="message">There are no recipes yet. Add one to the recipes folder and it will appear here.</p>'}
    </section></div>`;
  footer();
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
    <nav class="jump" aria-label="Parts of this recipe"><button type="button" data-jump="ingredients">Ingredients</button><button type="button" data-jump="prep">Prep</button><button type="button" data-jump="steps">Steps</button><button type="button" class="clear" data-clear-ticks>Clear ticks</button></nav>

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
async function route() {
  const hash = location.hash.slice(1) || '/', [path, query = ''] = hash.split('?');
  if (path === '/about') return about();
  const m = path.match(/^\/recipe\/(.+)$/);
  if (!m) return front((new URLSearchParams(query).get('tags') || '').split(',').filter(Boolean));
  const entry = index.recipes.find(r => r.id === decodeURIComponent(m[1]));
  if (!entry) return problem('That recipe isn’t here. It may have been renamed or removed.');
  try {
    const recipe = parseRecipe(await (await load(`recipes/${encodeURIComponent(entry.file)}`)).text());
    if (location.hash.slice(1) !== hash) return;     // moved on while it was loading
    open = { id: entry.id, file: entry.file, recipe }; show();
    prepare().catch(() => { /* tried again when the button is tapped */ });
  } catch { problem('This recipe couldn’t be loaded. Check your connection and try again.'); }
}
addEventListener('hashchange', async e => {
  const page = u => u.split('#')[1]?.split('?')[0] || '/';
  await route();
  if (page(e.oldURL) !== page(e.newURL)) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
});

app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tag) {
    const now = [...app.querySelectorAll('.chip[aria-pressed="true"]')].map(x => x.dataset.tag);
    const next = now.includes(b.dataset.tag) ? now.filter(t => t !== b.dataset.tag) : [...now, b.dataset.tag];
    history.replaceState(null, '', next.length ? `#/?tags=${next.map(encodeURIComponent).join(',')}` : '#/');
    front(next); app.querySelector(`[data-tag="${CSS.escape(b.dataset.tag)}"]`)?.focus({ preventScroll: true });
  } else if ('clearTags' in b.dataset) { history.replaceState(null, '', '#/'); front([]); }
  else if (b.dataset.jump) document.getElementById(b.dataset.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if ('share' in b.dataset) share(b);
  else if ('pdf' in b.dataset) pdf(b);
  else if ('clearTicks' in b.dataset) { store.set(`done:${open.id}`, []); show(); }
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
  themeButton.textContent = isDark() ? 'Light' : 'Dark'; themeButton.setAttribute('aria-label', `Use the ${isDark() ? 'light' : 'dark'} theme`); };
themeButton.addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* not saved */ } label(); });
device.addEventListener('change', label); label();

try {
  const [i, tags, conversions] = await Promise.all([load('index.json').then(r => r.json()), load('tags.md').then(r => r.text()), load('conversions.md').then(r => r.text())]);
  index = i; groups = parseTagGroups(tags); loadConversions(conversions); await route();
} catch { app.innerHTML = '<p class="message">The recipes couldn’t be loaded. Check your connection and refresh the page.</p>'; }
