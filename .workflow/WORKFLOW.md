# Workflow

How work lands in this repository, and which gates have to pass before it does.

## What a change has to clear

1. `npm run build` - tokens, runtime config, the gates guard, the contracts check and the design-system check.
2. `npm run check:all` against a running stack - the twelve browser checks below, in order, stopping at the first red one.
3. The overflow gate on any block the change touches: 18 combinations, 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 in English and Arabic, measured in the live DOM as `document.documentElement.scrollWidth` against `clientWidth`. No horizontal scroll anywhere.
4. A frame of the result, looked at, before the change is called done. A frame claimed as proof has to differ from the frame before it.

## The gates

`npm run build` runs four checks. They need no server, so they block every build:

| Check | Script | Needs | Proves |
| --- | --- | --- | --- |
| `npm run tokens` | `scripts/build-tokens.mjs` | nothing | the design tokens compile from their source of truth |
| runtime config | `scripts/write-runtime-config.mjs` | nothing | the built app knows which API it talks to |
| `check:gates` | `scripts/check-gates.mjs` | nothing | no check exists that nothing runs and nothing lists |
| `check:contracts` | `scripts/check-contracts.mjs` | a backend checkout, via `API_ROOT` | every route the front calls exists on the server, and every model matches the server's record field for field. Fails loudly when no backend is present; only Vercel, which deploys the front alone, may skip it, and it says so in the log |
| `check:design` | `scripts/check-design-system.mjs` | nothing | no hex or rgb literals, no px spacing, no raw font sizes or families outside the tokens |

The twelve browser checks need a running API and SPA with seeded accounts, so they are not in the build. They run through one entry point:

```
npm run check:all                       # against localhost:4200 and localhost:5080
WEB_URL=... API_URL=... npm run check:all
```

| Check | Script | Needs | Proves |
| --- | --- | --- | --- |
| `check:a11y` | `scripts/audit-a11y.mjs` | web + api | the accessibility audit passes on the screens it walks |
| `check:keyboard` | `scripts/check-keyboard.mjs` | web + api | every interactive control is reachable and operable by keyboard |
| `check:errors` | `scripts/check-errors.mjs` | web + api | a form submitted empty moves focus to the first invalid field, marks it `aria-invalid`, and points `aria-describedby` at text with `role="alert"` |
| `check:console` | `scripts/check-console.mjs` | web + api | `/admin` and `/admin/campaigns` load with no console error and no failed API request |
| `check:e2e-forms` | `scripts/e2e-forms.mjs` | web + api | the real forms submit and do what they say |
| `check:content` | `scripts/check-content.mjs` | web + api | the content screens read and write through the API |
| `check:media` | `scripts/check-media.mjs` | web + api | media uploads land and render |
| `check:viewing` | `scripts/check-viewing.mjs` | web + api | the viewing flow works end to end |
| `check:deleted` | `scripts/check-deleted-records.mjs` | web + api | a deleted record is restorable, not gone |
| `check:assistant` | `scripts/check-assistant.mjs` | web + api | the assistant answers through the API |
| `check:properties-admin` | `scripts/check-properties-admin.mjs` | web + api | the properties back office creates, edits and publishes |
| `check:role-screens` | `scripts/check-role-screens.mjs` | web + api | each role sees exactly what the API allows, with no 403 behind a screen, at 1440 and 390 |
| `check:privileges-redesign` | `scripts/check-privileges-redesign.mjs` | web + api | the privileges screen renders and saves |
| `check:privileges-switch` | `scripts/check-privileges-switch.mjs` | web + api | a switch on the privileges screen changes what the API returns |

A check that cannot run is reported as not run. It is never counted as passed.

The browser checks assume a local stack seeded the usual way, with `admin@enhance.local` and the password `Enhance2026!`; several of them sign in through the API with those credentials. A stack seeded with a different password fails them for the wrong reason, so seed it as the repository does.

A check that asserts something the product stopped doing is retargeted with the reason written down here, never quietly dropped. One case has been through that: `check:errors` used to submit `form.composer` on `/admin` and expect field errors. The dashboard has had no form since it was rebuilt, so the case was asserting nothing that existed. It was removed, and `check:console` now asserts what is worth asserting about those two screens instead - that they load with a quiet console and no failed request.

## Language

Arabic is Modern Standard Arabic only, never Egyptian colloquial. A new key goes into all five dictionaries - `ar`, `de`, `en`, `es`, `fr` - with identical key sets, and the Arabic written in MSA.

## Landing a change

- Merge only after the deployed result has been verified in the live DOM or a browser. A repository diff proves nothing.
- Report what was measured, where, and what remains unasserted. A control whose only effect is a class, colour or focus state is reported as not asserted rather than counted as passed.
