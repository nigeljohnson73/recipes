import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { matches } from '../js/recipe.js';
import { indexRecipes } from '../scripts/build.mjs';
const r = { title: 'Crème brûlée', description: 'Sugar armoured custard.', tags: ['desserts', 'french'], ingredients: ['double cream', 'egg yolks'] };
test('search looks at the title, description, tags and ingredients', () => {
  for (const q of ['', '  ', 'creme', 'BRULEE', 'custard', 'french', 'egg yolk', 'cream french', "crème"]) assert.ok(matches(r, { q }), q);
  for (const q of ['chicken', 'cream chicken']) assert.ok(!matches(r, { q }), q);
});
test('search and tags work together', () => { assert.ok(matches(r, { q: 'sugar', tags: ['french'] })); assert.ok(!matches(r, { q: 'sugar', tags: ['quick'] })); });
test('the list of recipes includes what is in them', () => {
  const x = indexRecipes({ 'a.md': '---\ntitle: A\nservings: 2\n---\n## Cook (5 min)\n- 1 onion, chopped\n- 200 ml coconut milk\n\n## Eat (1 min)\n- 1 onion\n' }, '');
  assert.deepEqual(x.recipes[0].ingredients, ['onion', 'coconut milk']);
});
