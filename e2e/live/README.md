# The live screen harness

```
npm ci
npx playwright install chromium
node e2e/live/run.mjs --screens admin --widths both --langs en,ar
```

`@playwright/test` is a devDependency (it was imported by `playwright.config.ts` without being declared, so a clean
checkout could not run the existing e2e either); the browser binary is installed once by the command above.

Five click-throughs live beside it: `node e2e/live/click-lead-status.mjs` creates an enquiry and moves it to
Contacted on the board, reading the status back from the API, and `node e2e/live/click-invite-person.mjs` invites a person from the back office and
finds them in the API by address, and `node e2e/live/click-create-unit.mjs` creates a unit through the real form and
finds it in the API by title, and `node e2e/live/click-delete-unit.mjs` and `node e2e/live/click-restore-unit.mjs`.
`node e2e/live/click-step16-rest.mjs` runs the last of step 16 in one session: a privilege switch turned off and back on for a
role and read back from `/api/admin/permissions/role/...`, the same switch refused for the workspace owner (400, nothing
moved, the switch stays on), a required field emptied so the save is refused in the form, and the two screens that only
exist for one row - a unit by id and a contract by id, the contract created through its own form first so the by-id screen
has something to open.
Each does its setup through the API, clicks the real control, and confirms the effect by reading the API afterwards -
never by the screen. The delete flow showed why that matters: the first click opens a confirmation and writes nothing,
so a harness that stopped after one click would report a pass on a screen where nothing happened.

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
