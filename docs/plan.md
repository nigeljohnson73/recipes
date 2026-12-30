# Recipe site: plan

1. `js/units.js` - parseIngredient, formatIngredient, addUp, convertText. Tests: `tests/units.test.mjs`.
2. `js/recipe.js` - parseRecipe, parseTagGroups, slug, formatMinutes. Tests: `tests/recipe.test.mjs`.
3. `scripts/build.mjs` - writes `_site/` with `index.json`; reports problems. Tests: `tests/build.test.mjs`.
4. `index.html`, `css/style.css`, `js/app.js` - screens. Checked in a real browser at three sizes.
5. `.github/workflows/publish.yml`, `README.md`, starter recipes.

**Likely to bite:** Windows line endings; curly fractions and "200g" without a space; the same ingredient as singular and plural; ingredient names containing another ingredient (butter beans, coconut milk); a recipe with one mistake taking the site down.
