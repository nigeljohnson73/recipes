# Nosh

**Open the site: https://nigeljohnson73.github.io/recipes/**

Recipes with shopping totals, a prep list, and steps you can tick off.

## Add a recipe

1. On the site's front page, choose **Add a recipe** at the bottom. (Or in this repository, open `recipes` and choose **Add file > Create new file**.)
2. Name the file after the recipe, ending in `.md`, such as `leek-pie.md`.
3. Fill in the template and choose **Commit changes**.

It appears on the site a minute or two later. If something in the file needs fixing, the other recipes still publish, the front page says what to change, and GitHub emails you.

## Writing a recipe

    ---
    title: Tomato soup
    description: A quick weeknight soup.
    servings: 4
    tags: [soup, vegetarian, quick]
    related: [garlic-bread]
    ---

    ## Soften the onions (10 min)
    - 2 onions, finely chopped
    - 30 g butter

    Melt the butter and cook the onions gently.

- Each step is a `##` heading with its time in brackets. The total time is the sum of these.
- List what each step uses, one per line. Anything after the first comma is preparation.
- Use the same name for the same ingredient, so that it adds up.
- `related` uses the other recipes' file names, without `.md`.
- A `## Notes` section at the end is optional.

### Where it goes on the front page

The front page has sections, such as Mains and Sides. A recipe goes in the section of its first matching tag. To choose for yourself, add a line such as `section: Mains` under the tags.

### Servings

`servings: 4` or `4-6` is a number of people. `12 (skewers)` shows as "Makes 12 skewers". Start with the number, so that people can change it and have the amounts follow. Amounts inside a step's text don't change, so keep them in the lists where you can.

### Amounts

Write in metric, UK or US units: `200 g`, `1 lb 4 oz`, `1 1/2 cups`, `2-3`, `2 x 400 g tins`, `a pinch of`.

- A plain `pint` or `fl oz` is the UK size. Write `US pint` for the American one.
- A plain `cup` is a US cup (236.6 ml). `metric cup` is 250 ml.
- If the app doesn't know what something weighs, put it in brackets: `1 cup (150 g) cherry tomatoes`.
- Oven temperatures and tin sizes in the instructions are converted too.

## Gather ingredients for several recipes

Choose **Add to pantry list** on each recipe, then **Pantry** at the top. The list is kept on that device; **Send the list** shares what is still to get. **Add to Listonic** opens the same items in the Listonic shopping app, where you pick a list to add them to.

## Share or print a recipe

Choose **Share as PDF** (phones and tablets) or **Save as PDF** (computers) on the recipe's page. It uses whichever units are selected.

## Install it on a phone

- **iPhone or iPad:** open the site in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open the site in Chrome, tap the **⋮** menu, then **Add to Home screen** or **Install app**.

After the first visit it also works without a signal. Changes appear the next time it is opened online.

## Change the conversions

Edit `conversions.md` to add units, ingredient weights or counted words. If the app mistakes one ingredient for another, such as rice flour for rice, add its full name there too.

## Change the tag groups

Edit `tags.md`.

## Change the front page sections

Edit `sections.md` to rename, reorder or add sections, and to say which tags belong to each.

## Run it on a computer

    node scripts/build.mjs
    npx serve _site

`npm test` runs the checks.
