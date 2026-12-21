# The live screen harness

```
npm ci
npx playwright install chromium
node e2e/live/run.mjs --screens admin --widths both --langs en,ar
```

`@playwright/test` is a devDependency (it was imported by `playwright.config.ts` without being declared, so a clean
checkout could not run the existing e2e either); the browser binary is installed once by the command above.

The runner checks the API, the front and the browser before it creates anything, and writes `CLEANUP-NEEDED.txt` in
the run folder if it dies after a workspace exists.

It drives the DEPLOYED pair (Vercel front, enahnce.runasp.net API) with Playwright, creating one disposable workspace
through the public signup door and inventorying it in `runs/<stamp>/inventory.json` before it measures a single screen.

What it records per screen: the document's status, every failed request, every console error, horizontal overflow at
the viewport, first contentful paint, and a screenshot. A screen passes only when the document loaded, nothing failed,
nothing overflowed and the page has content.

Every run's `measurements.md` names the build it measured. That matters more than the greens: the published API is a
build that predates most of what has merged since, so a pass here is a pass about the published build and not about
main. A finding that is already fixed on main is recorded as "fixed on main, not published", never as a live defect.
