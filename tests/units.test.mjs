import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { parseIngredient as p, formatIngredient as f, addUp, convertText as t } from '../js/units.js';
const show = (line, sys) => { const r = f(p(line), sys); return [r.amount, r.name].filter(Boolean).join(' '); };
const is = (line, sys, want) => assert.equal(show(line, sys), want, `${line} in ${sys}`);
const total = (lines, sys) => addUp(lines.map(p), sys).map(r => [r.amount, r.name].filter(Boolean).join(' '));

test('reads amount, unit, name and preparation', () => {
  const i = p('200 g onions, finely chopped');
  assert.deepEqual([i.qty, i.unit, i.name, i.prep], [200, 'g', 'onions', 'finely chopped']);
});
test('reads the ways people write numbers', () => {
  for (const [s, n] of [['200g flour', 200], ['1/2 onion', .5], ['1 1/2 onions', 1.5], ['½ onion', .5], ['1½ onions', 1.5], ['1.5 kg beef', 1.5], ['1,000 g beef', 1000], ['a pinch of salt', 1], ['half an onion', .5], ['an onion', 1]])
    assert.equal(p(s).qty, n, s);
});
test('keeps an exact metric amount as written', () => { is('375 g plain flour', 'metric', '375 g plain flour'); is('1.25 kg beef', 'metric', '1.25 kg beef'); is('1250 g beef', 'metric', '1.25 kg beef'); });
test('weighs cups in grams by default', () => { is('1 cup plain flour', 'metric', '125 g plain flour'); is('1 cup caster sugar', 'metric', '200 g caster sugar'); is('1 stick butter', 'metric', '115 g butter'); });
test('liquids stay as ml', () => { is('1 cup milk', 'metric', '235 ml milk'); is('1 cup coconut milk', 'metric', '235 ml coconut milk'); is('1 cup peanut oil', 'metric', '235 ml peanut oil'); });
test('a plain pint is a UK pint, a US pint is not', () => { is('1 pint milk', 'metric', '570 ml milk'); is('1 US pint milk', 'metric', '470 ml milk'); is('1 UK pint milk', 'metric', '570 ml milk'); is('10 fl oz milk','metric','280 ml milk'); });
test('spoons show grams when the weight is known', () => { is('2 tbsp plain flour', 'metric', '16 g (2 tbsp) plain flour'); is('2 tbsp olive oil', 'metric', '2 tbsp olive oil'); is('1 tsp smoked paprika', 'metric', '1 tsp smoked paprika'); });
test('a weight in brackets teaches the app', () => { is('1 cup (150 g) cherry tomatoes', 'metric', '150 g cherry tomatoes'); is('1 cup (150 g) cherry tomatoes', 'us', '1 cup cherry tomatoes'); });
test('UK units', () => { is('500 g beef mince', 'uk', '1 lb 2 oz beef mince'); is('200 g onions', 'uk', '7 oz onions'); is('600 ml stock', 'uk', '1 pint 1 fl oz stock'); is('1 lb beef', 'uk', '1 lb beef'); is('1 cup plain flour', 'uk', '4½ oz plain flour'); is('10 ml vanilla extract','uk','2 tsp vanilla extract'); });
test('US units', () => { is('250 g plain flour', 'us', '2 cups plain flour'); is('30 g butter', 'us', '2 tbsp butter'); is('500 g beef mince', 'us', '1 lb 2 oz beef mince'); is('1 pint milk', 'us', '2⅓ cups milk'); is('1½ cups milk', 'us', '1½ cups milk'); is('1 UK pint milk','uk','1 pint milk'); });
test('rounding never says 16 oz or 0', () => { is('450 g beef', 'uk', '1 lb beef'); is('1 g saffron', 'uk', '1 g saffron'); });
test('compound pounds and ounces', () => { is('1 lb 4 oz beef', 'metric', '570 g beef'); is('1 lb 4 oz beef', 'uk', '1 lb 4 oz beef'); });
test('ranges', () => { is('2-3 carrots, sliced', 'metric', '2–3 carrots'); is('100-150 g peas', 'metric', '100–150 g peas'); is('100-150 g peas', 'uk', '3½–5½ oz peas'); });
test('tins', () => { is('2 x 400 g tins chopped tomatoes', 'metric', '2 × 400 g tins chopped tomatoes'); is('2 x 400 g tins chopped tomatoes', 'uk', '2 × 14 oz tins chopped tomatoes'); is('1 x 400 g tin chopped tomatoes', 'metric', '1 × 400 g tin chopped tomatoes'); is('400 g tin chopped tomatoes', 'metric', '1 × 400 g tin chopped tomatoes'); });
test('things without a unit', () => { is('2 onions', 'uk', '2 onions'); is('salt, to taste', 'metric', 'salt'); is('2 cloves garlic', 'metric', '2 cloves garlic'); is('2 garlic cloves, crushed', 'metric', '2 cloves garlic'); is('2 large eggs','us','2 large eggs'); });
test('butter beans are not butter', () => is('1 cup butter beans', 'metric', '235 ml butter beans'));
test('adds up across steps', () => {
  assert.deepEqual(total(['30 g butter', '20 g butter, melted'], 'metric'), ['50 g butter']);
  assert.deepEqual(total(['1 onion, chopped', '2 onions, sliced'], 'metric'), ['3 onions']);
  assert.deepEqual(total(['200 g plain flour', '2 tbsp plain flour'], 'metric'), ['215 g plain flour']);
  assert.deepEqual(total(['1 tbsp olive oil', '2 tbsp olive oil'], 'metric'), ['3 tbsp olive oil']);
  assert.deepEqual(total(['1 clove garlic', '2 garlic cloves'], 'metric'), ['3 cloves garlic']);
  assert.deepEqual(total(['1 x 400 g tin tomatoes', '2 x 400 g tins tomatoes'], 'metric'), ['3 × 400 g tins tomatoes']);
  assert.deepEqual(total(['1-2 carrots', '1 carrot'], 'metric'), ['2–3 carrots']);
  assert.deepEqual(total(['1 tomato','1 tomato'], 'metric'), ['2 tomatoes']);
});
test('never loses amounts it cannot combine', () => {
  assert.deepEqual(total(['100 g spinach', '1 handful spinach'], 'metric'), ['100 g + 1 handful spinach']);
  assert.deepEqual(total(['1 tsp salt', 'salt, to taste'], 'metric'), ['6 g (1 tsp) salt']);
  assert.equal(addUp(['1 tsp salt', 'salt, to taste'].map(p), 'metric')[0].prep, 'plus extra');
  assert.deepEqual(total(['salt', 'salt, to taste'], 'metric'), ['salt']);
});
test('oven temperatures', () => {
  assert.equal(t('Heat the oven to 180°C.', 'us'), 'Heat the oven to 350 °F.');
  assert.equal(t('Heat the oven to 200C.', 'us'), 'Heat the oven to 400 °F.');
  assert.equal(t('Heat the oven to 350 °F.', 'metric'), 'Heat the oven to 180 °C.');
  assert.equal(t('Heat the oven to 180 °C.', 'uk'), 'Heat the oven to 180 °C (gas 4).');
  assert.equal(t('Heat the oven to 160 °C fan.', 'uk'), 'Heat the oven to 160 °C fan (gas 4).');
  assert.equal(t('Cook until it reads 75 °C inside.', 'us'), 'Cook until it reads 167 °F inside.');
  assert.equal(t('Heat the oven to 180 °C (350 °F).', 'metric'), 'Heat the oven to 180 °C.');
});
test('amounts inside instructions', () => {
  assert.equal(t('Add 100 ml of the stock.', 'us'), 'Add 7 tbsp of the stock.');
  assert.equal(t('Add 1 cup of the flour.', 'metric'), 'Add 125 g of the flour.');
  assert.equal(t('Grease a 20 cm tin.', 'us'), 'Grease an 8 inch tin.');
  assert.equal(t('Grease a 9 inch tin.', 'metric'), 'Grease a 23 cm tin.');
  assert.equal(t('Stir for 10 minutes, then add 2 eggs.', 'us'), 'Stir for 10 minutes, then add 2 eggs.');
});
test('thin things stay thin', () => {
  assert.equal(t('Roll out until 2 mm thick.', 'us'), 'Roll out until 1/16 inch thick.');
  assert.equal(t('Roll out to a 3mm sheet.', 'uk'), 'Roll out to a 1/8 inch sheet.');
});
test('tiny weights are not rounded up', () => { is('0.75 g saffron', 'uk', '0.75 g saffron'); is('3.4 g ground cinnamon', 'us', '3.4 g ground cinnamon'); });
test('web addresses are left alone', () => assert.equal(t('[Video](https://x.com/a?v=20cm-100g-180C)', 'us'), '[Video](https://x.com/a?v=20cm-100g-180C)'));
test('pieces of ginger', () => { is('1 piece ginger, about 6 cm long', 'metric', '1 piece ginger'); is('2 tbsp mirin', 'metric', '2 tbsp mirin'); });
test('fridge temperatures convert', () => assert.equal(t('Chilled to 4 °C, not 20 °C.', 'us'), 'Chilled to 39 °F, not 68 °F.'));
test('small weights keep their differences in ounces', () => {
  assert.equal(t('Medium is 53-63 g and large is 63-73 g.', 'uk'), 'Medium is 1¾–2¼ oz and large is 2¼–2½ oz.');
});
test('the totals say when something is optional, unless another step needs it', () => {
  const notes = lines => addUp(lines.map(p), 'metric').map(r => r.prep);
  assert.deepEqual(notes(['60 g gouda cheese, finely grated, optional', '65 g butter, cubed']), ['optional', '']);
  assert.deepEqual(notes(['1 tbsp butter, optional', '20 g butter']), ['']);
});
