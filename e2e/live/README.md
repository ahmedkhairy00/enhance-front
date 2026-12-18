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

---

# The live workspace-admin run

The second of the repo's two browser configurations. `playwright.config.ts` drives a local build against a local
API, so nothing it does reaches a real workspace. This one measures the **deployed pair**, because the defects it
exists to catch - a screen that arrives late, a screen wider than the phone it is on, a screen whose data quietly
failed to load - only show up where the real session, the real data and the real network are.

It covers the screens a **workspace admin** uses. The platform operator console is out until a platform owner
account exists.

## Files

    playwright.live.config.ts        two projects: desk-1440 and phone-390, against the deployed front
    e2e/live/lib/routes.ts           the admin screens, with the API route each guarded screen asks about
    e2e/live/lib/probe.ts            what is measured, in the page: paint, content, overflow, invisible text
    e2e/live/lib/session.ts          the session: token from the environment, permissions, live record ids
    e2e/live/sign-in.mjs             signs in with E2E_EMAIL / E2E_PASSWORD and leaves the token for the run
    e2e/live/admin-workspace.spec.ts every screen x 2 widths x 2 languages, with assertions and numbers
    e2e/live/admin-access.spec.ts    signed out, role boundaries, disabled account, sidebar vs API
    e2e/live/measurements.md         the run this slice was last verified against, with every number

`playwright.config.ts` ignores this directory (`testIgnore: ['live/**']`), so the local run is unaffected.

## Running it

    npm run test:e2e:live

That signs in first and then runs the suite. The two values it needs are the demo workspace's admin, kept in the
vault entry **"Enhance demo tenant (Palm Court Realty)"** (workspace `palm-court-realty`). They are read at run
time and never stored in the repository:

- **A person**: read them from the vault and export them for this run only.

      E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e:live

- **An agent** that can sign in with the vault in a browser: sign in once, then leave the token where the suite
  looks for it (`artifacts/e2e-token.txt`, ignored by git, mode 600) and run the suite with `E2E_TOKEN_FILE`
  pointing at it, or set `E2E_TOKEN`. `tools vault fill` types the credentials into the login form without ever
  revealing them; the token is then read from `localStorage['enhance.token']`.

A token is a live sign-in, not a password: it expires (the workspace's is four hours), and a re-run after that
needs a fresh one. Nothing about the account goes into the repository.

Long matrices can be run in slices with `E2E_SLICE_FROM` / `E2E_SLICE_TO` over the route list, and the budgets
with `E2E_PAINT_BUDGET_MS` (default 3000) and `E2E_CONTENT_BUDGET_MS` (default 4000).

Every measured row is appended to `artifacts/rows.jsonl` **before** the assertions run, so a red test arrives
with its numbers attached.

## What each screen is held to

| assertion | how it is measured |
| --- | --- |
| the screen paints text | first frame where `body.innerText` has 20+ chars (paint) and 600+ chars (content), from the document's own time origin |
| it paints quickly | paint < 3000ms, content < 4000ms (budgets above) |
| no horizontal overflow | `documentElement.scrollWidth - clientWidth <= 1` |
| no element outside the page | every element's bounding box, excluding SVG/map surfaces and anything clipped or scrolled by an ancestor: a table that scrolls inside its own box is a design, not an overflow |
| nothing laid out but invisible | text-bearing leaves with computed `opacity: 0` or `visibility: hidden`, after settling |
| the language is the language | `html lang` and `dir` follow the stored language (ar => rtl) |
| the screen's data loaded | no 401/403/5xx on any `/api/` request the screen makes |
| the session stays valid | the final URL is not the login page |

Access, separately: a visitor with no session is refused every admin route; a workspace admin is refused the
three operator-console routes; the sidebar offers exactly the entries whose API routes the role is allowed;
a disabled account gets 403 `auth.account_disabled` while an unknown email gets 401.

## Deliberately out of scope in this slice

- Manager / Sales / Editor / owner roles: no working account exists on this workspace, so "every role sees
  exactly its screens" is proven for Admin, plus the refusal cases above.
- The platform operator console: no platform owner account yet.
- Writes: no form is submitted, no record created, no email or campaign sent. Read-only by design.
- Interaction depth: this slice proves a screen arrives, paints, fits and loads its data. It does not click
  through each control; the create/edit/delete flows are the existing `check-*` scripts' ground.
- Backoffice hash sections other than #people and #privileges are one page with anchors; the page is covered.
- Throttled profiles are measured separately, not part of the pass/fail matrix.
