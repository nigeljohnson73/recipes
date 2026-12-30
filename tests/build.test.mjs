import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { indexRecipes, buildInfo } from '../scripts/build.mjs';
const md = (t, rel = '') => `---\ntitle: ${t}\nservings: 2\ntags: [soup]\nrelated: [${rel}]\n---\n## Cook (5 min)\n- 1 onion\n\nCook.\n`;
test('lists good recipes and leaves out broken ones', () => {
  const x = indexRecipes({ 'Leek Soup.md': md('Leek'), 'bad.md': 'oops', '_template.md': 'ignored', 'x.txt': 'ignored' }, '');
  assert.deepEqual(x.recipes.map(r => [r.id, r.file, r.minutes]), [['leek-soup', 'Leek Soup.md', 5]]);
  assert.equal(x.problems.length, 1); assert.equal(x.problems[0].file, 'bad.md');
});
test('a related recipe that does not exist is a warning', () => {
  const x = indexRecipes({ 'a.md': md('A', 'nope') }, ''); assert.equal(x.recipes.length, 1);
  assert.equal(x.problems[0].level, 'warning'); assert.match(x.problems[0].message, /nope/);
});
test('two files with the same address', () => {
  const x = indexRecipes({ 'leek soup.md': md('A'), 'leek-soup.md': md('B') }, ''); assert.equal(x.recipes.length, 1); assert.equal(x.problems[0].level, 'error');
});
test('says when something cannot be weighed', () => {
  const x = indexRecipes({ 'a.md': md('A').replace('1 onion', '1 cup cherry tomatoes') }, ''); assert.match(x.problems[0].message, /cherry tomatoes.*grams/);
});
test('a recipe gets a new version only when its text changes', () => {
  const v = text => indexRecipes({ 'a.md': text }, '').recipes[0].version;
  assert.ok(v(md('A'))); assert.equal(v(md('A')), v(md('A'))); assert.notEqual(v(md('A')), v(md('A').replace('Cook.', 'Fry.')));
});
test('each publish has its own version', () => {
  const now = new Date('2026-12-30T18:00:00Z');
  assert.deepEqual(buildInfo({ GITHUB_RUN_NUMBER: '14', GITHUB_SHA: 'abcdef1234567' }, now), { version: '1.14', date: '2026-12-30T18:00:00.000Z', commit: 'abcdef1' });
  assert.equal(buildInfo({}, now).version, 'preview');
});
