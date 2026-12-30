import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { parseRecipe, parseTagGroups, slug, formatMinutes } from '../js/recipe.js';
const good = `---
title: Tomato soup
description: Quick: and warm.
servings: 4
tags: [soup, Quick]
related: [garlic-bread]
---
## Soften the onions (10 min)
- 2 onions, finely chopped
- 30 g butter

Melt the **butter**.

## Simmer (1 hr 5 min)
- 20 g butter

Simmer.

## Notes
Freezes well.
`;
const errs = r => r.problems.filter(p => p.level === 'error').map(p => p.message);

test('reads a recipe', () => {
  const r = parseRecipe(good);
  assert.equal(r.title, 'Tomato soup'); assert.equal(r.description, 'Quick: and warm.'); assert.equal(r.servings, '4');
  assert.deepEqual(r.tags, ['soup', 'quick']); assert.deepEqual(r.related, ['garlic-bread']);
  assert.equal(r.steps.length, 2); assert.equal(r.minutes, 75); assert.equal(r.steps[0].title, 'Soften the onions');
  assert.equal(r.steps[0].ingredients.length, 2); assert.equal(r.notes, 'Freezes well.'); assert.deepEqual(r.problems, []);
});
test('Windows line endings and a byte order mark make no difference', () =>
  assert.deepEqual(parseRecipe('\uFEFF' + good.replace(/\n/g, '\r\n')), parseRecipe(good)));
test('lists can be written with commas or on separate lines', () => {
  assert.deepEqual(parseRecipe(good.replace('[soup, Quick]', 'soup, quick')).tags, ['soup', 'quick']);
  assert.deepEqual(parseRecipe(good.replace(' [soup, Quick]', '\n  - soup\n  - quick')).tags, ['soup', 'quick']);
});
test('times in the forms people write', () => {
  for (const [s, n] of [['10 min', 10], ['10 minutes', 10], ['1 hr 20 min', 80], ['1h', 60], ['1.5 hours', 90], ['10-15 min', 15], ['1½ hours', 90], ['2 days', 2880]])
    assert.equal(parseRecipe(good.replace('10 min', s)).steps[0].minutes, n, s);
});
test('other brackets in a heading are not a time', () => {
  const r = parseRecipe(good.replace('(10 min)', '(gently) (10 min)')); assert.equal(r.steps[0].title, 'Soften the onions (gently)');
});
test('a missing time is a warning, not a failure', () => {
  const r = parseRecipe(good.replace(' (10 min)', '')); assert.equal(errs(r).length, 0); assert.equal(r.timeIncomplete, true);
  assert.match(r.problems[0].message, /Soften the onions.*no time/);
});
test('mistakes are explained in plain English', () => {
  assert.match(errs(parseRecipe('hello'))[0], /three dashes/);
  assert.match(errs(parseRecipe(good.replace('title: Tomato soup\n', '')))[0], /title/);
  assert.match(errs(parseRecipe(good.replace('servings: 4\n', '')))[0], /servings/);
  assert.match(errs(parseRecipe(good.slice(0, good.indexOf('## Soften'))))[0], /no steps/);
  assert.match(errs(parseRecipe(good.replace('## Soften', '- 1 leek\n\n## Soften')))[0], /1 leek.*before the first step/);
});
test('tag groups', () => assert.deepEqual(parseTagGroups('# Tags\n## Meal\n- Soup\n- dinner\n## Diet\n- vegan'),
  [{ name: 'Meal', tags: ['soup', 'dinner'] }, { name: 'Diet', tags: ['vegan'] }]));
test('slug and minutes', () => { assert.equal(slug("Shepherd's Pie.md"), 'shepherds-pie'); assert.equal(formatMinutes(75), '1 hr 15 min'); assert.equal(formatMinutes(60), '1 hr'); assert.equal(formatMinutes(5), '5 min'); });
