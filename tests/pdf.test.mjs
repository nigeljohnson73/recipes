import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { blocks } from '../js/recipe.js';
import { runs, printable, fileName } from '../js/pdf.js';
test('splits text into headings, paragraphs and lists', () => {
  assert.deepEqual(blocks('One\ntwo\n\n### More\n- a\n- b\n\n1. x\n2. y'), [
    { type: 'p', text: 'One two' }, { type: 'h3', text: 'More' }, { type: 'ul', items: ['a', 'b'] }, { type: 'ol', items: ['x', 'y'] }]);
});
test('bold, italic and links become separate pieces', () => {
  assert.deepEqual(runs('Make **this** and [that](https://x.com/a?b=1), *now*', 'https://site/'), [
    { text: 'Make ' }, { text: 'this', bold: true }, { text: ' and ' }, { text: 'that', href: 'https://x.com/a?b=1' }, { text: ', ' }, { text: 'now' }]);
  assert.equal(runs('[mash](#/recipe/baked-mash)', 'https://site/')[0].href, 'https://site/#/recipe/baked-mash');
});
test('fractions the font lacks are written out', () => { assert.equal(printable('2⅓ cups, ⅔ cup, 1½ tsp'), '2 1/3 cups, 2/3 cup, 1½ tsp'); });
test('file names are safe to save anywhere', () => {
  assert.equal(fileName("Air fryer 'grilled cheese' and bacon"), 'Air fryer grilled cheese and bacon.pdf'); assert.equal(fileName('Crème: a/b?'), 'Crème a b.pdf'); assert.equal(fileName('???'), 'Recipe.pdf');
});
