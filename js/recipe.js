// Turns a recipe's markdown into something the app can show, and explains any mistakes.
import { parseIngredient, toNumber, scale } from './units.js';

export const slug = s => s.replace(/\.md$/i, '').normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function formatMinutes(n) {
  const d = Math.floor(n / 1440), h = Math.floor((n % 1440) / 60), m = Math.round(n % 60);
  return [d && `${d} day${d > 1 ? 's' : ''}`, h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}
function readMinutes(s) {
  const n = '(\\d+(?:\\.\\d+)?\\s?[¼½¾⅓⅔]?|[¼½¾⅓⅔])';
  const part = new RegExp(`${n}(?:\\s*(?:-|–|to)\\s*${n})?\\s*(days?|hours?|hrs?|h|minutes?|mins?|m)\\b\\.?`, 'gi');
  if (s.replace(part, '').replace(/about|approx\.?|and|~|,/gi, '').trim()) return null;
  let total = 0, found = false;
  for (const m of s.matchAll(part)) { found = true; total += toNumber(m[2] || m[1]) * (/^d/i.test(m[3]) ? 1440 : /^h/i.test(m[3]) ? 60 : 1); }
  return found ? Math.round(total) : null;
}
const unquote = s => s.trim().replace(/^(["'])(.*)\1$/, '$2');
const list = v => (Array.isArray(v) ? v : (v || '').replace(/^\[|\]$/g, '').split(',')).map(unquote).filter(Boolean);

export function parseRecipe(source) {
  const problems = [], error = message => problems.push({ level: 'error', message }), warn = message => problems.push({ level: 'warning', message });
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimStart();
  const out = { title: '', description: '', servings: '', section: '', tags: [], related: [], steps: [], notes: '', minutes: 0, timeIncomplete: false, problems };
  const top = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!top) { error('The file should start with a block of details between two lines of three dashes (---).'); return out; }

  const meta = {}; let last = '';
  for (const line of top[1].split('\n')) {
    const item = line.match(/^\s+-\s+(.*)|^-\s+(.*)/), pair = line.match(/^([A-Za-z ]+?)\s*:\s*(.*)$/);
    if (item && last) { if (!Array.isArray(meta[last])) meta[last] = []; meta[last].push(item[1] ?? item[2]); }
    else if (pair) { last = pair[1].toLowerCase(); meta[last] = pair[2].trim(); }
  }
  const words = k => (typeof meta[k] === 'string' ? unquote(meta[k]) : '');
  out.title = words('title'); out.description = words('description'); out.servings = words('servings'); out.section = words('section');
  out.tags = [...new Set(list(meta.tags).map(t => t.toLowerCase()))]; out.related = list(meta.related).map(slug);
  if (!out.title) error('There is no title. Add a line such as “title: Tomato soup” at the top.');
  if (!out.servings) error('There are no servings. Add a line such as “servings: 4” at the top.');

  let step = null, notes = null;
  for (const line of text.slice(top[0].length).split('\n')) {
    const h = line.match(/^##\s+(.*)$/);
    if (h) {
      if (/^notes?$/i.test(h[1].trim())) { notes = []; step = null; continue; }
      notes = null;
      const t = h[1].match(/^(.*?)\s*\(([^()]*)\)\s*$/), minutes = t ? readMinutes(t[2]) : null;
      step = { title: minutes === null ? h[1].trim() : t[1].trim(), minutes, ingredients: [], text: [] };
      out.steps.push(step);
      if (minutes === null) { out.timeIncomplete = true; warn(`The step “${step.title}” has no time. Add one to its heading, such as “(10 min)”.`); }
      else out.minutes += minutes;
      continue;
    }
    if (notes) { notes.push(line); continue; }
    const bullet = line.match(/^\s*[-*•]\s+(.+)$/);
    if (step) { if (bullet) step.ingredients.push(parseIngredient(bullet[1])); else step.text.push(line); }
    else if (bullet) error(`“${bullet[1].trim()}” comes before the first step. Move it under a heading that starts with ##.`);
  }
  for (const s of out.steps) s.text = s.text.join('\n').trim();
  if (notes || text.match(/^##\s+notes?\s*$/im)) out.notes = (text.split(/^##\s+notes?[ \t]*$/im)[1] || '').split(/^## /m)[0].trim();
  if (!out.steps.length) error('There are no steps. Start each step with a heading such as “## Chop the onions (5 min)”.');
  return out;
}

/* Servings: “4”, “4-6”, “12 (skewers)” (which makes 12 skewers) or “6 (180 ml ramekins)” */
export function readServings(text) {
  const m = text.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*(?:\((.*)\))?$/);
  if (!m || !Number(m[1])) return { base: null, text };
  const base = Number(m[1]), top = Number(m[2] || m[1]), about = (m[3] || '').trim();
  const thing = /^[a-z]/i.test(about) ? about.match(/^(.*?)(?=,| with | or |$)/)[0] : '';
  return { base, top, thing, note: about.slice(thing.length).replace(/^[,\s]+/, ''), step: base >= 8 ? Math.round(base / 4) : 1 };
}
export function showServings(s, n = s.base) {
  if (!s.base) return { word: 'Serves', amount: s.text, note: '' };
  const top = Math.round(s.top * n / s.base), size = /^\d+ ?(ml|cm|g|inch)\b/.test(s.note);
  return { word: s.thing ? 'Makes' : 'Serves', amount: `${n}${top > n ? `–${top}` : ''}${s.thing ? ` ${s.thing}` : ''}`, note: n === s.base || size ? s.note : '' };
}
// Said whenever the amounts have been changed: the instructions themselves are not rewritten.
export const writtenFor = s => { const o = showServings(s); return `The recipe ${o.word === 'Makes' ? 'makes' : 'is written for'} ${o.amount}. Cooking times, pan sizes and any amounts in the instructions haven’t been changed.`; };
export function forServings(recipe, n) {
  const { base } = readServings(recipe.servings);
  if (!base || !n || n === base) return recipe;
  return { ...recipe, steps: recipe.steps.map(s => ({ ...s, ingredients: s.ingredients.map(i => scale(i, n / base)) })) };
}
export const shoppingText = (recipes, items) => ['From the pantry', ...recipes.map(r => `${r.title} (${r.servings})`), '', ...items.map(i => `• ${[i.amount, i.name].filter(Boolean).join(' ')}${i.prep ? ` (${i.prep})` : ''}`)].join('\n');
// The same items for Listonic's button, which splits them at commas and allows links inside them.
export const listonicItems = items => items.map(i => `${[i.amount, i.name].filter(Boolean).join(' ')}${i.prep ? ` (${i.prep})` : ''}`.replace(/[,<>]/g, '').replace(/\s+/g, ' ').trim()).join(', ');

// The text of a step or note, as headings, paragraphs and lists.
export function blocks(text) {
  const out = [];
  for (const chunk of text.split(/\n\s*\n/)) {
    let lines = chunk.trim().split('\n');
    if (/^###\s/.test(lines[0])) { out.push({ type: 'h3', text: lines[0].replace(/^#+\s*/, '') }); lines = lines.slice(1); }
    if (!lines.join('').trim()) continue;
    const mark = /^\d+[.)]\s/.test(lines[0]) ? /^\d+[.)]\s+/ : /^[-*]\s/.test(lines[0]) ? /^[-*]\s+/ : null;
    if (!mark) { out.push({ type: 'p', text: lines.map(l => l.trim()).join(' ') }); continue; }
    const items = [];
    for (const l of lines) if (mark.test(l) || !items.length) items.push(l.replace(mark, '')); else items[items.length - 1] += ' ' + l.trim();
    out.push({ type: mark.source.startsWith('^\\d') ? 'ol' : 'ul', items });
  }
  return out;
}

const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();
// Every word has to appear somewhere in the recipe's title, description, tags or ingredients.
export function matches(r, { tags = [], q = '' }) {
  if (!tags.every(t => r.tags.includes(t))) return false;
  const text = plain([r.title, r.description, ...r.tags, ...(r.ingredients || [])].join(' '));
  return plain(q).split(/\s+/).every(w => text.includes(w));
}

// How many letters need adding, removing, changing or swapping to turn one word into another.
function slips(a, b) {
  const d = [...Array(a.length + 1)].map((_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// The search with small spelling slips put right, or null when there is nothing close.
export function respell(q, recipes) {
  const count = new Map(), asked = plain(q).split(/\s+/).filter(Boolean);
  for (const r of recipes) for (const w of new Set(plain([r.title, r.description, ...r.tags, ...(r.ingredients || [])].join(' ')).split(/[^a-z0-9]+/))) if (w) count.set(w, (count.get(w) || 0) + 1);
  const known = [...count.keys()], fixed = asked.map(w => {
    if (known.some(k => k.includes(w))) return w;
    if (w.length < 4) return null;
    const near = known.filter(k => k.length > 3).map(k => [slips(w, k), k]).filter(([n]) => n <= (w.length < 8 ? 1 : 2));
    return near.sort((a, b) => a[0] - b[0] || count.get(b[1]) - count.get(a[1]))[0]?.[1] ?? null;
  });
  return fixed.includes(null) || fixed.join(' ') === asked.join(' ') ? null : fixed.join(' ');
}
// The ingredient that made a recipe match, when its title, description and tags don't show why.
export function usedIn(r, q) {
  const seen = plain([r.title, r.description, ...r.tags].join(' ')), hidden = plain(q).split(/\s+/).filter(w => w && !seen.includes(w));
  return [...new Set(hidden.map(w => (r.ingredients || []).find(i => plain(i).includes(w))).filter(Boolean))].join(' and ');
}

// Where a recipe goes on the front page: the section it names, or the one its first matching tag belongs to.
export function sectionOf(r, sections) {
  const named = r.section && sections.find(s => s.name.toLowerCase() === r.section.toLowerCase());
  const tag = r.tags.find(t => sections.some(s => s.tags.includes(t)));
  return (named || sections.find(s => s.tags.includes(tag)))?.name ?? 'Other';
}
// Shares the sections between columns: each goes in the shortest so far, so the first few run across the top in order.
export function intoColumns(sections, n) {
  const columns = Array.from({ length: n }, () => []), height = c => c.reduce((t, s) => t + s.items.length + 1.5, 0);
  for (const s of sections) columns.reduce((a, b) => (height(b) < height(a) ? b : a)).push(s);
  return columns;
}

export function parseTagGroups(md) {
  const groups = [];
  for (const line of md.replace(/\r/g, '').split('\n')) {
    const h = line.match(/^##\s+(.+)$/), t = line.match(/^\s*[-*]\s+(.+)$/);
    if (h) groups.push({ name: h[1].trim(), tags: [] });
    else if (t && groups.length) groups.at(-1).tags.push(t[1].trim().toLowerCase());
  }
  return groups;
}
