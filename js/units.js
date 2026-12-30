// Reads amounts, converts them and adds them up. The sizes and weights live in conversions.md.

const FRACTIONS = { '¼': 1 / 4, '⅓': 1 / 3, '½': 1 / 2, '⅔': 2 / 3, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5, '⅙': 1 / 6 };
const GLYPHS = Object.keys(FRACTIONS).join('');
const NUM = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?\\s?[${GLYPHS}]|\\d+(?:\\.\\d+)?|[${GLYPHS}])`;
const RANGE = `(${NUM})(?:\\s*(?:-|–|—|to)\\s*(${NUM}))?`;
const OZ = 28.3495, CUP = 236.588, FLOZ = 28.4131;
const PACKS = /^(tin|can|jar|packet|pack|carton|bag|bottle|pot|tub|block|ball|sachet)s?\b\s*/i;

let units = new Map(), weights = [], unitPattern = '(?!)';
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---------- conversions.md ---------- */

export function loadConversions(md) {
  units = new Map(); weights = [];
  const problems = [], pending = [];
  const bad = (line, why) => problems.push({ level: 'error', message: `“${line}” was skipped: ${why}` });
  const measure = s => {
    const m = s.trim().match(new RegExp(`^(${NUM})\\s*(.+)$`));
    return m && { qty: toNumber(m[1]), unit: units.get(m[2].trim().toLowerCase()) , word: m[2].trim() };
  };
  let section = '';
  for (const raw of md.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## ')) { section = line.slice(3).trim().toLowerCase(); continue; }
    if (!/^[-*] /.test(line)) continue;
    const text = line.slice(2).trim();
    if (section === 'units') {
      const m = text.match(/^(.+?)\s*=\s*([\d.]+)\s*(g|ml)$/i);
      if (!m || !(Number(m[2]) > 0)) { bad(text, 'a unit should look like “stick = 113 g” or “gill = 142 ml”.'); continue; }
      const names = m[1].split(',').map(s => s.trim()).filter(Boolean);
      addUnit(names, { id: names[0].toLowerCase(), label: names[0], type: m[3].toLowerCase(), size: Number(m[2]) });
    } else if (section === 'counted things') addUnit(text.split(',').map(s => s.trim()), { id: text.toLowerCase(), label: text, type: 'count', size: 1 });
    else pending.push([section, text]);
  }
  // Ingredient weights can use any unit, so they are read once all the units are known.
  for (const [where, text] of pending) {
    if (where === 'measured by volume' || where === 'look-alikes') { for (const n of text.split(',')) addWeight(n, null); continue; }
    if (where !== 'ingredient weights') continue;
    const m = text.match(/^(.+?):\s*(.+?)\s*=\s*(.+)$/);
    const a = m && measure(m[2]), b = m && measure(m[3]);
    if (!a || !b) { bad(text, 'an ingredient weight should look like “plain flour: 1 cup = 125 g”.'); continue; }
    const unknown = [a, b].find(x => !x.unit);
    if (unknown) { bad(text, `“${unknown.word}” is not in the list of units.`); continue; }
    if (a.unit.type !== 'ml' || b.unit.type !== 'g') { bad(text, 'put the volume first and the weight second, as in “1 cup = 125 g”.'); continue; }
    for (const n of m[1].split(',')) addWeight(n, (b.qty * b.unit.size) / (a.qty * a.unit.size));
  }
  unitPattern = [...units.keys()].sort((a, b) => b.length - a.length).map(u => escape(u).replace(/ /g, '\\s+')).join('|');
  return problems;
}
function addUnit(names, unit) {
  for (const n of names) for (const v of [n, plural(n)]) units.set(v.toLowerCase(), unit);
}
function addWeight(name, perMl) {
  const n = name.trim();
  if (n) weights.push({ re: new RegExp(`\\b${escape(n)}(?:s|es)?(?![\\p{L}])`, 'giu'), length: n.length, perMl });
}
// Grams per ml; null when it should stay a volume; undefined when nobody has said.
// The match nearest the end of the name wins, so "peanut oil" is an oil; if two end together, the longer wins,
// so "rice flour" is not plain flour. Names that rule gets wrong are listed in conversions.md, under
// "Names that contain another ingredient" and "Look-alikes"; tests/names.test.mjs checks the common ones.
export function weightOf(name) {
  let best;
  for (const w of weights) for (const m of name.matchAll(w.re)) {
    const end = m.index + m[0].length;
    if (!best || end > best.end || (end === best.end && w.length > best.length)) best = { end, length: w.length, perMl: w.perMl };
  }
  return best && best.perMl;
}

/* ---------- reading ---------- */

export function toNumber(s) {
  s = s.trim();
  let total = 0;
  for (const ch of s) if (FRACTIONS[ch]) total += FRACTIONS[ch];
  for (const part of s.replace(new RegExp(`[${GLYPHS}]`, 'g'), ' ').trim().split(/\s+/)) {
    if (!part) continue;
    const [a, b] = part.split('/');
    total += b ? a / b : Number(a);
  }
  return total;
}
function takeUnit(s) {
  const m = s.match(new RegExp(`^\\s*(?:(?:UK|imperial)\\s+(?=pint|quart|gallon|fl))?(${unitPattern})\\.?(?![\\p{L}\\d])\\s*`, 'iu'));
  return m && { unit: units.get(m[1].toLowerCase().replace(/\s+/g, ' ')), rest: s.slice(m[0].length) };
}

export function parseIngredient(line) {
  const raw = line.trim();
  const text = raw.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
  const cut = text.search(/,/);
  let head = (cut < 0 ? text : text.slice(0, cut)).trim(), prep = cut < 0 ? '' : text.slice(cut + 1).trim();
  const out = { raw, qty: null, max: null, unit: null, type: null, parts: [], pack: null, perMl: undefined, name: '', prep };
  const addPrep = s => { out.prep = [s, out.prep].filter(Boolean).join(', '); };

  let m;
  if ((m = head.match(/^(a little|a few|a bit of|some)\s+/i))) { addPrep(m[1].toLowerCase()); head = head.slice(m[0].length); }
  else if ((m = head.match(/^(half an?|half|an?|one)\s+/i))) { out.qty = out.max = /^half/i.test(m[1]) ? 0.5 : 1; head = head.slice(m[0].length); }
  else if ((m = head.match(new RegExp(`^${RANGE}(?![\\d/])\\s*`)))) { out.qty = toNumber(m[1]); out.max = m[2] ? toNumber(m[2]) : out.qty; head = head.slice(m[0].length); }

  if (out.qty !== null) {
    const each = head.match(new RegExp(`^(?:[x×]\\s*)?(${NUM})\\s*`, 'i'));
    const sized = each && takeUnit(head.slice(each[0].length));
    if (sized && sized.unit.type !== 'count') {                       // 2 x 400 g tins tomatoes
      out.pack = { qty: toNumber(each[1]), unit: sized.unit, word: '' };
      head = sized.rest;
      if ((m = head.match(PACKS))) { out.pack.word = m[1].toLowerCase(); head = head.slice(m[0].length); }
    } else {
      const u = takeUnit(head);
      if (u) {
        head = u.rest; out.unit = u.unit.id; out.type = u.unit.type; out.label = u.unit.label;
        out.parts.push({ unit: u.unit, qty: out.qty, max: out.max });
        const more = head.match(new RegExp(`^(${NUM})\\s*`));          // 1 lb 4 oz
        const second = u.unit.type !== 'count' && more && takeUnit(head.slice(more[0].length));
        if (second && second.unit.type === u.unit.type) { const q = toNumber(more[1]); out.parts.push({ unit: second.unit, qty: q, max: q }); head = second.rest; }
        const inBrackets = head.match(new RegExp(`^\\((?:about|approx\\.?|~)?\\s*(${NUM})\\s*([^)]+?)(?:\\s+each)?\\)\\s*`, 'i'));
        const size = inBrackets && takeUnit(inBrackets[2]);
        if (size && !size.rest) {
          head = head.slice(inBrackets[0].length);
          const q = toNumber(inBrackets[1]);
          if (u.unit.type === 'count') { out.pack = { qty: q, unit: size.unit, word: u.unit.id }; out.unit = out.type = null; out.parts = []; }
          else if (u.unit.type === 'ml' && size.unit.type === 'g') out.perMl = (q * size.unit.size) / (out.qty * u.unit.size);
        } else if (u.unit.type !== 'count' && (m = head.match(PACKS))) { // 400 g tin tomatoes
          out.pack = { qty: out.qty, unit: u.unit, word: m[1].toLowerCase() };
          out.qty = out.max = 1; out.unit = out.type = null; out.parts = []; head = head.slice(m[0].length);
        }
      }
    }
  }
  head = head.replace(/^of\s+/i, '').trim();
  if ((m = head.match(/^(.+?)\s*(\([^)]*\))$/))) { head = m[1]; addPrep(m[2].slice(1, -1)); }
  if (out.qty !== null && !out.unit && !out.pack && (m = head.match(/^(garlic) cloves?$/i)) && units.has('clove')) {
    head = m[1]; const unit = units.get('clove'); out.unit = unit.id; out.type = 'count'; out.label = unit.label; out.parts = [{ unit, qty: out.qty, max: out.max }];
  }
  out.name = head;
  if (out.perMl === undefined) out.perMl = weightOf(head);
  return out;
}

// The same ingredient for more or fewer people. Tins and packets keep their size; you need more or fewer of them.
export function scale(i, by) {
  if (by === 1 || i.qty === null) return i;
  return { ...i, qty: i.qty * by, max: i.max * by, parts: i.parts.map(p => ({ ...p, qty: p.qty * by, max: p.max * by, scaled: true })) };
}

/* ---------- showing ---------- */

const round = (n, step) => Math.round(n / step) * step;
function decimal(n) { return String(Math.round(n * 100) / 100); }
export function fraction(n) {
  let whole = Math.floor(n + 1e-6), rest = n - whole, glyph = '';
  const [g, near] = [['', 0], ['¼', .25], ['⅓', 1 / 3], ['½', .5], ['⅔', 2 / 3], ['¾', .75], ['', 1]].reduce((a, b) => Math.abs(b[1] - rest) < Math.abs(a[1] - rest) ? b : a);
  if (near === 1) whole++; else glyph = g;
  if (!whole && !glyph && n >= .09) return '⅛';
  return whole ? whole + glyph : glyph || decimal(n);
}
const many = (n, word) => (n > 1 ? plural(word) : word);

function metricRound(n) { return n < 5 ? Math.max(round(n, .5), .5) : n < 50 ? round(n, 1) : n < 250 ? round(n, 5) : round(n, 10); }
function metric(n, small, big, exact) {
  const v = exact ? n : metricRound(n);
  return v >= 1000 ? `${decimal(v / 1000)} ${big}` : `${decimal(v)} ${small}`;
}
function spoons(ml) {
  if (ml < 14.9) return `${fraction(Math.max(round(ml / 5, .25), .25))} tsp`;
  const halves = ml / 7.5;
  if (Math.abs(halves - Math.round(halves)) < .05) return `${fraction(halves / 2)} tbsp`;
  const tsp = round(ml / 5, .5), tbsp = Math.floor(tsp / 3), left = tsp - tbsp * 3;
  return left ? `${tbsp} tbsp ${fraction(left)} tsp` : `${tbsp} tbsp`;
}
// An amount someone wrote is shown as it is. A scaled one is too, unless scaling made it awkward (468.75 g).
const tidy = n => Math.abs(n - Math.round(n)) < 1e-6 && (n < 50 || Math.round(n) % 5 === 0);
const looseSpoons = ml => (ml < 14 ? spoons(ml) : `${fraction(round(ml / 15, .5))} tbsp`);
function ounces(g) {
  const oz = g / OZ;
  if (oz < .2) return `${decimal(g)} g`;
  const r = oz < 3 ? round(oz, .25) : oz < 10 ? round(oz, .5) : Math.round(oz);
  if (r < 16) return `${fraction(r)} oz`;
  const lb = Math.floor(r / 16), left = r % 16;
  return left ? `${lb} lb ${left} oz` : `${lb} lb`;
}
function pints(ml) {
  if (ml < 55) return looseSpoons(ml);
  const oz = ml / FLOZ, r = oz < 10 ? round(oz, .5) : Math.round(oz);
  if (r < 20) return `${fraction(r)} fl oz`;
  const p = Math.floor(r / 20), left = r % 20;
  return `${p} ${many(p, 'pint')}${left ? ` ${left} fl oz` : ''}`;
}
function cups(ml) {
  if (ml < 55) return looseSpoons(ml);
  const n = ml / CUP;
  if (n < .95) {
    const near = [.25, 1 / 3, .5, 2 / 3, .75].find(f => Math.abs(f - n) / n < .06);
    return near ? `${fraction(near)} cup` : `${Math.round(ml / 15)} tbsp`;
  }
  const text = fraction(n);
  return `${text} ${text === '1' ? 'cup' : 'cups'}`;
}

const SPOONS = new Set(['tsp', 'tbsp', 'dsp']);
const NATIVE = { metric: ['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l'], uk: ['oz', 'lb', 'pint', 'fl oz'], us: ['oz', 'lb', 'cup', 'us fl oz', 'us pint'] };

// parts: [{unit, qty, max}] all weights and volumes of one ingredient.
function measured(parts, perMl, sys) {
  const ids = new Set(parts.map(p => p.unit.id));
  const native = [...ids].every(id => NATIVE[sys].includes(id)), scaled = parts.some(p => p.scaled);
  const exact = n => native && (!scaled || tidy(n));
  const onlySpoons = [...ids].every(id => SPOONS.has(id));
  const known = typeof perMl === 'number';
  const sum = (type, end) => parts.filter(p => p.unit.type === type).reduce((t, p) => t + p[end] * p.unit.size, 0);

  const at = end => {
    let g = sum('g', end), ml = sum('ml', end);
    if (ids.size === 1 && native && sys !== 'metric') {               // already in the right unit: leave it alone
      const [id] = ids, n = parts.reduce((t, p) => t + p[end], 0), label = parts[0].unit.label;
      if (id !== 'oz' || n < 16) return `${fraction(n)} ${['cup', 'pint', 'us pint'].includes(id) ? many(n, label) : label}`;
    }
    if (onlySpoons) {
      const s = ml > 60 ? null : spoons(ml);
      if (sys === 'metric' && known) return metric(ml * perMl, 'g', 'kg') + (s ? ` (${s})` : '');
      if (s) return s;
    }
    if (known) {
      if (sys === 'us' && !native) { ml += g / perMl; g = 0; }
      else if (sys === 'uk' && (g + ml * perMl) / perMl < 40 && !native) { ml += g / perMl; g = 0; }
      else { g += ml * perMl; ml = 0; }
    }
    const out = [];
    if (g) out.push(sys === 'metric' ? metric(g, 'g', 'kg', exact(g)) : ounces(g));
    if (ml) out.push(sys === 'metric' ? metric(ml, 'ml', 'l', exact(ml)) : sys === 'uk' ? pints(ml) : cups(ml));
    return out.join(' + ');
  };
  return span(at('qty'), at('max'));
}
function span(lo, hi) {
  if (lo === hi) return lo;
  const [a, b] = [lo, hi].map(s => s.match(new RegExp(`^([\\d.${GLYPHS}]+)(?: (.+))?$`)));
  const stem = s => (s || '').replace(/s$/, '');
  return a && b && stem(a[2]) === stem(b[2]) ? `${a[1]}–${hi}` : `${lo} – ${hi}`;
}
const counted = (lo, hi) => span(fraction(lo), fraction(hi));
function packed(pack, lo, hi, sys) {
  const size = measured([{ unit: pack.unit, qty: pack.qty, max: pack.qty }], undefined, sys);
  return `${counted(lo, hi)} × ${size}${pack.word ? ' ' + many(hi, pack.word) : ''}`;
}

export function formatIngredient(i, sys) {
  let amount = '';
  if (i.pack) amount = packed(i.pack, i.qty, i.max, sys);
  else if (i.type === 'count') amount = `${counted(i.qty, i.max)} ${many(i.max, i.label)}`;
  else if (i.type) amount = measured(i.parts, i.perMl, sys);
  else if (i.qty !== null) amount = counted(i.qty, i.max);
  return { amount, name: i.name, prep: i.prep };
}

/* ---------- adding up ---------- */

export function plural(w) {
  if (/^(g|kg|mg|oz|lb|ml|cl|dl|l|tsp|tbsp|tbs|dsp|fl oz|us fl oz|floz|pt)$/i.test(w)) return /^(lb|tsp|tbsp|tbs)$/i.test(w) ? w + 's' : w;
  if (/(tomato|potato|mango)$/i.test(w)) return w + 'es';
  if (/(lea|loa|hal)f$/i.test(w)) return w.slice(0, -1) + 'ves';
  if (/[^aeiou]y$/i.test(w)) return w.slice(0, -1) + 'ies';
  if (/(ss|x|ch|sh)$/i.test(w)) return w + 'es';
  return /s$/i.test(w) ? w : w + 's';
}
function singular(name) {
  return name.toLowerCase().replace(/\s+/g, ' ')
    .replace(/(lea|loa|hal)ves$/, '$1f').replace(/([^aeiou])ies$/, '$1y').replace(/(tomato|potato|mango)es$/, '$1')
    .replace(/(ss|x|ch|sh)es$/, '$1').replace(/([^su])s$/, '$1');
}

export function addUp(items, sys, whole = false) {
  const groups = new Map();
  for (const i of items) {
    const key = singular(i.name);
    if (!groups.has(key)) groups.set(key, { key, names: [], parts: [], counts: new Map(), packs: new Map(), extra: false, optional: true, perMl: undefined });
    const g = groups.get(key);
    g.names.push(i.name);
    if (!/\boptional\b/i.test(i.prep)) g.optional = false;
    if (g.perMl === undefined || g.perMl === null) g.perMl = i.perMl ?? g.perMl;
    const tally = (map, id, extra) => { const t = map.get(id) || { lo: 0, hi: 0, ...extra }; t.lo += i.qty; t.hi += i.max; map.set(id, t); };
    if (i.qty === null) g.extra = true;
    else if (i.pack) tally(g.packs, `${i.pack.qty}${i.pack.unit.id}${i.pack.word}`, { pack: i.pack });
    else if (i.type === 'count') tally(g.counts, i.unit, { label: i.label });
    else if (i.type) g.parts.push(...i.parts);
    else tally(g.counts, '', { label: '' });
  }
  return [...groups.values()].map(g => {
    const bits = [];
    if (whole) for (const t of [...g.packs.values(), ...g.counts.values()]) { t.lo = Math.ceil(t.lo - 1e-6); t.hi = Math.ceil(t.hi - 1e-6); }
    for (const p of g.packs.values()) bits.push(packed(p.pack, p.lo, p.hi, sys));
    if (g.parts.length) bits.push(measured(g.parts, g.perMl, sys));
    for (const c of g.counts.values()) bits.push(counted(c.lo, c.hi) + (c.label ? ' ' + many(c.hi, c.label) : ''));
    const amount = bits.join(' + ');
    const loose = g.counts.get('');
    let name = g.names[0];
    if (loose && loose.hi > 1) name = g.names.find(n => n.toLowerCase() !== g.key) || plural(name);
    return { key: g.key, amount, name, prep: g.optional ? 'optional' : amount && g.extra ? 'plus extra' : '' };
  });
}

// What to buy: nobody sells a quarter of a shallot, and water comes out of the tap.
export const toBuy = (items, sys) => addUp(items.filter(i => !/^((ice|iced|cold|cool|warm|lukewarm|tepid|hot|boiling|boiled|tap|pasta|cooking) )*water$/i.test(i.name)), sys, true);

/* ---------- amounts inside instructions ---------- */

const GAS = [[140, 1], [150, 2], [170, 3], [180, 4], [190, 5], [200, 6], [220, 7], [230, 8], [240, 9]];
const nearestGas = c => GAS.reduce((a, b) => (Math.abs(b[0] - c) < Math.abs(a[0] - c) ? b : a))[1];
const article = (word, after) => (word ? `${word[0]}${/^(8|11(?!\d)|18(?!\d))/.test(after) ? 'n' : ''} ` : '');

function temperatures(text, sys) {
  const oven = /oven|bake|roast/i.test(text), hasGas = /\bgas\b/i.test(text);
  const re = /(\d{2,3}|\b\d(?=\s*[°º]))(?:\s*[-–]\s*(\d{2,3}))?\s*(?:°|º|degrees )?\s*([CF])\b(\s+fan)?(?:\s*\(\s*\d{2,3}\s*[°º]?\s*[CF]\s*\)|\s*\/\s*\d{2,3}\s*[°º]?\s*F\b)?/g;
  return text.replace(re, (_, a, b, from, fan = '') => {
    const to = sys === 'us' ? 'F' : 'C';
    const conv = n => {
      n = Number(n);
      if (from === to) return n;
      if (to === 'F') { const f = n * 9 / 5 + 32; return n >= 130 ? round(f, 25) : Math.round(f); }
      const c = (n - 32) * 5 / 9; return c >= 130 ? round(c, 10) : Math.round(c);
    };
    const lo = conv(a), hi = b && conv(b);
    const gas = sys === 'uk' && oven && !hasGas && !b && lo >= 130 && lo <= 250 ? ` (gas ${nearestGas(lo + (fan ? 20 : 0))})` : '';
    return `${lo}${hi ? '–' + hi : ''} °${to}${fan ? ' fan' : ''}${gas}`;
  });
}
function lengths(text, sys) {
  const re = new RegExp(`(\\b[Aa]n? )?(${NUM})(?:(\\s*(?:x|×|-|–|to|by)\\s*)(${NUM}))?\\s*-?(cm|mm|inch(?:es)?)\\b`, 'g');
  return text.replace(re, (all, art, a, join, b, unit) => {
    const inch = unit.startsWith('inch');
    if (inch === (sys !== 'metric')) return all;
    const conv = s => {
      const n = toNumber(s) * (unit === 'mm' ? .1 : 1);
      if (inch) { const cm = n * 2.54; return decimal(cm < 8 ? round(cm, .5) : Math.round(cm)); }
      const i = n / 2.54; if (i < .19) return i < .09 ? '1/16' : '1/8';
      return fraction(i < 3 ? Math.max(round(i, .25), .25) : Math.round(i));
    };
    const out = `${conv(a)}${b ? join + conv(b) : ''} ${inch ? 'cm' : 'inch'}`;
    return article(art, out) + out;
  });
}
export function convertText(text, sys) {
  return text.split(/(https?:\/\/[^\s)]+)/).map((s, n) => (n % 2 ? s : convertPlain(s, sys))).join('');
}
function convertPlain(text, sys) {
  const re = new RegExp(`(\\b[Aa]n? )?(?<![\\d.,/])${RANGE}\\s*(${unitPattern})(?![\\p{L}\\d])`, 'giu');
  const amounts = text.replace(re, (all, art, a, b, word, at) => {
    const unit = units.get(word.toLowerCase().replace(/\s+/g, ' '));
    if (!unit || unit.type === 'count' || SPOONS.has(unit.id) || NATIVE[sys].includes(unit.id)) return all;
    const after = text.slice(at + all.length).split(/[.,;:()]|\b(?:and|with|into|to|in|over|for)\b/)[0];
    const out = measured([{ unit, qty: toNumber(a), max: toNumber(b || a) }], weightOf(after), sys);
    return article(art, out) + out;
  });
  return temperatures(lengths(amounts, sys), sys);
}
