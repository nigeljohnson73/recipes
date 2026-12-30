// Lists the recipes, checks them and copies the site into _site/. Runs on GitHub after every change.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, cpSync, rmSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseRecipe, slug, parseTagGroups, sectionOf } from '../js/recipe.js';
import { loadConversions } from '../js/units.js';

// GitHub counts every publish, so the version goes up by itself.
export function buildInfo(env, now = new Date()) {
  return { version: env.GITHUB_RUN_NUMBER ? `1.${env.GITHUB_RUN_NUMBER}` : 'preview', date: now.toISOString(), commit: (env.GITHUB_SHA || '').slice(0, 7) };
}

// GitHub may go on handing out an old copy of a file for ten minutes, each file on its own clock (and it ignores anything
// after a ?). So each version's files are published in a folder of their own, such as v1.23/, that has never held anything
// else: a page gets all of one version or all of another, never a mixture. The same files are also published outside it,
// for an old copy of index.html whose own folder has gone.
export const VERSIONED = ['css', 'js', 'recipes', 'conversions.md', 'tags.md'];
export function stamp(file, text, build) {
  const at = `v${build.version}/`;
  if (file === 'index.html') return text
    .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/, `<link rel="stylesheet" href="${at}$1" onerror="this.onerror=null;this.href='$1'">`)
    .replace(/<script type="module" src="(js\/[^"]+)">/, `<script type="module" src="${at}$1" onerror="const s=document.createElement('script');s.type='module';s.src='$1';document.head.append(s)">`)
    .replace('name="build" content=""', () => `name="build" content="${JSON.stringify(build).replace(/"/g, '&quot;')}"`);
  if (file === 'sw.js') return text.replace("VERSION = ''", () => `VERSION = '${build.version}'`);
  return text.replaceAll('url(../fonts/', 'url(../../fonts/');      // the style sheet, now one folder further down
}

export function indexRecipes(files, repo, sections = []) {
  const recipes = [], problems = [], related = [];
  for (const file of Object.keys(files).sort()) {
    if (!/\.md$/i.test(file) || file.startsWith('_')) continue;
    const r = parseRecipe(files[file]), id = slug(file);
    const add = (level, message) => problems.push({ file, level, message });
    for (const p of r.problems) add(p.level, p.message);
    if (recipes.some(x => x.id === id)) { add('error', 'Another recipe file has almost the same name. Rename one of them.'); continue; }
    if (r.problems.some(p => p.level === 'error')) continue;
    for (const s of r.steps) for (const i of s.ingredients)
      if (i.type === 'ml' && i.perMl === undefined && i.parts.some(p => p.unit.size > 100 && !['ml', 'l', 'cl', 'dl'].includes(p.unit.id)))
        add('warning', `“${i.raw}” can't be shown in grams. Add “${i.name}” to conversions.md, under “Ingredient weights” or “Measured by volume”.`);
    if (r.section && !sections.some(s => s.name.toLowerCase() === r.section.toLowerCase())) add('warning', `There is no section called “${r.section}”. The ones there are: ${sections.map(s => s.name).join(', ')}.`);
    recipes.push({ id, file, title: r.title, description: r.description, servings: r.servings, tags: r.tags, section: sectionOf(r, sections), steps: r.steps.length, minutes: r.minutes, timeIncomplete: r.timeIncomplete, ingredients: [...new Set(r.steps.flatMap(s => s.ingredients.map(i => i.name.toLowerCase())))], version: createHash('sha256').update(files[file]).digest('hex').slice(0, 10) });
    related.push([file, r.related]);
  }
  for (const [file, ids] of related) for (const id of ids)
    if (!recipes.some(r => r.id === id)) problems.push({ file, level: 'warning', message: `The related recipe “${id}” was not found.` });
  recipes.sort((a, b) => a.title.localeCompare(b.title));
  return { repo, sections: [...sections.map(s => s.name), 'Other'], recipes, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const conversionProblems = loadConversions(readFileSync('conversions.md', 'utf8'));
  const files = Object.fromEntries(readdirSync('recipes').filter(f => /\.md$/i.test(f)).map(f => [f, readFileSync(`recipes/${f}`, 'utf8')]));
  const index = indexRecipes(files, process.env.GITHUB_REPOSITORY || '', parseTagGroups(readFileSync('sections.md', 'utf8')));
  index.build = buildInfo(process.env);
  index.problems.unshift(...conversionProblems.map(p => ({ file: 'conversions.md', ...p })));
  rmSync('_site', { recursive: true, force: true }); mkdirSync('_site');
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'icon.svg', 'qr.svg', 'icons', 'conversions.md', 'tags.md', 'css', 'js', 'fonts', 'recipes']) cpSync(f, `_site/${f}`, { recursive: true });
  const folder = `_site/v${index.build.version}`;
  for (const f of VERSIONED) cpSync(f, `${folder}/${f}`, { recursive: true });
  const put = (f, to) => writeFileSync(to, stamp(f, readFileSync(f, 'utf8'), index.build));
  put('index.html', '_site/index.html'); put('sw.js', '_site/sw.js'); put('css/style.css', `${folder}/css/style.css`);
  writeFileSync(`${folder}/index.json`, JSON.stringify(index, null, 1));
  writeFileSync('_site/index.json', JSON.stringify(index, null, 1));

  const errors = index.problems.filter(p => p.level === 'error');
  const report = [`Version ${index.build.version}: ${index.recipes.length} recipes published.`, ...index.problems.map(p => `- ${p.level === 'error' ? 'Needs fixing' : 'Worth a look'}: ${p.file}: ${p.message}`)].join('\n');
  console.log(report);
  if (process.env.GITHUB_ACTIONS) for (const p of index.problems) console.log(`::${p.level} title=${p.file}::${p.message}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `errors=${errors.length}\n`);
}
