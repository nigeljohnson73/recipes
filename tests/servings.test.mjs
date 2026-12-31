import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { parseIngredient as p, formatIngredient as f, addUp, scale, toGather } from '../js/units.js';
import { parseRecipe, readServings, showServings, forServings, shoppingText, listonicItems } from '../js/recipe.js';
const by = (line, n, sys = 'metric') => { const r = f(scale(p(line), n), sys); return [r.amount, r.name].filter(Boolean).join(' '); };

test('scaling changes every kind of amount', () => {
  assert.equal(by('2 onions, chopped', 2), '4 onions');
  assert.equal(by('2-3 carrots', 2), '4–6 carrots');
  assert.equal(by('1 cup plain flour', 2), '250 g plain flour');
  assert.equal(by('2 x 400 g tins chopped tomatoes', 1.5), '3 × 400 g tins chopped tomatoes');
  assert.equal(by('4 cloves garlic', .5), '2 cloves garlic');
  assert.equal(by('2 tsp smoked paprika', 3, 'us'), by('6 tsp smoked paprika', 1, 'us'));
  assert.equal(by('salt, to taste', 4), 'salt');
  assert.equal(by('1 lb 4 oz beef', 2, 'uk'), '2 lb 8 oz beef');
  assert.equal(by('1 cup (150 g) cherry tomatoes', 2), '300 g cherry tomatoes');
});
test('scaled weights are neat, but whole multiples stay exact', () => {
  assert.equal(by('375 g plain flour', 1.25), '470 g plain flour');
  assert.equal(by('125 g plain flour', 3), '375 g plain flour');
  assert.equal(by('1 onion', .125), '⅛ onion');
});
test('scaling leaves the original alone', () => { const i = p('100 g butter'); scale(i, 3); assert.equal(f(i, 'metric').amount, '100 g'); assert.equal(scale(i, 3).raw, i.raw); });
test('scaled steps still add up', () => assert.equal(addUp(['100 g butter', '25 g butter'].map(l => scale(p(l), 2)), 'metric')[0].amount, '250 g'));

test('servings in the forms the recipes use', () => {
  const s = (t, n) => showServings(readServings(t), n);
  assert.deepEqual(s('4'), { word: 'Serves', amount: '4', note: '' });
  assert.deepEqual(s('4-6', 8), { word: 'Serves', amount: '8–12', note: '' });
  assert.deepEqual(s('12 (skewers)', 6), { word: 'Makes', amount: '6 skewers', note: '' });
  assert.deepEqual(s('12 (deep pies with lids, or 18-20 without)'), { word: 'Makes', amount: '12 deep pies', note: 'with lids, or 18-20 without' });
  assert.deepEqual(s('12 (deep pies with lids, or 18-20 without)', 24), { word: 'Makes', amount: '24 deep pies', note: '' });
  assert.deepEqual(s('6 (180 ml ramekins)', 3), { word: 'Serves', amount: '3', note: '180 ml ramekins' });
  assert.deepEqual(s('2 (4 small sandwiches)', 4), { word: 'Serves', amount: '4', note: '' });
  assert.deepEqual(s('A crowd'), { word: 'Serves', amount: 'A crowd', note: '' });
  assert.equal(readServings('A crowd').base, null);
});
test('every recipe has servings that can be changed', () => {
  for (const file of readdirSync('recipes').filter(x => x.endsWith('.md'))) assert.ok(readServings(parseRecipe(readFileSync(`recipes/${file}`, 'utf8')).servings).base, file);
});
test('a recipe for a different number', () => {
  const r = parseRecipe('---\ntitle: A\nservings: 4\n---\n## Cook (5 min)\n- 2 onions\n\nFry.\n');
  assert.equal(f(forServings(r, 6).steps[0].ingredients[0], 'metric').amount, '3');
  assert.equal(forServings(r, 4), r); assert.equal(forServings(r, undefined), r);
});
test('the shopping list as a message', () => assert.equal(
  shoppingText([{ title: 'Soup', servings: 'serves 4' }], [{ amount: '2', name: 'onions', prep: '' }, { amount: '', name: 'chives', prep: 'optional' }]),
  'From the pantry\nSoup (serves 4)\n\n• 2 onions\n• chives (optional)'));
test('the pantry list shows exact amounts, and leaves out tap water', () => {
  const buy = lines => toGather(lines.map(l => scale(p(l), 1.25)), 'metric').map(i => [i.amount, i.name].filter(Boolean).join(' '));
  assert.deepEqual(buy(['1 shallot', '1 x 400 g tin tomatoes', '100 g butter', '100 ml cold water', '500 ml water, boiling', '100 ml coconut water']), ['1¼ shallots', '1¼ × 400 g tins tomatoes', '125 g butter', '125 ml coconut water']);
});
test('the pantry list for Listonic is one comma between items and none inside them', () => assert.equal(
  listonicItems([{ amount: '500 g', name: 'chicken thighs', prep: '' }, { amount: '', name: 'salt, flaky', prep: '' }, { amount: '20 g', name: 'gouda <b>', prep: 'optional' }]),
  '500 g chicken thighs, salt flaky, 20 g gouda b (optional)'));
