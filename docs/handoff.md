# Nosh: handoff

Everything a new chat needs to carry on with this project. **Read this first, and update it in the same commit as any change that makes a line here untrue.**

Last updated: 31 December 2026, at version 1.31.

## What it is

Nosh is the owner's recipe site, for cooking from, shopping from and planning with. It runs entirely in the browser: plain HTML, CSS and JavaScript, with no framework and no server.

- **Live site:** https://nigeljohnson73.github.io/recipes/
- **Repository:** `nigeljohnson73/recipes`, public, branch `main`
- **Holds:** 34 recipes, one markdown file each, in `recipes/`

Used mostly on an Android phone (412 px wide) and a wide desktop window (about 2,300 px), often in dark mode.

## Starting a new chat

1. Connect the repository with permission to push, and ask Claude to read `docs/handoff.md`.
2. Say what you want changed.

For Claude: always `git pull` before starting and again before pushing. The owner edits recipes directly on GitHub, sometimes while a chat is working, and those edits must be kept.

## How the owner likes to work

- Claude manages the setup, code, testing and publishing, and explains in plain English. British spelling.
- Small, clear requests: make the change, check it, publish it, say what changed.
- New designs: show the options before changing the live site. A canvas of working mock-ups went down well.
- **Never change recipe quantities.** The owner has cooked them. Wording can be made clearer.
- Say what was changed beyond the request, and what could not be tested.
- Passwords and two-factor codes are never typed in chat. The owner signs in to GitHub themselves.

## Publishing

A push to `main` publishes the site in about a minute, through `.github/workflows/publish.yml`.

- The version is `1.<run number>`, so it goes up by itself. About shows it.
- Each version's files go in a folder of their own, such as `v1.26/`. GitHub can serve an old copy of a file for ten minutes and ignores `?v=`, which once mixed new pages with old styles. **Don't undo this.** A visitor may see the previous version for up to ten minutes, but always a complete one.
- A recipe with a mistake is left out, reported on the front page, and fails a separate check so that GitHub emails the owner. The rest still publish.
- `npm test` does **not** run when publishing. Run it before every push.

## Where things are

| File | What it does |
|---|---|
| `recipes/*.md` | The recipes. `_template.md` is what "Add a recipe" starts from |
| `conversions.md` | Units, ingredient weights, counted words, and names that look like another ingredient |
| `tags.md` | How the tags are grouped under "All tags" |
| `sections.md` | The front page sections, their order, and which tags belong to each |
| `js/units.js` | Reading, converting, scaling and adding up amounts |
| `js/recipe.js` | Reading recipes, servings, search, spelling slips, sections |
| `js/app.js` | The screens and everything you tap |
| `js/pdf.js` | The PDF (jsPDF is in `js/vendor/`) |
| `sw.js` | The copy kept on the device for use without a signal |
| `scripts/build.mjs` | Checks the recipes and builds `_site/` |
| `docs/design.md` | Why things work as they do, in more detail |
| `README.md` | How to write a recipe and look after the site |

## Decisions that stand

**Units**
- Metric by default, in grams wherever a weight is known; also UK and US.
- A plain pint or fluid ounce is UK. `US pint` overrides it. A plain cup is a US cup (236.6 ml); `metric cup` is 250 ml.
- Spoons stay as spoons, with grams first where known: "27 g (2 tbsp)".

**Front page** (chosen from three designs)
- A contents page with one line per recipe, in sections: Breakfast and lunch, Starters, Mains, Sides, Sauces, Sweet things, Drinks. Empty sections don't show.
- A recipe goes in the section of its first matching tag. `section: Mains` in the file overrides that; satay chicken and the raspberry muffins use it.
- Quickest first, or A–Z within each section. The choice is remembered on the device.
- Quick and Favourites are one-tap buttons. Every tag, vegetarian included, is under "All tags". Several can be chosen, and all must match.
- Favourites have a star. The tag used to be `5*`.
- Search covers titles, descriptions, tags and ingredients, allows small spelling slips, and says "Uses lemon juice" when an ingredient matched.
- "Carry on" links to the recipe last ticked in the past two days, if it has steps left.
- Three columns on a wide screen, filled shortest first.

