# Measurements - the workspace admin slice against the deployed pair

Run: Friday 18 December 2026, 10:59-11:10 EET, against https://enhance-front.vercel.app (front main 1186110)
and https://enahnce.runasp.net, signed in as the Palm Court Realty workspace admin. Read-only: no form
submitted, no record created. Every row below is also in artifacts/rows.jsonl, written before the assertions.

88 screen loads: 22 screens x 2 widths (1440, 390) x 2 interface languages (en, ar), plus 16 access checks.

| width | lang | loads | paint min / median / max | content median / max | page wider than the viewport |
| --- | --- | --- | --- | --- | --- |
| desk-1440 | ar | 22 | 634 / 1908 / 3229 ms | 1953 / 4243 ms | 0 |
| desk-1440 | en | 22 | 630 / 1726 / 2803 ms | 1736 / 3461 ms | 0 |
| phone-390 | ar | 22 | 1009 / 2160 / 3129 ms | 2163 / 4237 ms | 4 |
| phone-390 | en | 22 | 996 / 1904 / 2671 ms | 1913 / 3922 ms | 4 |

## What fails, with its number

| width | lang | screen | measurement |
| --- | --- | --- | --- |
| desk-1440 | ar | Dashboard | paint 3229ms |
| desk-1440 | ar | Edit unit | paint 3094ms; content 4243ms |
| phone-390 | ar | Back office | page 645px wide in a 390px viewport; 226 elements outside the page |
| phone-390 | ar | Back office / People | page 645px wide in a 390px viewport; 226 elements outside the page |
| phone-390 | ar | Back office / Privileges | page 645px wide in a 390px viewport; 226 elements outside the page |
| phone-390 | ar | Calendar | paint 3129ms |
| phone-390 | ar | Campaigns | paint 3052ms; content 4237ms |
| phone-390 | ar | Contract print view | page 794px wide in a 390px viewport; 152 elements outside the page |
| phone-390 | en | Back office | page 481px wide in a 390px viewport |
| phone-390 | en | Back office / People | page 481px wide in a 390px viewport |
| phone-390 | en | Back office / Privileges | page 481px wide in a 390px viewport |
| phone-390 | en | Contract print view | page 794px wide in a 390px viewport; 108 elements outside the page |

**12 of 88 screen loads fail.** Everything else passes: Arabic is RTL on all 22 screens at both widths, no
signed-in screen gets a 401, 403 or 5xx, nothing is laid out but invisible, and no screen loses its session.

## The four findings this slice was built on, and where they stand

| finding (17 Dec) | 18 Dec | evidence |
| --- | --- | --- |
| A signed-out visitor got the back office shell with a 401 and no redirect on /admin/dashboard and /admin/contracts | **fixed by #165** | all four probes (/admin/dashboard, /admin/properties, /admin/teams, /admin/contracts) now land on /admin/login, mint no token, and draw no shell: nav links 0, main 2878 bytes of sign-in form |
| Every admin screen overflowed at 390 (420 against 390; backoffice 481; 645 in Arabic) | **fixed for the shell, still there on the back office and the contract sheet** | 18 of 22 screens now sit exactly in a 390 viewport; /admin/backoffice is still 481 in English and 645 in Arabic (226 elements outside the page), and the contract print view is a 794px sheet in a 390px viewport with nothing offering the right of it |
| The admin routes ship no HTML, so nothing paints until the bundle runs (1.2-2.7s at 1440, up to 11.9s on slow 3G) | **still there** | unthrottled paint median 1.7-2.2s across the four matrices, max 3229ms; two screens now breach the 3000ms budget: Dashboard in Arabic at 1440 (3229ms) and Edit unit in Arabic at 1440 (3094ms, content 4243ms) |
| The unit editor took 7011ms cold against 1.3-2.6s for every other screen | **not reproduced** | Edit unit content: 2354ms (en 1440), 4243ms (ar 1440), 3922ms (en 390), 3963ms (ar 390). Still the slowest screen relative to its form (the form is in the DOM 1113-1295ms before its content lands, against ~550ms for New unit), but the 7s cold load is gone |

## Access checks (16, all pass)

- signed out: all four admin addresses redirect to /admin/login, no token minted, no /api call refused (the guard runs first)
- a workspace admin is refused the operator console on all three routes, landing on /
- the sidebar offers 21 entries, every one of them allowed by /api/permissions/me, and no expected entry is missing
- a disabled account gets 403 auth.account_disabled; an unknown email gets 401

## Not covered

Manager, Sales, Editor and owner roles have no working account on this workspace, so "every role sees exactly
its screens" is proven for Admin plus the refusal cases only. The platform operator console needs a platform
owner account. No write, submit or delete is performed anywhere in this slice.
