# Enhance web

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

```bash
# terminal 1 - the API (see the enhance-api README for the first run)
cd enhance-api
dotnet run --urls http://localhost:5080

# terminal 2 - this app
cd enhance-web
npm install --legacy-peer-deps
npm start
```

Open http://localhost:4200. The admin back office is at http://localhost:4200/admin, seeded sign in:

| account | password | role |
| --- | --- | --- |
| admin@enhance.local | Enhance2026! | Admin |
| omar@enhance.local | Enhance2026! | Manager |
| sara@enhance.local | Enhance2026! | Sales |
| mona@enhance.local | Enhance2026! | Editor |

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
src/app/pages               home, properties, property detail, projects, project detail, offering, contact, admin
src/assets/i18n             en, ar, es, de, fr string files
```

Adding a language: add a row in the admin, drop `<code>.json` in `src/assets/i18n`. Missing keys fall back to
English, so a half translated file never breaks a page. Content itself is translated in the database, not here.

## Admin back office

- Overview counters, plan and its limits, reports (best and worst selling, sales leaderboard, most active people).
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

The browser checks drive Chrome or Chromium. The script looks for it in the usual places on Linux, macOS
and Windows; if yours is somewhere else, set `CHROME_PATH` to the binary. `check:contracts` and `check:design`
also run before every build.

## Build

```bash
npm run build          # production bundle in dist/enhance-web/browser
npx ng serve --port 4200
```

## Deploy on Vercel

Framework preset: Angular. Build command `npm run build`, output directory
`dist/enhance-web/browser`. Point `apiBaseUrl` in `src/index.html` at the API domain and add that domain to the
API's `Cors:AllowedOrigins`.
