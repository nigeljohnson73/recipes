// Makes a PDF of one recipe, on the device. jsPDF does the file format; this file does the layout.
import { formatIngredient, addUp, convertText } from './units.js';
import { blocks, formatMinutes, readServings, showServings, writtenFor } from './recipe.js';

const INK = '#17213a', SOFT = '#536079', LINE = '#d3dcea', RIM = '#2348a5';
const PAGE = { w: 210, h: 297, side: 18, top: 18, bottom: 20 };     // A4, in mm
const PT = 25.4 / 72;

const SPELT = { '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5', '⅙': '1/6', '−': '-', '→': '->', '\u2009': ' ', '\u202f': ' ' };
export const printable = s => String(s).replace(/(\d?)([⅓⅔⅛⅜⅝⅞⅕⅙−→\u2009\u202f])/g, (_, n, c) => n + (n && SPELT[c].includes('/') ? ' ' : '') + SPELT[c]);
export const fileName = title => `${title.replace(/['’"“”]/g, '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Recipe'}.pdf`;

export function runs(text, site) {
  const out = [], re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\((https?:[^)\s]+|#\/[^)\s]+)\)/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    if (m[1]) out.push({ text: m[1], bold: true });
    else if (m[2]) out.push({ text: m[2] });
    else out.push({ text: m[3], href: m[4].startsWith('#') ? site + m[4] : m[4] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

let ready;
const base64 = buffer => { let s = ''; const b = new Uint8Array(buffer); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
// Loads what is needed ahead of time: phones only allow sharing straight after a tap.
export function prepare() {
  ready ??= (async () => {
    const script = new Promise((done, fail) => { const s = document.createElement('script'); s.src = 'js/vendor/jspdf.umd.min.js'; s.onload = done; s.onerror = () => fail(new Error('PDF library')); document.head.append(s); });
    const font = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return base64(await r.arrayBuffer()); };
    const [regular, bold] = await Promise.all([font('fonts/cabin-regular.ttf'), font('fonts/cabin-bold.ttf'), script]);
    return { jsPDF: window.jspdf.jsPDF, regular, bold };
  })().catch(e => { ready = undefined; throw e; });
  return ready;
}

// If only a little spills onto a last page, slightly smaller type may save the sheet.
export async function makePdf(recipe, options) {
  const parts = await prepare(), full = layOut(recipe, options, parts, 1);
  let best = full;
  if (full.pages > 1 && full.lastPageUsed < .3) for (const scale of [.96, .92]) {
    const tighter = layOut(recipe, options, parts, scale);
    if (tighter.pages < full.pages) { best = tighter; break; }
  }
  return new File([best.doc.output('blob')], fileName(recipe.title), { type: 'application/pdf' });
}

function layOut(recipe, { units, site, link, servings }, { jsPDF, regular, bold }, scale) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS('regular.ttf', regular); doc.addFont('regular.ttf', 'Cabin', 'normal');
  doc.addFileToVFS('bold.ttf', bold); doc.addFont('bold.ttf', 'Cabin', 'bold');
  doc.setProperties({ title: recipe.title, subject: recipe.description, creator: 'Nosh' });

  const width = PAGE.w - PAGE.side * 2, floor = PAGE.h - PAGE.bottom;
  let y = PAGE.top;
  const font = (size, isBold, colour = INK) => { doc.setFont('Cabin', isBold ? 'bold' : 'normal'); doc.setFontSize(size * scale); doc.setTextColor(colour); };
  const room = need => { if (y + need > floor) { doc.addPage(); y = PAGE.top; } };

  // Breaks pieces of text into lines that fit: [[{text, bold, href, x, w}]]
  function wrap(pieces, w, size) {
    const lines = [[]]; let x = 0;
    for (const p of pieces) if (p.gap) x += p.gap; else for (const word of printable(p.text).split(/(\s+)/)) {
      if (!word) continue;
      font(size, p.bold);
      const space = !word.trim(), text = space ? ' ' : word, ww = doc.getTextWidth(text);
      if (space && !lines.at(-1).length) continue;
      if (!space && x + ww > w && lines.at(-1).length) { lines.push([]); x = 0; }
      lines.at(-1).push({ ...p, text, x, w: ww }); x += ww;
    }
    return lines;
  }
  const lineHeight = size => size * scale * PT * 1.38, base = size => size * scale * PT;
  function draw(line, x, size, colour) {
    for (const p of line) {
      font(size, p.bold, p.href ? RIM : p.colour || colour);
      doc.text(p.text, x + p.x, y + base(size));
      if (p.href) doc.link(x + p.x, y, p.w, lineHeight(size), { url: p.href });
    }
  }
  function write(pieces, { x = PAGE.side, w = width, size = 11, colour = INK, after = 0 } = {}) {
    for (const line of wrap(pieces, w, size)) { room(lineHeight(size)); draw(line, x, size, colour); y += lineHeight(size); }
    y += after;
  }
  const heading = (text, need = 30) => { y += 5 * scale; room(need); write([{ text, bold: true }], { size: 16, after: 1.5 }); };
  // Amounts are right-aligned in a column of their own; names, and their wrapped lines, start just after it.
  function columns(items, w, size) {
    font(size, true);
    const widths = items.map(i => (i.amount ? doc.getTextWidth(printable(i.amount)) : 0)), widest = Math.max(0, ...widths), start = widest ? widest + 2 : 0;
    return items.map((i, n) => ({
      lines: wrap([{ text: i.name }, i.prep && { text: `, ${convertText(i.prep, units)}`, colour: SOFT }].filter(Boolean), w - start, size),
      draw(line, k, x) {
        if (!k && i.amount) { font(size, true); doc.text(printable(i.amount), x + widest - widths[n], y + base(size)); }
        draw(line, x + start, size, INK);
      },
    }));
  }
  const rich = text => runs(convertText(text, units), site);
  function prose(text, x, w) {
    for (const b of blocks(text)) {
      if (b.type === 'h3') { room(14); write([{ text: b.text, bold: true }], { x, w, size: 12, after: .5 }); }
      else if (b.type === 'p') write(rich(b.text), { x, w, after: 2 });
      else {
        b.items.forEach((item, n) => { room(lineHeight(11)); font(11, false); doc.text(b.type === 'ol' ? `${n + 1}.` : '•', x, y + base(11)); write(rich(item), { x: x + 6, w: w - 6, after: .6 }); });
        y += 1.4;
      }
    }
  }

  write([{ text: recipe.title, bold: true }], { size: 26, after: 1.5 });
  if (recipe.description) write([{ text: recipe.description }], { size: 12, colour: SOFT, after: 2 });
  const yields = readServings(recipe.servings), makes = showServings(yields, servings);
  write([{ text: `${makes.word} `, colour: SOFT }, { text: makes.amount, bold: true }, makes.note && { text: ` (${makes.note})` }, { gap: 8 }, { text: 'Total time ', colour: SOFT }, { text: (recipe.timeIncomplete ? 'at least ' : '') + formatMinutes(recipe.minutes), bold: true }].filter(Boolean), { after: 2.5 });
  if (yields.base && servings && servings !== yields.base) write([{ text: writtenFor(yields), colour: SOFT }], { size: 10, after: 2 });
  doc.setDrawColor(RIM); doc.setLineWidth(.8); doc.line(PAGE.side, y, PAGE.w - PAGE.side, y);

  // Ingredients: two columns with boxes to tick, filled down the left and then the right
  const totals = addUp(recipe.steps.flatMap(s => s.ingredients), units);
  if (totals.length) {
    heading('Ingredients');
    const gap = 8, col = (width - gap) / 2, size = 11, lh = lineHeight(size);
    const half = Math.ceil(totals.length / 2), cells = [...columns(totals.slice(0, half), col - 7, size), ...columns(totals.slice(half), col - 7, size)];
    for (let n = 0; n < half; n++) {
      const pair = [cells[n], cells[n + half]].filter(Boolean), tall = Math.max(...pair.map(c => c.lines.length)) * lh + 1.6;
      room(tall);
      const top = y;
      pair.forEach((cell, k) => {
        const x = PAGE.side + k * (col + gap);
        doc.setDrawColor(RIM); doc.setLineWidth(.35); doc.roundedRect(x, top + .7, 3.6, 3.6, .8, .8);
        y = top; cell.lines.forEach((l, line) => { cell.draw(l, line, x + 7); y += lh; });
      });
      y = top + tall;
    }
  }

  heading('Steps', 40);
  recipe.steps.forEach((s, n) => {
    const time = s.minutes ? formatMinutes(s.minutes) : '';
    font(11, true); const timeWidth = time ? doc.getTextWidth(time) + 4 : 0;
    room(lineHeight(13) + Math.min(s.ingredients.length, 6) * lineHeight(10.5) + lineHeight(11) * 2);
    if (time) { font(11, true, SOFT); doc.text(time, PAGE.w - PAGE.side, y + base(13), { align: 'right' }); }
    write([{ text: `${n + 1}. ${s.title}`, bold: true }], { size: 13, w: width - timeWidth, after: .8 });
    for (const cell of columns(s.ingredients.map(i => formatIngredient(i, units)), width - 5, 10.5)) {
      cell.lines.forEach((line, k) => {
        const lh = lineHeight(10.5); room(lh); doc.setFillColor(RIM); doc.rect(PAGE.side, y, .8, lh + .1, 'F'); cell.draw(line, k, PAGE.side + 5); y += lh;
      });
    }
    if (s.ingredients.length) y += 1.6;
    prose(s.text, PAGE.side, width);
    y += 2.5 * scale;
  });
  if (recipe.notes) { heading('Notes'); prose(recipe.notes, PAGE.side, width); }

  const lastPageUsed = (y - PAGE.top) / (floor - PAGE.top);
  const pages = doc.getNumberOfPages(), shown = link.replace(/^https?:\/\//, '');
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); font(9, false, SOFT);
    const at = PAGE.h - 10; doc.text('Nosh', PAGE.side, at); font(9, false, RIM);
    doc.textWithLink(shown, PAGE.side + 10, at, { url: link }); font(9, false, SOFT);
    if (pages > 1) doc.text(`${p} of ${pages}`, PAGE.w - PAGE.side, at, { align: 'right' });
  }
  return { doc, pages, lastPageUsed };
}
