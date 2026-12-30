import test from 'node:test';
import assert from 'node:assert/strict';
import { text, problems } from './setup.mjs';
import { loadConversions, parseIngredient, formatIngredient } from '../js/units.js';
const show = (l, s = 'metric') => { const r = formatIngredient(parseIngredient(l), s); return `${r.amount} ${r.name}`; };
test('the shipped file has no mistakes', () => assert.deepEqual(problems, []));
test('a new unit, ingredient and counted word all work once added', () => {
  assert.deepEqual(loadConversions(text
    .replace('- stone =', '- gill = 142 ml\n- stone =')
    .replace('- salt:', '- chia seeds: 1 gill = 100 g\n- salt:')
    .replace('- clove', '- clove\n- wedge')), []);
  assert.equal(show('2 gills milk'), '280 ml milk'); assert.equal(show('1 gill chia seeds'), '100 g chia seeds');
  assert.equal(show('2 wedges lemon'), '2 wedges lemon');
  loadConversions(text);
});
test('changing a weight changes the result', () => {
  loadConversions(text.replace('- flour: 1 cup = 125 g', '- flour: 1 cup = 140 g'));
  assert.equal(show('1 cup plain flour'), '140 g plain flour'); loadConversions(text);
});
test('a mistake is explained and does not break the rest', () => {
  const p = loadConversions(text.replace('- stone = 6350.29 g', '- stone = heavy') .replace('- salt: 1 tsp = 6 g', '- salt: 1 blob = 6 g'));
  assert.equal(p.length, 2); assert.match(p[0].message, /stone = heavy/); assert.match(p[1].message, /blob/);
  assert.equal(show('1 cup plain flour'), '125 g plain flour'); loadConversions(text);
});
test('works with Windows line endings', () => { assert.deepEqual(loadConversions(text.replace(/\n/g, '\r\n')), []); assert.equal(show('1 lb beef'), '450 g beef'); loadConversions(text); });
