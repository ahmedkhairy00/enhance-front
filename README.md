# Enhance front

Angular 21 frontend for the Enhance property platform. Every colour, size and space on the page comes from
`design-tokens.json`, compiled to CSS variables by `scripts/build-tokens.mjs`. No component writes a raw colour or
a raw pixel value.

## Design

The visual reference is the Figma Make prototype "Enhance Real Estate Website":
<https://www.figma.com/make/xQxoVR9VpkbVqv3G9sUBqu/Enhance-Real-Estate-Website?t=mOPAoPcsACeI7WvJ-1>.
It covers the public site in both themes with an EN switch: home, properties, property detail, projects, about and
contact. The admin back office, the assistant and the other four languages exist only in this repo.

Screen by screen mapping, what the prototype covers and how to change a design value: [docs/design.md](docs/design.md).

## Run it locally

Two terminals, backend first.

The two repositories sit side by side: `enhance-backend` (the API) and `enhance-front` (this app).

```bash
# terminal 1 - the API (see the enhance-backend README for the first run)
cd enhance-backend
dotnet run --urls http://localhost:5080

# terminal 2 - this app
cd enhance-front
npm install --legacy-peer-deps
npm start
```

Open http://localhost:4200. The admin console is at http://localhost:4200/admin.

Sign in with the account that matches what you need to see. Each seeded account opens a different surface, and
that is the part worth knowing:

| account | role |
| --- | --- |
| admin@enhance.local | Platform owner |
| omar@enhance.local | Manager |
| sara@enhance.local | Sales |
| mona@enhance.local | Editor |

The platform owner signs in to the platform console; the other three are staff at the seeded demo workspace, where
the role is what decides which screens they see.

No password is written here, and none should be. The platform owner's password is the API's `Seed:AdminPassword`
(user-secrets, or `appsettings.Development.json` in a local run); the seeded workspace accounts take theirs from
the API's demo seed. Ask the API owner for the credential, or set it yourself before the first run.

`npm install --legacy-peer-deps` is needed because npm 10 resolves the vitest peer range in Angular 21 wrongly.

The API address comes from `src/index.html`:

```html
<script>window.__ENHANCE_CONFIG__ = { apiBaseUrl: 'http://localhost:5080' };</script>
```

Change it there for QA or production, no rebuild of the code needed.

## What is where

```
design-tokens.json          the only source of design values
scripts/build-tokens.mjs    tokens -> src/styles/_tokens.css and src/app/core/tokens.ts
src/app/core                api client, auth, language, content, permissions, chunked upload
src/app/shared              standalone components, each with its own SCSS
src/app/pages               the platform's own front page, the workspace site, properties, projects, admin
scripts/probes              one-off browser probes and screenshots, kept for reference, not part of any check
src/assets/i18n             en, ar, es, de, fr string files
```

Adding a language: add a row in the admin, drop `<code>.json` in `src/assets/i18n`. Missing keys fall back to
English, so a half translated file never breaks a page. Content itself is translated in the database, not here.

## Two sites, one app

The app serves two different things, and which one answers depends on the address:

- `/` is the platform's own page: the product page a brokerage lands on, with the hero slider the operator edits
  at `/admin/platform/page`, one block at a time.
- `/s/<slug>` is one workspace's site: its own content, catalogue, advisors and languages, under its own address.
  A workspace with no content of its own gets a composed page rather than an empty one, and its first hero save
  keeps that page (see [docs/design.md](docs/design.md)).

## Admin back office

- Workspaces: the list of tenants, each with its own site at `/s/<slug>`, its own people and its own content.
- Overview counters, the workspace's plan and the limits the API reports for it, reports (best and worst selling,
  sales leaderboard, most active people).
- Campaign composer with an unsubscribe link on every message.
- Media upload: the browser re-encodes an image to WebP and caps it at 2400 px, then sends it in 10 MB parts.
  A dropped connection resumes from the parts the server already holds.
- Component permissions: pick a role or a person, toggle each component. A person's switch beats their role's.

## Checks

Every one of these runs against a local API and app, and each exits non-zero on failure:

| Command | What it proves |
| --- | --- |
| `npm run check:contracts` | every route the frontend calls exists on the server, and the models match the payloads |
| `npm run check:design` | no component writes a raw colour or a raw pixel; everything comes from a token |
| `npm run check:keyboard` | the page can be driven with the keyboard alone, focus stays visible |
| `npm run check:errors` | invalid input shows a per-field message and the submit button stays enabled |
| `npm run check:e2e-forms` | the enquiry form sends a real request and the payload carries what was typed |
| `npm run check:assistant` | the whole assistant path, four questions to a stored lead |
| `npm run check:media` | upload, cover and the two-click delete on the media screen |
| `npm run check:content` | editing a section, its image address and its rows, read back from the API |
| `npm run check:a11y` | axe over every screen in both themes, zero violations |
| `npm run check:viewing` | a visitor books a real viewing in the browser, the request carries what was typed, and the appointment shows up on the advisor's desk |

The checks sign in to a real workspace, so they need the password of the seeded account they use. Copy
`.env.example` to `.env.local` at the repo root and fill it in: the file is ignored by git, every check reads it,
and no password is written into the repository. With no `.env.local`, a check stops with one line naming the
variable it wanted rather than failing somewhere further in.

The browser checks drive Chrome or Chromium. The script looks for it in the usual places on Linux, macOS
and Windows; if yours is somewhere else, set `CHROME_PATH` to the binary. `check:contracts` and `check:design`
also run before every build.

## Build

```bash
npm run build          # production bundle in dist/web/browser
npx ng serve --port 4200
```

### The platform page is prerendered from a committed snapshot

The root page is prerendered at build time, and what the build writes is what a crawler indexes and what the first
paint shows. The page itself lives in the API, so the build used to read it from there. On 17 December it could not:
`/prerender-status.json` on the deployed site read `status: degraded`, `attempts: 3`, `attemptMs: 30000`,
`kind: transport-failure`, while the same API answered 200 from every other network. The build host's egress is not
ours to fix, so the build no longer depends on it.

```bash
npm run snapshot:page                 # fetch the page for every language the site ships
npm run snapshot:page -- ar en        # named languages only
API_BASE_URL=http://localhost:5080 npm run snapshot:page   # against a local API
```

That writes one file per language to `src/app/core/prerender-snapshot/platform-page.<lang>.json`. Each file carries
the page exactly as the API served it, the address it came from, and the time it was fetched. The prerender reads
that file first; the API is asked only for a language with no snapshot, and the designed page is written only when
neither is available. Commit the files.

**When to run it:** after anything that changes what the platform page says - a merge that changes its content, an
operator saving the page in the console, or an API deploy that changes its shape. The next build carries whatever
the last snapshot held, so a release that should publish new words needs a fresh snapshot before it.

**If it is never run:** the site keeps serving the last snapshot. That is the operator's page, not the designed one,
so it is right - and it is old. `/prerender-status.json` (also in the page as a `prerender-status` meta tag) says
where the page came from, when the snapshot was fetched, how old it was at build time, and marks it stale past a
week. The build prints the same thing and warns when the snapshot is stale.

A snapshot is refused if the API answers with no sections, because an empty page pinned into a build would look as
fresh as a real one and say nothing. The files are written only after every requested language has been fetched, so
a failed refresh leaves the previous set whole.

## Deploy on Vercel

Framework preset: Angular. Build command `npm run build`, output directory
`dist/web/browser`. Point `apiBaseUrl` in `src/index.html` at the API domain and add that domain to the
API's `Cors:AllowedOrigins`.
