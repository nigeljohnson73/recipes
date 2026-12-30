import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import './setup.mjs';
import { parseTagGroups, sectionOf, intoColumns } from '../js/recipe.js';
import { indexRecipes } from '../scripts/build.mjs';
const sections = parseTagGroups(readFileSync('sections.md', 'utf8'));
const md = (tags, extra = '') => `---\ntitle: A\nservings: 2\ntags: [${tags}]\n${extra}---\n## Cook (5 min)\n- 1 onion\n\n## Eat (1 min)\nEat.\n`;

test('the first tag that belongs to a section decides', () => {
  assert.equal(sectionOf({ tags: ['beef', 'mains', 'sauces'] }, sections), 'Mains');
  assert.equal(sectionOf({ tags: ['sides', 'mains'] }, sections), 'Sides');
  assert.equal(sectionOf({ tags: ['quick'] }, sections), 'Other');
});
test('a section line in the recipe wins, and a mistyped one is reported', () => {
  const one = extra => indexRecipes({ 'a.md': md('sides', extra) }, '', sections);
  assert.equal(one('section: mains\n').recipes[0].section, 'Mains');
  const bad = one('section: Manes\n'); assert.equal(bad.recipes[0].section, 'Sides'); assert.match(bad.problems[0].message, /Manes/); assert.equal(bad.problems[0].level, 'warning');
});
test('the list says how many steps a recipe has, and the order of the sections', () => {
  const x = indexRecipes({ 'a.md': md('sides') }, '', sections);
  assert.equal(x.recipes[0].steps, 2); assert.deepEqual(x.sections, [...sections.map(s => s.name), 'Other']);
});
test('every recipe on the site has a section', () => {
  const files = Object.fromEntries(readdirSync('recipes').map(f => [f, readFileSync(`recipes/${f}`, 'utf8')])), x = indexRecipes(files, '', sections);
  const count = {}; for (const r of x.recipes) count[r.section] = (count[r.section] || 0) + 1;
  assert.deepEqual(count, { 'Breakfast and lunch': 4, Mains: 15, Sides: 5, Sauces: 2, 'Sweet things': 7, Drinks: 1 });
});
test('sections fill the shortest column, starting in order', () => {
  const s = (name, n) => ({ name, items: Array(n).fill(0) }), all = [s('B', 4), s('M', 15), s('S', 5), s('C', 2), s('W', 7), s('D', 1)];
  const names = n => intoColumns(all, n).map(c => c.map(x => x.name).join(''));
  assert.deepEqual(names(1), ['BMSCWD']); assert.deepEqual(names(3), ['BCD', 'M', 'SW']);
  assert.deepEqual(intoColumns([s('B', 1)], 3).map(c => c.length), [1, 0, 0]);
});
