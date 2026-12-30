# Recipe site: design

**Why:** cook from it at the hob, shop from it, plan at a desk. Readable at arm's length, quick to tick off, trivial to add to.

**Approaches considered**
1. Plain HTML/CSS/JS, with a GitHub Action that lists the recipes (chosen: nothing to maintain, adding a file is enough).
2. Static site framework (more upkeep, no benefit at this size).
3. App asks GitHub's API for the file list (no Action, but rate limited per visitor).

**Decisions**
- One markdown file per recipe in `recipes/`. Everything else (totals, prep list, total time) is worked out from the steps.
- Units: Metric (default), UK, US. Metric weighs in grams wherever a weight is known; liquids are ml.
- An unqualified pint, fl oz, quart or gallon is UK. Prefix `US` to override. An unqualified cup is a US cup (236.6 ml); `metric cup` is 250 ml.
- Spoons stay as spoons; where the weight is known, metric shows grams with the spoons in brackets.
- `1 cup (150 g) cherry tomatoes` tells the app the weight of something it does not know.
- Ticking: every ingredient and prep item; and each summary section and step as a whole, which folds and fades. Saved per device.
- Tags are grouped by `tags.md`; unlisted tags appear under Other.
- A broken recipe never blocks the others. It is left out, reported on the front page, and fails a separate check so GitHub emails the owner.

- Installs as an app on phones (`manifest.webmanifest`). `sw.js` keeps a copy for use without a signal, and always tries the network first.

- Servings can be changed on a recipe or the pantry list, which share one number per recipe per device. Only the ingredient lists are scaled; the page says the instructions, times and tin sizes are not.
- `servings: 12 (skewers)` reads as "Makes 12 skewers". A size, as in `6 (180 ml ramekins)`, stays "Serves 6".
- The pantry list adds up several recipes, shows exact amounts and leaves out tap water. Asking for more unticks what is needed again.
- Ticks more than three hours old are questioned when a recipe is opened, so the next cook doesn't start with folded steps.
- Search accepts small spelling slips, but only when the words as typed find nothing.

- GitHub can serve an old copy of a file for ten minutes, and ignores `?v=`, so each version's files are published in a folder of their own (`v1.23/`). About shows the version of the page itself, not of the recipe list.

- The front page is a contents page: every recipe on one line, in sections from `sections.md`, quickest first or A–Z (remembered per device). On wide screens each section goes in the shortest of three columns. The full tag list opens from "All tags"; `quick` and `favourites` have buttons of their own.
- "Carry on" shows the latest recipe with ticks from the last two days and steps still to do.

**Not included:** accounts, timers.
