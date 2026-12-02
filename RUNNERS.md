# Runners: axe-core and IBM Equal Access

This fork drops HTML CodeSniffer and lets each URL be tested with
[axe-core](https://github.com/dequelabs/axe-core),
[IBM Equal Access](https://github.com/IBMa/equal-access), or both.

## Why this needs more than a config change

Pa11y has bundled an axe runner since v5, so `pa11y(url, {runners: ['axe']})`
already works. But the dashboard never calls Pa11y. It calls **Pa11y Webservice**,
which builds its own `pa11yOptions` in `model/task.js` with no `runners` key — so
every scheduled test silently fell back to the HTML CodeSniffer default. Exposing
runner selection there has been an open request since 2019
([pa11y-webservice#88](https://github.com/pa11y/pa11y-webservice/issues/88)).

IBM Equal Access needs more still: Pa11y has no runner for it at all, so one is
written here.

## What's in this repo

| Path | What it is |
| --- | --- |
| `vendor/pa11y-runner-ibm/` | A new Pa11y runner for the IBM engine, with its own README and test harness |
| `webservice-axe-ibm.patch` | The companion change to Pa11y Webservice, which is a separate repo |
| Dashboard changes | Committed directly on this branch |

### Dashboard changes

- Runner checkboxes (axe-core / IBM Equal Access) and an IBM ruleset dropdown on
  the Add URL and Edit URL forms, axe pre-ticked on new tasks.
- Checkbox groups normalised to arrays — a single ticked box posts a bare string —
  and an empty selection falls back to axe rather than saving a task no runner
  will test.
- `view/presenter/result.js` branches on the issue's runner and pulls the right
  metadata out of `runnerExtras` for each engine, including per-engine help links.
- Runner, impact and "needs review" badges on every issue.
- The "Ignore these rules" checklist is **removed**. It was generated from
  `data/standards.js`, a hardcoded list of HTML CodeSniffer rule names, and matches
  nothing either remaining engine emits. Ignoring still works from the results page,
  which posts whatever code it is given.
- Integration tests and footer credits updated to match.

### Webservice changes (`webservice-axe-ibm.patch`)

- `runners` accepted on task create and edit, validated against `axe` and `ibm`.
- A new `ibmPolicy` task field, translated into the runner's `policy:` convention
  when Pa11y is invoked, so that convention stays an implementation detail.
- A `defaultRunners` config, from `RUNNERS` or a JSON config file, for tasks
  created before runner selection existed. Defaults to `["axe"]`.

## Customising guidance links

Results pages link to the W3C's **Understanding WCAG 2.2** document for each success
criterion a rule maps to, and nothing else. 230 of the 266 rules map to a criterion.
Each criterion contributes two links: its Understanding document and that document's
Techniques section, which lists the sufficient techniques, advisory techniques and
failures for the criterion.

The remaining 36 — axe's best-practice rules, and IBM rules whose requirement is
recorded as 'ARIA' or 'HTML' rather than a criterion — link to the WCAG 2.2 Techniques
index. Techniques are defined per success criterion, so a rule that maps to no
criterion has no specific technique to point at. No vendor documentation is linked
anywhere; use the Guidance links page to give these rules a better destination.

The mapping is derived, not hardcoded. axe encodes criteria in its rule tags
(`wcag111` is 1.1.1, `wcag1410` is 1.4.10) and the IBM engine lists them in a WCAG
Requirements column. Criterion numbers are resolved to document slugs through
`data/wcag-sc.json`, generated from the guidelines source in `w3c/wcag`, so the URLs
match the published documents. Note that Understanding URLs carry no file extension.

Technique-level links (`https://www.w3.org/WAI/WCAG22/Techniques/`) are not assigned
automatically, because neither engine reports which technique applies. Each
Understanding page links its own techniques, and you can point a rule straight at a
technique using the override form. The **Guidance links** page, at `/rule-links` and linked from
the header, lists every rule both engines can report (104 axe, 162 IBM at the versions
pinned here) with its default link and a field to replace it. Leave a field blank to
keep the default. Changes take effect immediately on results pages, including for
results already stored.

The rule lists are generated from the engines themselves — `axe.getRules()` and the
IBM engine's shipped `help/rules.csv` — so they track whatever versions are installed
rather than a hardcoded list that would drift.

Overrides are stored as JSON, by default at `data/rule-links.json`, with the path
settable via the `RULE_LINKS_PATH` environment variable. **In Docker this must point at
a mounted volume**, or customisations vanish when the container is replaced.

Only `http:` and `https:` URLs are accepted. Anything else is rejected on save rather
than stored, so a `javascript:` link cannot be injected into a results page.

The page is hidden and its routes are not registered when `readonly` is true. Note that
this is the same protection the rest of the dashboard has, which is to say none against
anyone who can reach the URL — see the security note below.

CSV and JSON exports carry the same guidance links as the interface, with the engine's
own URLs removed. Pa11y's axe runner builds its message as "<help> (<helpUrl>)", so the
vendor URL sits inside the message text and is stripped there too. The CSV gained
runner, impact and guidance columns.

## Marking issues as not applicable

Each affected element has a **Not applicable** button with an optional reason field
beside it. A reason is worth writing — it shows in the suppressions list later, where
"brand colour, signed off by design" reads far better than a bare selector. It records a
suppression on the task — rule code, selector and runner — and the webservice drops
matching issues from the next run before the result is stored, so counts and trend
graphs reflect it going forward. Existing results are left untouched.

This is deliberately narrower than the existing "Ignore rule" button, which silences a
rule across the whole URL. A suppression applies to one element, so a genuine false
positive on one component does not hide a real failure elsewhere on the page.

Suppressions for a URL are listed on its task page under "Issues marked not
applicable", each with a Remove button that brings the issue back on the next run.

The tradeoff: a suppression stops applying if the page changes enough that the selector
moves. That is the intended behaviour — the issue reappears for review rather than
staying hidden — but it does mean heavily dynamic pages may need re-suppressing.

## Sending issues to a bug tracker

Every issue on a result page offers **Copy for tracker**, which puts a Markdown report
on the clipboard: page URL, rule, impact, message, affected selectors with their HTML
context, and the guidance links.

Set a **Repository URL** on the task (GitHub or GitLab) and an **Open issue** button
appears alongside, linking to that repository's new-issue form with the title and body
prefilled. Other trackers show only the copy button. Bodies are capped at 6000
characters, since an over-long prefilled URL is rejected.

## Setup

Both repos are needed, cloned as siblings — the webservice's dependency on the
vendored runner is a relative path:

```bash
git clone https://github.com/stevefaulkner/pa11y-dashboard.git
git clone https://github.com/pa11y/pa11y-webservice.git
```

Apply the webservice patch and push it somewhere you can install from:

```bash
cd pa11y-webservice
git checkout -b axe-ibm-runners
git apply ../pa11y-dashboard/webservice-axe-ibm.patch
npm install ../pa11y-dashboard/vendor/pa11y-runner-ibm
git commit -am "Add axe and IBM Equal Access runner selection"
# push to your own remote
```

The dashboard installs the webservice from npm, so point it at your fork:

```jsonc
// package.json
"pa11y-webservice": "github:YOUR-ORG/pa11y-webservice#axe-ibm-runners",
```

Then:

```bash
cd pa11y-dashboard
npm install
RUNNERS=axe node index.js
```

MongoDB is still required, unchanged.

## Configuring the default

Per-task selection always wins. `defaultRunners` only covers tasks with nothing
saved:

```bash
RUNNERS=axe          # axe only (the default)
RUNNERS=axe,ibm      # both, results interleaved and badged by engine
```

Or under `webservice` in a config file:

```json
{ "webservice": { "defaultRunners": ["axe", "ibm"] } }
```

## Known rough edges

**The Standard dropdown is now axe-only.** `WCAG2A`/`AA`/`AAA` still drives axe's
tag selection, so the field is kept and relabelled "axe standard". The IBM runner
ignores it and uses its own ruleset dropdown. The webservice schema still marks
`standard` required, so it is left in place rather than removed.

**Running both engines double-reports.** axe and IBM overlap heavily — image alt
text, contrast, labels — under different rule ids. Badges tell you which engine
found what, but error counts are not deduplicated, so a task with both runners will
roughly double its numbers.

**Switching runners breaks trend continuity.** Flipping a task from axe to IBM puts
a step change in its graph that reflects the rule set, not the site. Create a
parallel task instead of editing in place.

**Old results still say `htmlcs`.** `view/presenter/result.js` defaults a missing
runner to `htmlcs`, which is accurate for anything already in your database, but the
results sidebar no longer explains that engine.

**IBM rule ids cannot be pre-ignored at task creation**, since the ignore checklist
is gone. Ignore them from the results page after a first run. Generating that list
from each engine's own rule catalogue at boot would be the clean fix.

## What was verified, and what wasn't

Verified:

- The webservice patch applies cleanly to a fresh clone of upstream `main`; every
  modified JS file passes `node --check`.
- `config.js` yields `["axe"]` by default, `["ibm","axe"]` under
  `RUNNERS=ibm,axe,htmlcs` (dropping the invalid name), and falls back to `["axe"]`
  when every name is invalid.
- Both forms compile and render under Handlebars, with axe pre-ticked on a blank
  form, saved runners and policy restored on edit, and no HTML CodeSniffer remnants.
- The rewritten integration assertions were checked against real rendered output
  with cheerio: two `runners[]` inputs valued `axe` and `ibm`, five `ibmPolicy`
  options, no `ignore[]` inputs.
- The presenters were executed against realistic axe, IBM and legacy issue objects,
  and against a task with no runners saved.
- The IBM runner was run through a harness that reproduces Pa11y's injection path
  under **both Pa11y 9.1.1 and 10.0.0**: 13 issues, all with resolved selectors,
  correctly tagged, no `PASS` leakage, with policy override, unknown-policy
  fallback and rule-id ignores all behaving.
- The engine's report shape, policy ids and help-URL format were read from the
  installed package and IBM's issue tracker, not from memory. Two assumptions were
  wrong and would have been bugs: the raw engine emits no `level` field, and it
  returns live DOM nodes that should be used in preference to xpath.

Not verified:

- **No run against a real browser.** No Chromium was available and its download host
  was blocked, so the harness uses jsdom with `ace-node.js`. Layout-dependent rules,
  contrast above all, will behave differently in Chromium. Do a real run before
  trusting any numbers.
- **The full stack was never started**, since that needs MongoDB and a browser. The
  webservice patch is verified by inspection and unit-level execution only.
- No test of the two engines running together on a real page, so the overlap
  estimate above is reasoning, not measurement.
