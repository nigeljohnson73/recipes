import { readFileSync } from 'node:fs';
import { loadConversions } from '../js/units.js';
export const text = readFileSync(new URL('../conversions.md', import.meta.url), 'utf8');
export const problems = loadConversions(text);
