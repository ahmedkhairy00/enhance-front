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