**Recipe page**
- Order: description, servings and time, Ingredients, Mise en place, Steps, notes, related, tags, PDF.
- Amounts line up on the right and names on the left. Wrapped lines start under the name.
- Changing the servings scales the ingredient lists and PDF. It does not change times, tin sizes or amounts inside the instructions, and the page says so.
- `servings: 12 (skewers)` shows as "Makes 12 skewers".
- Ticking the last item finishes the section, with Undo. Finished parts fold and fade; tapping the heading opens them for another look.
- "Done" comes at the end of each step. "Clear ticks" is the full wording on every screen size.
- Ticks more than three hours old bring up "Start again" or "Keep the ticks".
- On a wide screen, the step's name and ingredients are on the left, and every instruction starts on the same line beside them.
- The description uses the full width. Instructions are kept to about 80 characters a line.

**Pantry list** (was called the shopping list, and still is in the code)
- The page is "From the pantry", the button "Add to pantry list", the list "Gather these".
- It adds up several recipes and shows **exact** amounts, not rounded up. Water is left out.
- "Add to Listonic" sends what isn't ticked off to the Listonic app, using Listonic's own free button script (buttons.listonic.com). Listonic can't receive shared text, so "Send the list" doesn't reach it. It is one way only, amounts go as part of each item's name, which Listonic reads correctly (the owner tried it on their phone), and nothing is loaded from or sent to Listonic until the button is tapped.
- The number of servings is shared with the recipe page. Asking for more unticks what is needed again.

**Look**
- White enamel with a cobalt rim, yellow for favourites, Cabin type, light and dark. The icon is a sandwich ("sarmies").
- Everything you tap is at least 44 px tall. Text meets normal contrast rules.
- "Go dark" is in the footer.

**Phones**
- Installs as an app, works without a signal, and keeps the screen on while a recipe is open.
- Phones share the PDF through the share menu; computers save it.

## History

- The first four recipes were written for the site. Twenty-nine came from the owner's older repository, `nigeljohnson73/RECNET`, which was not changed. Sous vide poached eggs came later.
- Converting them turned up a few mistakes in the originals (satay temperature, chicken listed twice in the tarragon recipe, pie crust oven temperature, rice pudding time), which were corrected.
- Chicken is cooked to 75 °C, following Food Standards Agency advice.
- Two experience reviews were done and all their suggestions made. The second used Impeccable, a design skill by Paul Bakaus (github.com/pbakaus/impeccable). It was installed in one chat's workspace, not in this repository.
- Front page designs: https://claude.ai/artifact/GoQ1GNDtf2enJuWrccE4wt (private to the owner)
- Name and icon ideas: https://claude.ai/artifact/FKRDGKEWfJPbLxCguXKULi (private to the owner)

## Checking a change

1. `npm test`, then `node scripts/build.mjs`.
2. Look at it in a real browser at 320, 360, 412, 900, 1400 and 2300 px, light and dark. Nothing should scroll sideways.
3. Try what changed, then the usual path: search, open, tick, go back, pantry list.
4. After publishing, check that the live About page shows the new version.

The scripts used for steps 2 and 3 were throwaway ones and are not in the repository.

## Still open

- Satay chicken and peanut sauce are tagged `chinese`. Changing them to `indonesian` was suggested; not decided.
- The poached eggs recipe has room-temperature times for UK Medium and Large eggs, but no fridge-cold time for Large.
- Never tried on a real phone: the screen staying on, the picture WhatsApp shows with a link, and "Send the list" to WhatsApp or email.
- `npm test` could be added to the publishing workflow.
- Not included, by choice so far: timers and accounts.
