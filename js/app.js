import { parseRecipe, parseTagGroups, formatMinutes, blocks, matches, respell, usedIn, readServings, showServings, forServings, writtenFor, shoppingText, listonicItems, intoColumns } from './recipe.js';
import { loadConversions, formatIngredient, addUp, toGather, convertText } from './units.js';
import { prepare, makePdf } from './pdf.js';

const app = document.getElementById('app'), foot = document.getElementById('foot');
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: carry on without saving */ } },
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// The version of the page itself, filled in when it is published.
const build = (() => { try { return JSON.parse(document.querySelector('meta[name="build"]').content); } catch { return null; } })();
// Files come from this version's own folder (see scripts/build.mjs), or from outside it if that folder has been replaced.
const load = async path => {
  const get = p => fetch(p, { cache: 'no-cache' });
  let r = await get(build ? `v${build.version}/${path}` : path);
  if (build && r.status === 404) r = await get(path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let units = ['metric', 'uk', 'us'].includes(store.get('units')) ? store.get('units') : 'metric';
const wide = matchMedia('(min-width: 66rem)'), middling = matchMedia('(min-width: 44rem)');
let tagsOpen = false;             // whether the full list of tags is showing
let carrying = null;              // the recipe opened from “Carry on”, which has already said the ticks are wanted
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

const makes = (r, n) => { const s = showServings(readServings(r.servings), n); return `${s.word} ${s.amount}`; };

/* Servings: how many each recipe is being made for on this device. The recipe page and the shopping list share it. */
const servingsOf = r => store.get(`serves:${r.id}`, null) || readServings(r.servings).base;
const stepper = (r, title) => {
  const y = readServings(r.servings), n = servingsOf(r), { word, amount, note } = showServings(y, n);
  const button = (by, sign, label) => `<button class="round" type="button" data-serves="${esc(r.id)}" data-by="${by}" aria-label="${label}${title ? ` of ${esc(title)}` : ''}"${n + by < 1 ? ' disabled' : ''}>${sign}</button>`;
  return `<div class="serves"><span class="soft">${word}</span>${y.base ? button(-y.step, '−', 'Fewer') : ''}<b>${esc(amount)}</b>${y.base ? button(y.step, '+', 'More') : ''}${note ? `<span class="soft">${esc(note)}</span>` : ''}</div>`;
};

/* Pantry list (“shopping” in the code): the recipes on it, and what has been ticked off */
const shopping = () => store.get('shopping', []).filter(id => index.recipes.some(r => r.id === id));
const recipeText = new Map();     // recipe files already read, so changing a number doesn't fetch them again
async function readRecipe(entry) {
  const recipe = parseRecipe(await (await load(`recipes/${encodeURIComponent(entry.file)}`)).text());
  recipeText.set(entry.id, recipe); return recipe;
}
function shoppingCount() {
  const n = shopping().length, a = document.querySelector('.shop');
  a.innerHTML = `Pantry${n ? ` <b>${n}</b>` : ''}`; a.setAttribute('aria-label', `Pantry list${n ? `, ${plural(n, 'recipe')}` : ''}`);
}
// More is needed of these, so a tick from before no longer means it has all been bought.
function needMore(id) {
  const recipe = recipeText.get(id); if (!recipe) return;
  const keys = new Set(addUp(recipe.steps.flatMap(s => s.ingredients), units).map(i => i.key));
  store.set('bought', store.get('bought', []).filter(k => !keys.has(k)));
}
function setShopping(ids) { store.set('shopping', ids); if (!ids.length) store.set('bought', []); shoppingCount(); }
function setServings(id, n) {
  const entry = index.recipes.find(r => r.id === id), base = readServings(entry.servings).base, before = servingsOf(entry);
  store.set(`serves:${id}`, n === base ? null : n);
  if (n > before) needMore(id);
  if (open) show(); else shoppingPage();
  say(`${entry.title}: ${makes(entry, n)}`);
}

/* Front page */
let find = { tags: [], q: '' };
let sort = store.get('sort', 'time') === 'name' ? 'name' : 'time';
const SHORTCUTS = ['quick', 'favourites'];
const STAR = '<svg class="star" role="img" aria-label="Favourite" viewBox="0 0 20 20"><path d="M10 1.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L10 15.100 4.700 18l1.100-6L1.400 7.800l6-.8z"/></svg>';
const CHEVRON = '<svg class="chevron" aria-hidden="true" viewBox="0 0 13 9"><path d="M2 2l4.500 4.500L11 2"/></svg>';
const CROSS = '<svg aria-hidden="true" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg>';
const columnCount = () => (wide.matches ? 3 : middling.matches ? 2 : 1);

// The recipe someone is part-way through, if they ticked something in the last two days.
function unfinished() {
  const going = index.recipes.map(r => ({ r, at: store.get(`at:${r.id}`, 0), done: store.get(`done:${r.id}`, []) }))
    .map(x => ({ ...x, steps: x.done.filter(k => k.startsWith('s:')).length }))
    .filter(x => x.done.length && x.steps < x.r.steps && Date.now() - x.at < 48 * HOURS).sort((a, b) => b.at - a.at)[0];
  return going ? `<a class="going" href="#/recipe/${going.r.id}" data-carrying="${esc(going.r.id)}"><span><b>Carry on:</b> ${esc(going.r.title)}${going.steps ? `, ${going.steps} of ${plural(going.r.steps, 'step')} done` : ''}</span>${CHEVRON}</a>` : '';
}
function front(tags, q) {
  open = null; document.title = 'Nosh';
  const used = new Set(index.recipes.flatMap(r => r.tags)), errors = index.problems.filter(p => p.level === 'error');
  find = { tags: tags.filter(t => used.has(t)), q };
  app.innerHTML = `<div class="front">
    ${errors.length ? `<details class="notice"><summary>${plural(errors.length, 'thing')} to fix in the recipe files</summary><ul>${errors.map(p => `<li><b>${esc(p.file)}</b><br>${esc(p.message)}</li>`).join('')}</ul></details>` : ''}
    <div class="find">
      <label class="hidden" for="search">Search recipes and ingredients</label>
      <input id="search" type="search" placeholder="Search recipes or ingredients" autocomplete="off" enterkeyhint="search" value="${esc(q)}">
      <div class="chips picks"></div>
    </div>
    <section id="alltags" class="tray alltags" aria-label="All tags"${tagsOpen ? '' : ' hidden'}><div class="tags"></div><p class="done"><button class="action" type="button" data-show-results></button></p></section>
    <div class="carry">${unfinished()}</div>
    <section class="results"></section></div>`;
  results(); footer();
}
// Everything that depends on the search, the chosen tags and the order. The search box itself is left alone, so typing isn't interrupted.
function results() {
  const { tags: chosen } = find, all = index.recipes;
  const better = all.some(r => matches(r, { q: find.q })) ? null : respell(find.q, all), q = better ?? find.q;
  const shown = all.filter(r => matches(r, { tags: chosen, q }));          // the list arrives in A–Z order
  if (sort === 'time') shown.sort((a, b) => a.minutes - b.minutes);
  const used = new Set(all.flatMap(r => r.tags)), known = new Set(groups.flatMap(g => g.tags));
  const tagGroups = [...groups, { name: 'Other', tags: [...used].filter(t => !known.has(t)).sort() }].map(g => ({ ...g, tags: g.tags.filter(t => used.has(t)) })).filter(g => g.tags.length);
  const chip = (t, name = t) => {
    const on = chosen.includes(t), any = on || all.some(r => matches(r, { q, tags: [...chosen, t] }));
    return `<button class="chip" type="button" data-tag="${esc(t)}" aria-pressed="${on}"${any ? '' : ' disabled'}>${esc(name)}</button>`;
  };
  const about = [q.trim() && `matching “${q.trim()}”`, chosen.length && `tagged ${chosen.join(' and ')}`].filter(Boolean).join(', ');
  const count = plural(shown.length, 'recipe');

  app.querySelector('.picks').innerHTML = `${SHORTCUTS.filter(t => used.has(t)).map(t => chip(t, t[0].toUpperCase() + t.slice(1))).join('')}
    <button class="chip" type="button" data-all-tags aria-expanded="${tagsOpen}" aria-controls="alltags">All tags${CHEVRON}</button>
    ${chosen.filter(t => !SHORTCUTS.includes(t)).map(t => `<button class="chip picked" type="button" data-tag="${esc(t)}" aria-label="Remove ${esc(t)}">${esc(t)}${CROSS}</button>`).join('')}`;
  app.querySelector('.tags').innerHTML = tagGroups.map(g => `<section><h2>${esc(g.name)}</h2><div class="chips">${g.tags.map(t => chip(t)).join('')}</div></section>`).join('');
  app.querySelector('[data-show-results]').textContent = shown.length ? `Show ${count}` : 'No recipes match';
  app.querySelector('.carry').hidden = !!about;

  const line = r => {
    const cut = r.title.lastIndexOf(' ') + 1, uses = usedIn(r, q);         // the star stays on the same line as the last word
    return `<li><a href="#/recipe/${r.id}"><span class="name">${esc(r.title.slice(0, cut))}<span class="last">${esc(r.title.slice(cut))}${r.tags.includes('favourites') ? STAR : ''}</span>${uses ? `<span class="uses-it">Uses ${esc(uses)}</span>` : ''}</span><span class="time">${formatMinutes(r.minutes)}${r.timeIncomplete ? '+' : ''}</span></a></li>`;
  };
  const sections = index.sections.map(name => ({ name, items: shown.filter(r => r.section === name) })).filter(s => s.items.length);
  const order = (key, name) => `<label><input type="radio" name="sort" value="${key}"${sort === key ? ' checked' : ''}><span>${name}</span></label>`;
  app.querySelector('.results').innerHTML = `
    <div class="found"><h1 tabindex="-1">${esc(count)}${q.trim() ? ` matching “${esc(q.trim())}”` : ''}</h1>${about ? '<button class="link" type="button" data-clear>Clear</button>' : ''}
      <fieldset class="units order"><legend class="hidden">Order within each section</legend>${order('time', 'Quickest')}${order('name', 'A–Z')}</fieldset></div>
    ${better ? `<p class="respelt">Nothing matches “${esc(find.q.trim())}”, so this is for “${esc(better)}”.</p>` : ''}
    <div class="contents">${intoColumns(sections, columnCount()).map(c => `<div>${c.map(s => `<section><h2>${esc(s.name)}</h2><ul class="list">${s.items.map(line).join('')}</ul></section>`).join('')}</div>`).join('')}</div>
    ${all.length ? shown.length ? '' : '<p class="message">Nothing matches. Try fewer words, or clear the search and tags.</p>' : '<p class="message">There are no recipes yet. Add one to the recipes folder and it will appear here.</p>'}`;
  return about ? `${count} ${about}` : 'All recipes';
}
function showTags(on) {
  tagsOpen = on; app.querySelector('#alltags').hidden = !on; app.querySelector('[data-all-tags]').setAttribute('aria-expanded', on);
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
      const { id, recipe } = open, servings = servingsOf(index.recipes.find(r => r.id === id));
      file = await makePdf(forServings(recipe, servings), { units, servings, site: siteUrl(), link: `${siteUrl()}#/recipe/${open.id}` });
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

// A part that is finished folds away. Its heading then becomes a button, for another look without unticking it.
const heading = (level, title, folded, peeking = false) => `<h${level} data-title="${esc(title)}">${folded ? `<button class="peek" type="button" aria-expanded="${peeking}">${esc(title)}</button>` : esc(title)}</h${level}>`;
function fold(section, on) {
  const h = section.querySelector('header [data-title]'), bar = app.querySelector('.jump').offsetHeight;
  section.classList.toggle('folded', on); section.classList.remove('peeking');
  h.outerHTML = heading(h.tagName[1], h.dataset.title, on);
  const top = section.getBoundingClientRect().top;                 // it was ticked from further down: keep it, and what comes next, in view
  if (on && top < bar) scrollBy(0, top - bar);
}
const HOURS = 3600000;
function when(time) {
  if (!time) return 'last time';
  const d = new Date(time), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / (24 * HOURS));
  return days < 1 ? `earlier today` : days === 1 ? 'yesterday' : `on ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
}
const allStepsDone = (r, done) => r.steps.every(s => done.has('s:' + s.title));
function saveTicks(done) { store.set(`done:${open.id}`, [...done]); store.set(`at:${open.id}`, Date.now()); }
function clearTicks() {
  const { id } = open, key = `done:${id}`, before = store.get(key, []);
  open.ask = false; store.set(key, []); show();
  if (before.length) showToast('Ticks cleared', 'Undo', () => { store.set(key, [...new Set([...before, ...store.get(key, [])])]); if (open?.id === id) show(); });
}
// What depends on the ticks but isn't a tick box
function afterTicks() {
  const done = new Set(store.get(`done:${open.id}`, []));
  app.querySelector('.clear').hidden = !done.size;
  app.querySelector('.finished').hidden = !allStepsDone(open.recipe, done);
}

function show() {
  pdfWaiting = null;
  const { id, file, recipe: written } = open, entry = index.recipes.find(x => x.id === id), n = servingsOf(entry);
  const r = forServings(written, n), y = readServings(r.servings), listed = shopping().includes(id), done = new Set(store.get(`done:${id}`, []));
  const box = key => `<input type="checkbox" data-key="${esc(key)}"${done.has(key) ? ' checked' : ''}>`;
  const finish = (key, label, about) => `<label class="finish">${label}<span class="hidden"> with ${esc(about)}</span>${box(key)}</label>`;
  const folded = key => (done.has(key) ? ' folded' : '');
  const totals = addUp(r.steps.flatMap(s => s.ingredients), units), half = Math.ceil(totals.length / 2);
  const prep = r.steps.map((s, n) => [s, n]).filter(([s]) => s.ingredients.length);
  const related = r.related.map(x => index.recipes.find(y => y.id === x)).filter(Boolean);
  document.title = `${r.title} – Nosh`;
  app.innerHTML = `<article class="recipe">
    <h1>${esc(r.title)}</h1>
    ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ''}
    <div class="facts">${stepper(entry)}<div><span class="soft">Total time</span> <b>${r.timeIncomplete ? 'at least ' : ''}${formatMinutes(r.minutes)}</b></div></div>
    ${y.base && n !== y.base ? `<p class="scaled">${esc(writtenFor(y))} <button class="link" type="button" data-written>Back to ${y.base}</button></p>` : ''}
    ${open.ask ? `<div class="tray ask"><p>${allStepsDone(r, done) ? 'You finished this' : 'You ticked off part of this'} ${when(store.get(`at:${id}`, 0))}.</p><p><button class="action" type="button" data-again>Start again</button><button class="link" type="button" data-carry-on>Keep the ticks</button></p></div>` : ''}
    <nav class="jump" aria-label="Parts of this recipe"><button type="button" data-jump="ingredients">Ingredients</button><button type="button" data-jump="prep">Mise en place</button><button type="button" data-jump="steps">Steps</button><button type="button" class="clear" data-clear-ticks${done.size ? '' : ' hidden'}>Clear ticks</button></nav>

    <section class="part${folded('all:ingredients')}" id="ingredients"><header>${heading(2, 'Ingredients', done.has('all:ingredients'))}${finish('all:ingredients', 'Got it all', 'ingredients')}</header>
      <p class="tolist">${listed ? '<a class="link" href="#/pantry">On your pantry list</a>' : '<button class="link" type="button" data-add>Add to pantry list</button>'}</p>
      <div class="totals">${[totals.slice(0, half), totals.slice(half)].map(list => `<ul class="items">${list.map(i => `<li><label>${box('i:' + i.key)}${words(i)}</label></li>`).join('')}</ul>`).join('')}</div></section>

    <section class="part${folded('all:prep')}" id="prep"><header>${heading(2, 'Mise en place', done.has('all:prep'))}<p>Portion these before you start</p>${finish('all:prep', 'All ready', 'mise en place')}</header>
      <div class="trays">${prep.map(([s, n]) => `<section class="tray"><h3>${n + 1}. ${esc(s.title)}</h3><ul class="items">${s.ingredients.map((i, k) => `<li><label>${box(`p:${s.title}:${k}:${i.raw}`)}${words(formatIngredient(i, units))}</label></li>`).join('')}</ul></section>`).join('')}</div></section>

    <section class="part" id="steps"><header><h2>Steps</h2></header>
      ${r.steps.map((s, n) => `<section class="step${folded('s:' + s.title)}"><header>${heading(3, `${n + 1}. ${s.title}`, done.has('s:' + s.title))}${!s.minutes ? '' : `<span class="mins">${formatMinutes(s.minutes)}</span>`}</header>
        <div class="body${s.ingredients.length ? ' split' : ''}">${s.ingredients.length ? `<ul class="uses items">${s.ingredients.map(i => `<li>${words(formatIngredient(i, units))}</li>`).join('')}</ul>` : ''}<div class="prose">${prose(s.text)}</div></div>${finish('s:' + s.title, 'Done', s.title)}</section>`).join('')}
      <div class="tray finished"${allStepsDone(r, done) ? '' : ' hidden'}><h3>All done. Enjoy!</h3><p><button class="action" type="button" data-again>Clear ticks for next time</button></p></div></section>
    ${r.notes ? `<section class="part"><h2>Notes</h2><div class="prose">${prose(r.notes)}</div></section>` : ''}
    ${related.length ? `<section class="part"><h2>Related recipes</h2><ul class="related">${related.map(x => `<li><a href="#/recipe/${x.id}">${esc(x.title)}</a></li>`).join('')}</ul></section>` : ''}
    <section class="part"><h2>Find more like this</h2><ul class="chips" aria-label="Tags">${r.tags.map(t => `<li><a class="chip" href="#/?tags=${encodeURIComponent(t)}">${esc(t)}</a></li>`).join('')}</ul></section>
    <p class="actions"><button class="action" type="button" data-pdf>${pdfLabel()}</button></p>
  </article>`;
  footer(file); whereabouts();
}

/* Shopping list page */
async function shoppingPage() {
  open = null; document.title = 'From the pantry – Nosh';
  const at = location.hash, entries = shopping().map(id => index.recipes.find(r => r.id === id));
  if (!entries.length) {
    app.innerHTML = '<article class="recipe"><h1>From the pantry</h1><p class="lead">Nothing on it yet. Open a recipe and choose “Add to pantry list”. Add several, and their ingredients are added together.</p><p class="actions"><a href="#/">See all recipes</a></p></article>';
    return footer();
  }
  try { await Promise.all(entries.filter(e => !recipeText.has(e.id)).map(readRecipe)); }
  catch { if (location.hash === at) problem('The pantry list couldn’t be loaded. Check your connection.', true); return; }
  if (location.hash !== at) return;
  const items = shoppingItems(entries), bought = new Set(store.get('bought', [])), half = Math.ceil(items.length / 2);
  app.innerHTML = `<article class="recipe shoppinglist"><h1>From the pantry</h1>
    <ul class="menu">${entries.map(e => `<li><a href="#/recipe/${e.id}">${esc(e.title)}</a>${stepper(e, e.title)}<button class="link" type="button" data-remove="${esc(e.id)}" aria-label="Remove ${esc(e.title)}">Remove</button></li>`).join('')}</ul>
    <section class="part"><h2>Gather these</h2>
      <div class="totals">${[items.slice(0, half), items.slice(half)].map(list => `<ul class="items">${list.map(i => `<li><label><input type="checkbox" data-buy="${esc(i.key)}"${bought.has(i.key) ? ' checked' : ''}>${words(i)}</label></li>`).join('')}</ul>`).join('')}</div></section>
    <p class="actions"><button class="action" type="button" data-send>${sendLabel}</button><button class="action" type="button" data-listonic>${LISTONIC}</button><button class="link" type="button" data-empty>Clear the list</button></p></article>`;
  footer();
}
const sendLabel = navigator.share ? 'Send the list' : 'Copy the list';
const shoppingItems = entries => toGather(entries.flatMap(e => forServings(recipeText.get(e.id), servingsOf(e)).steps.flatMap(s => s.ingredients)), units);
// Sends only what is still to get.
async function send(button) {
  const entries = shopping().map(id => index.recipes.find(r => r.id === id)), bought = new Set(store.get('bought', []));
  const text = shoppingText(entries.map(e => ({ title: e.title, servings: makes(e, servingsOf(e)).toLowerCase() })), shoppingItems(entries).filter(i => !bought.has(i.key)));
  if (navigator.share) { try { await navigator.share({ title: 'From the pantry', text }); } catch { /* closed without sharing */ } return; }
  try { await navigator.clipboard.writeText(text); button.textContent = 'List copied'; } catch { button.textContent = 'Couldn’t copy the list'; }
  setTimeout(() => { button.textContent = sendLabel; }, 3000);
}

/* Listonic: its own button (buttons.listonic.com) makes the link, kept out of sight behind ours. Nothing of Listonic's is
   loaded, and nothing is sent to it, until ours is tapped. */
const LISTONIC = 'Add to Listonic';
let listonic = null;              // { items, button }: the last link made, and what it was made for
const soon = (promise, ms = 10000) => Promise.race([promise, new Promise((_, no) => setTimeout(no, ms, new Error('too slow')))]);
function loadListonic() {
  if (window.ListonicButton) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://embed.listonic.com/v1/listonic-button.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('not loaded')); };
    document.head.append(s);
  });
}
async function sendToListonic(b) {
  const say3 = text => { b.textContent = text; say(text); setTimeout(() => { if (b.textContent === text) b.textContent = LISTONIC; }, 3000); };
  const entries = shopping().map(id => index.recipes.find(r => r.id === id)), bought = new Set(store.get('bought', []));
  const items = listonicItems(shoppingItems(entries).filter(i => !bought.has(i.key)));
  if (!items) return say3('Everything is ticked off');
  if (listonic?.items !== items) {
    b.disabled = true; b.textContent = 'Opening Listonic…';
    const button = document.createElement('div');
    try {
      await soon(loadListonic());
      listonic?.button.remove(); listonic = null;
      button.className = 'listonic-button'; button.hidden = true; button.style.display = 'none';
      button.dataset.items = items; button.dataset.name = 'Nosh';
      document.body.append(button);
      await soon(window.ListonicButton.initButton(button));
      if (/Android/i.test(navigator.userAgent) && !button.querySelector('a')) throw new Error('no link');
      listonic = { items, button };
    } catch { button.remove(); b.disabled = false; return say3('Couldn’t reach Listonic'); }
    b.disabled = false;
  }
  if (!b.isConnected) return;     // left the page while it was getting ready
  b.textContent = 'Open Listonic';    // stays, in case the browser stopped it from opening by itself
  (listonic.button.querySelector('a') || listonic.button).click();
}

/* About page */
const siteUrl = () => new URL('.', location.href.split('#')[0]).href.replace(/\?.*$/, '');
function about() {
  open = null; document.title = 'About – Nosh';
  const b = build || index.build, when = new Date(b.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  app.innerHTML = `<article class="recipe about">
    <h1>About Nosh</h1>
    <p class="lead">${plural(index.recipes.length, 'recipe')}, with shopping totals, a prep list and steps you can tick off as you cook. Change how many people you’re feeding and the amounts follow. Add several recipes to the pantry list and it adds them together.</p>
    <section class="part"><h2>Share it</h2>
      <div class="share"><img src="qr.svg" alt="QR code that opens this site" width="240" height="240">
        <div class="prose"><p>Point a phone camera at the code to open the site, or send the link.</p>
        <p><a href="${esc(siteUrl())}">${esc(siteUrl().replace(/^https?:\/\/|\/$/g, ''))}</a></p>
        <p><button class="action" type="button" data-share>${navigator.share ? 'Share link' : 'Copy link'}</button></p></div></div></section>
    <section class="part"><h2>Put it on your phone</h2>
      <div class="prose"><p><strong>iPhone or iPad:</strong> open the site in Safari, tap Share, then Add to Home Screen.</p>
      <p><strong>Android:</strong> open the site in Chrome, tap the ⋮ menu, then Add to Home screen or Install app.</p>
      <p>It keeps a copy of every recipe, so it works without a signal.</p></div></section>
    ${index.repo ? `<section class="part"><h2>Look after it</h2>
      <ul class="related"><li><a href="https://github.com/${esc(index.repo)}/edit/main/conversions.md">Edit conversions</a></li><li><a href="https://github.com/${esc(index.repo)}/edit/main/tags.md">Edit tag groups</a></li><li><a href="https://github.com/${esc(index.repo)}/edit/main/sections.md">Edit front page sections</a></li></ul></section>` : ''}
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

const problem = (text, retry) => { open = null; app.innerHTML = `<div class="message"><p>${text}</p>${retry ? '<p><button class="action" type="button" data-retry>Try again</button></p>' : ''}<p><a href="#/">See all recipes</a></p></div>`; };

async function footer(file) {
  const base = index.repo && `https://github.com/${index.repo}`;
  const info = '<a href="#/about">About</a>';
  if (!base) { foot.innerHTML = info; return; }
  foot.innerHTML = file
    ? `<a href="${esc(`${base}/edit/main/recipes/${encodeURIComponent(file)}`)}">Edit this recipe</a>${info}`
    : `<a href="${base}/new/main/recipes?filename=new-recipe.md" data-new>Add a recipe</a>${info}`;
  if (!file) try {
    const template = await (await load('recipes/_template.md')).text(), a = foot.querySelector('[data-new]');
    if (a) a.href += `&value=${encodeURIComponent(template)}`;
  } catch { /* the plain link still works */ }
}

/* Moving around */
let shownHash = null;             // the page on screen, as opposed to one still loading
async function route() { document.body.classList.toggle('at-front', /^(#\/?)?(\?|$)/.test(location.hash)); await go(); shownHash = location.hash; stayAwake(); }
async function go() {
  const hash = location.hash.slice(1) || '/', [path, query = ''] = hash.split('?');
  if (path === '/about') return about();
  if (path === '/shopping') return location.replace('#/pantry');       // its address before it was renamed
  if (path === '/pantry') return shoppingPage();
  const m = path.match(/^\/recipe\/(.+)$/);
  const params = new URLSearchParams(query);
  if (!m) return front((params.get('tags') || '').split(',').filter(Boolean), params.get('q') || '');
  const entry = index.recipes.find(r => r.id === decodeURIComponent(m[1]));
  if (!entry) return problem('That recipe isn’t here. It may have been renamed or removed.');
  // On a slow connection, shows straight away that the tap worked.
  const slow = setTimeout(() => {
    if (location.hash.slice(1) !== hash) return;
    open = null; app.innerHTML = `<article class="recipe"><h1>${esc(entry.title)}</h1>${entry.description ? `<p class="lead">${esc(entry.description)}</p>` : ''}<p class="loading" role="status">Loading the recipe…</p></article>`; scrollTo(0, 0);
  }, 200);
  try {
    const recipe = await readRecipe(entry);
    clearTimeout(slow);
    if (location.hash.slice(1) !== hash) return;     // moved on while it was loading
    // Ticks from a while ago are probably from the last time this was cooked.
    const ask = carrying !== entry.id && store.get(`done:${entry.id}`, []).length > 0 && Date.now() - store.get(`at:${entry.id}`, 0) > 3 * HOURS;
    carrying = null;
    open = { id: entry.id, file: entry.file, recipe, ask }; show();
    prepare().catch(() => { /* tried again when the button is tapped */ });
  } catch { clearTimeout(slow); if (location.hash.slice(1) === hash) problem('This recipe couldn’t be loaded. Check your connection.', true); }
}
// Marks the part of the recipe being read in the bar at the top.
function whereabouts() {
  const buttons = app.querySelectorAll('[data-jump]'); if (!buttons.length) return;
  const line = innerHeight * .4, atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const passed = [...buttons].filter(b => { const t = document.getElementById(b.dataset.jump).getBoundingClientRect(); return t.top < line; });
  const now = scrollY < 40 ? null : atEnd ? buttons[buttons.length - 1] : passed.at(-1);
  for (const b of buttons) if (b === now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
}
let looking = 0;
addEventListener('scroll', () => { looking ||= requestAnimationFrame(() => { looking = 0; whereabouts(); }); }, { passive: true });
// Remembers how far down each page was, so that Back (or a reload) returns to the same place. Following a link starts at the top.
const places = (() => { try { return JSON.parse(sessionStorage.getItem('places')) || {}; } catch { return {}; } })();
history.scrollRestoration = 'manual';
let followed = false;
addEventListener('scroll', () => { if (shownHash === location.hash) places[shownHash] = Math.round(scrollY); }, { passive: true });
addEventListener('pagehide', () => { try { sessionStorage.setItem('places', JSON.stringify(places)); } catch { /* not saved */ } });
addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  carrying = a.dataset.carrying || null;
  if (a.hash === location.hash) scrollTo(0, 0); else followed = true;      // already there: just go back to the top
}, true);
addEventListener('hashchange', async () => {
  if (!index) return;              // still starting up: the first page shown will be the one now asked for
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
    const t = b.dataset.tag, inPanel = !!b.closest('#alltags');
    refind({ tags: find.tags.includes(t) ? find.tags.filter(x => x !== t) : [...find.tags, t] });
    (app.querySelector(`${inPanel ? '#alltags' : '.picks'} [data-tag="${CSS.escape(t)}"]`) || app.querySelector('[data-all-tags]')).focus({ preventScroll: true });
  } else if ('allTags' in b.dataset) { showTags(!tagsOpen);
  } else if ('clear' in b.dataset) {
    app.querySelector('#search').value = ''; refind({ tags: [], q: '' }); app.querySelector('.found h1').focus({ preventScroll: true });
  } else if ('showResults' in b.dataset) {
    showTags(false); scrollTo(0, 0); app.querySelector('.found h1').focus({ preventScroll: true });
  }
  else if (b.dataset.jump) document.getElementById(b.dataset.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if ('share' in b.dataset) share(b);
  else if ('pdf' in b.dataset) pdf(b);
  else if ('clearTicks' in b.dataset) { clearTicks(); app.querySelector('[data-jump]').focus({ preventScroll: true }); }
  else if ('again' in b.dataset) { clearTicks(); scrollTo(0, 0); app.focus({ preventScroll: true }); }
  else if ('carryOn' in b.dataset) { store.set(`at:${open.id}`, Date.now()); open.ask = false; app.querySelector('.ask').remove(); app.focus({ preventScroll: true }); }
  else if ('retry' in b.dataset) { b.disabled = true; b.textContent = 'Trying…'; route(); }
  else if (b.dataset.serves) {
    const { serves: id, by } = b.dataset, y = scrollY;
    setServings(id, servingsOf(index.recipes.find(r => r.id === id)) + Number(by)); scrollTo(0, y);
    const again = sign => app.querySelector(`[data-serves="${CSS.escape(id)}"][data-by="${sign * Number(by)}"]`);
    (again(1).disabled ? again(-1) : again(1)).focus({ preventScroll: true });
  } else if ('written' in b.dataset) { setServings(open.id, readServings(open.recipe.servings).base); app.querySelector('.round').focus({ preventScroll: true }); }
  else if ('add' in b.dataset) {
    needMore(open.id); setShopping([...shopping(), open.id]); say('Added to the pantry list');
    b.closest('p').innerHTML = '<a class="link" href="#/pantry">On your pantry list</a>'; app.querySelector('.tolist a').focus({ preventScroll: true });
  } else if (b.dataset.remove || 'empty' in b.dataset) {
    const before = shopping(), bought = store.get('bought', []), gone = b.dataset.remove;
    setShopping(gone ? before.filter(id => id !== gone) : []); shoppingPage(); app.focus({ preventScroll: true });
    showToast(gone ? 'Recipe removed' : 'List cleared', 'Undo', () => { setShopping(before); store.set('bought', bought); if (location.hash === '#/pantry') shoppingPage(); });
  } else if ('send' in b.dataset) send(b);
  else if ('listonic' in b.dataset) sendToListonic(b);
  else if (b.classList.contains('peek')) {
    const on = b.closest('section').classList.toggle('peeking'); b.setAttribute('aria-expanded', on);
  }
});
app.addEventListener('change', e => {
  const { key, buy } = e.target.dataset, on = e.target.checked;
  if (buy) { const b = new Set(store.get('bought', [])); if (on) b.add(buy); else b.delete(buy); store.set('bought', [...b]); app.querySelector('[data-listonic]').textContent = LISTONIC; return; }
  if (!key || !open) return;
  hideToast();
  const done = new Set(store.get(`done:${open.id}`, [])), section = e.target.closest('.part, .step');
  if (on) done.add(key); else done.delete(key);
  if (e.target.closest('.finish')) fold(section, on);
  else {
    // The last thing ticked finishes the whole part; unticking anything reopens it.
    const all = section.closest('.part').querySelector('.finish input'), part = section.closest('.part');
    const every = [...part.querySelectorAll('.items input')].every(i => i.checked);
    const finish = yes => { all.checked = yes; if (yes) done.add(all.dataset.key); else done.delete(all.dataset.key); fold(part, yes); };
    if (on && every && !all.checked) {
      finish(true); all.focus({ preventScroll: true });
      const { id } = open;
      showToast(part.id === 'prep' ? 'All ready' : 'Got it all', 'Undo', () => { const d = new Set(store.get(`done:${id}`, [])); d.delete(key); d.delete(all.dataset.key); store.set(`done:${id}`, [...d]); if (open?.id === id) show(); });
    } else if (!on && all.checked) finish(false);
  }
  saveTicks(done); afterTicks();
});

app.addEventListener('change', e => {
  if (e.target.name !== 'sort') return;
  sort = e.target.value; store.set('sort', sort); results(); app.querySelector(`[name="sort"][value="${sort}"]`).focus({ preventScroll: true });
});
for (const size of [wide, middling]) size.addEventListener('change', () => { if (app.querySelector('.front')) results(); });

/* Installed app: keep a copy on the device for when there is no signal */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* works online without it */ });

/* Settings */
for (const input of document.querySelectorAll('[name="units"]')) {
  input.checked = input.value === units;
  input.addEventListener('change', async () => { units = input.value; store.set('units', units); const y = scrollY; if (open) show(); else if (location.hash === '#/pantry') await shoppingPage(); scrollTo(0, y); });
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
  index = i; groups = parseTagGroups(tags); loadConversions(conversions); shoppingCount(); await route(); scrollTo(0, places[location.hash] || 0);
} catch { app.innerHTML = '<div class="message"><p>The recipes couldn’t be loaded. Check your connection.</p><p><button class="action" type="button" onclick="location.reload()">Try again</button></p></div>'; }
