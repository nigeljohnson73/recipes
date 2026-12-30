import test from 'node:test';
import assert from 'node:assert/strict';
import './setup.mjs';
import { weightOf } from '../js/units.js';
// What one cup should weigh in grams. null: known, but never turned into or out of a weight.
const expected = {
  'milk chocolate chips': 170, 'white chocolate chips': 170, 'peanut butter chips': 170, 'milk chocolate': 170, 'dark chocolate': 170,
  'chocolate spread': 298, 'cocoa nibs': 120, 'cocoa powder': 85, 'chocolate milk': null, 'chocolate sauce': null, 'hot chocolate powder': null,
  'peanut butter': 270, 'almond butter': 272, 'unsalted butter': 227, 'buttermilk': null, 'buttermilk powder': 142, 'milk powder': 100, 'coconut milk': null,
  'butter beans': null, 'butter lettuce': null, 'cream cheese': 230, 'cream of tartar': 142, 'cream crackers': null, 'ice cream': null,
  'rice flour': 142, 'brown rice flour': 142, 'oat flour': 92, 'coconut flour': 128, 'gram flour': 85, 'rye flour': 106, 'almond flour': 96, 'bread flour': 125, 'flour tortillas': null,
  'arborio rice': 190, 'cooked rice': 170, 'rice krispies': 28, 'rice noodles': null, 'rice paper': null, 'cauliflower rice': null, 'rice wine vinegar': null,
  'coconut sugar': 154, 'maple sugar': 156, 'icing sugar': 115, 'light brown sugar': 213, 'sugar syrup': null, 'maple syrup': 315,
  'coconut flakes': 60, 'desiccated coconut': 85, 'coconut oil': null, 'peanut oil': null, 'peanuts': 142,
  'whole almonds': 142, 'flaked almonds': 86, 'ground almonds': 96, 'almond extract': null, 'almond milk': null, 'split peas': 190, 'frozen peas': 145,
  'honey': 340, 'honey mustard': null, 'garlic salt': 284, 'salt beef': null, 'stock cubes': null, 'water chestnuts': null, 'wine gums': null,
};
for (const [name, want] of Object.entries(expected)) test(`${name} is ${want === null ? 'not converted by weight' : `${want} g a cup`}`, () => {
  const w = weightOf(name);
  assert.equal(typeof w === 'number' ? Math.round(w * 236.588) : w, want);
});
