# Deploying the web app to Vercel

Verified locally on 8 Dec 2026 by building the production bundle and serving it behind the same rewrite Vercel will
apply. Nothing has been deployed.

## Project settings

| Setting | Value |
| --- | --- |
| Framework preset | Other (no framework auto-detection; the config lives in `vercel.json`) |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist/web/browser` |
| Node version | 20 or newer (Angular 19 requires it) |

`npm run build` runs the project's own gates first: design tokens, the API contract check and the design-system check.
The contract check skips itself when the API repository is not next to this one, which is the case on Vercel, so the
build does not fail for a missing sibling folder.

## The API address is configuration, not code

`index.html` no longer hardcodes the API. It loads `runtime-config.js`, which is written at build time by
`scripts/write-runtime-config.mjs` from the `API_BASE_URL` environment variable:

```js
window.__ENHANCE_CONFIG__ = { apiBaseUrl: "https://api.example.com" };
```

So the same commit can point at a local API, a staging API or production without touching code:

- Local: no variable, the script defaults to `http://localhost:5080`.
- Vercel Production and Preview: set `API_BASE_URL` per environment in the project settings. A Preview deployment can
  point at a staging API while Production points at the live one.

The file is served with `Cache-Control: no-store` (in `vercel.json`), so changing the variable and redeploying cannot
leave a browser holding an old API address. Asset requests keep the long immutable cache.

## Deep links

`vercel.json` rewrites extension-less paths to `/index.html`, so refreshing `/admin/deleted` or opening
`/properties/some-slug` directly serves the app instead of a 404. Real files are served as files, and a missing asset
still returns 404 rather than quietly returning the app shell.

## Verified locally

Production build with `API_BASE_URL=http://127.0.0.1:5080`, served through a stand-in that applies the same rewrite:

- `/`, `/admin/deleted` and `/properties/zayed-regency-villa` all return the app shell (`200 text/html`).
- `runtime-config.js` returns `200 text/javascript` with the injected address, and the app made its API calls to that
  address, not to a hardcoded one.
- The properties page rendered 8 real cards from the API, so the bundle, the config and the API agree.
- A missing `.js` file returns 404.

## The one thing that will bite on the first deploy

The API's CORS list must contain the exact Vercel origin. Today `appsettings.Production.json` lists
`https://enhance.example`, which is not a real site. The browser will show an empty page with console errors and
nothing else useful, because the API answers but the browser refuses to hand the response to the app.

Set `Cors__AllowedOrigins__0` to the deployed origin (for example `https://enhance-front.vercel.app`), and add the custom
domain as `Cors__AllowedOrigins__1` if one is used. Preview deployments have their own per-commit hostnames; either add
the one being tested or keep previews pointed at a staging API that allows them.

## Content Security Policy

`vercel.json` sets one `Content-Security-Policy` header on `/(.*)`, so it covers the prerendered pages, the neutral
shell every other route is rewritten to, and `runtime-config.js`. The policy in `Program.cs` on the API is a different
header for a different thing: it applies to `/api` responses, which no browser renders as a page. This one is the page.

```
default-src 'self';
script-src 'self' 'sha256-vyywhNAwVBw1kqgC2ybxldvl8s5Uc1sHpaB6JjsaHSc=';
script-src-attr 'unsafe-hashes' 'sha256-MhtPZXr7+LpJUY5qtMutB+qWfQtMaPccfe7QXtCcEYc=';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://enahnce.runasp.net https://ik.imagekit.io https://tile.openstreetmap.org;
font-src 'self';
connect-src 'self' https://enahnce.runasp.net;
media-src 'self' https://enahnce.runasp.net https://ik.imagekit.io;
frame-src 'self';
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

Each allowance, and what needs it. Everything here was read off a browser loading the deployed site, not written from
memory of what an Angular app usually loads:

| Allowed | Why |
| --- | --- |
| `script-src 'self'` | The bundle: `main-*.js` plus its chunks, all served from the same origin. |
| `'sha256-vyywh…'` | The one inline script in `src/index.html`: it reads the reader's stored language and sets `lang`/`dir` before the first paint. A hash, not `'unsafe-inline'`, so any other inline script is refused. |
| `script-src-attr 'unsafe-hashes' 'sha256-MhtP…'` | Angular inlines critical CSS and swaps the stylesheet in with `onload="this.media='all'"`. That is one attribute value, named by hash; `'unsafe-hashes'` is what lets a hash cover an attribute at all. |
| `style-src 'unsafe-inline'` | Two things need it and neither can take a hash: Angular injects a component's styles as a `<style>` element when the component loads, and the report and campaign previews are `srcdoc` documents built from email HTML whose styling is 50-odd `style=""` attributes. |
| `img-src … data: blob:` | `data:` is the LQIP placeholder every media row carries (`lqip` is a base64 WebP); `blob:` is the local preview of a file before it is uploaded. |
| `img-src https://enahnce.runasp.net` | Every media URL today: `…/media/properties/<id>/<id>/original.webp`, avatars, and the images on a tenant's public site. |
| `img-src https://ik.imagekit.io` | Media rows hold absolute URLs, and when `Storage__MediaStore=ImageKit` they are `https://ik.imagekit.io/1hznddsnw/…`. The host is on `Local` today, so nothing loads from ImageKit right now; the allowance is for switching the store back. |
| `img-src https://tile.openstreetmap.org` | The Leaflet map on the dashboard. |
| `connect-src https://enahnce.runasp.net` | Every `HttpClient` call: the page content, the console's lists, the sign-in POST. |
| `media-src …` | `MediaKind` has a video member and a page block can carry one, served from the same places as images. No page renders one today. |
| `frame-src 'self'` | The two previews are `about:srcdoc` frames inside the page; they inherit this policy and are `sandbox=""`, so nothing in them runs. |
| `font-src 'self'` | Every face is self-hosted under `assets/fonts` (Amiri, Cormorant, DM Mono, DM Sans, Fraunces, IBM Plex Arabic). No Google Fonts. |

Deliberately left alone: `style-src` allows inline style (see above), and `form-action 'self'` is enough because no
form posts natively - every submit goes through `HttpClient`. Nothing was added for the future "just in case"; the
ImageKit and video entries are the two that look like that and are named with the switch that would use them.

### The build checks the hashes

The policy names the inline script and the handler by hash, so a change to `src/index.html`'s boot script, or an
Angular upgrade that changes its critical-CSS link, would ship a page whose script the browser refuses to run. The
site would not crash; it would quietly do less. `scripts/check-csp.mjs` runs inside `npm run build`, reads the built
HTML, and fails the build if any inline script or inline event handler is not named by the policy, or if `script-src`
has been loosened to `'unsafe-inline'`. The error prints the hash to add.

```bash
npm run check:csp                    # against dist/web/browser
node scripts/check-csp.mjs --dir X   # against any directory of built HTML
```

### Checking it on the deployed site

The header is served by Vercel, so confirm it arrived before believing the policy is live:

```bash
curl -sI https://enhance-front.vercel.app/ | grep -i content-security-policy
curl -sI https://enhance-front.vercel.app/admin/reports | grep -i content-security-policy
```

Then load the landing page, the console signed in, the reports page and the campaigns page with the browser console
open. A violation there is the policy's fault, not the page's: fix the policy.
