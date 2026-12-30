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

**Not included:** serving scaling, search, accounts, timers.
