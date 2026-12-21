// The screen harness: one runner, used by every step that needs a browser.
//
// It measures the product as it is DEPLOYED, not as it is on main. Every run writes the build it measured into its own
// report, because the host's published API predates most of what has merged since: a green here is a green about the
// published build, and saying otherwise would be the most expensive kind of wrong.
//
//   node run.mjs --screens admin --widths both --langs en
//   node run.mjs --screens all
//
// What it records per screen: the response status of the document, every failed request the page made, every console
// error, horizontal overflow at the viewport, first contentful paint, and a screenshot. A screen passes only when the
// document loaded, nothing failed, nothing overflowed and the page has content.

import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const API = process.env.API_BASE ?? 'https://enahnce.runasp.net';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const tag = Math.random().toString(36).slice(2, 10);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve('runs', `${stamp}-${tag}`);

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const whichScreens = arg('screens', 'admin');
// One screen by its label, for a smoke run of the runner itself rather than of the product.
const only = arg('only', null);
// Half the derived route list, for a matrix that does not fit in one command: 17 screens x 4 roles x 2 widths x 2
// languages is more browser time than a single run allows, so a combo is measured in two passes. The split is a slice
// of the list the router produced, not a list typed here.
const part = Number(arg('part', '0'));
// Reuse a workspace an earlier run made instead of creating another one. A harness that leaves a workspace behind on
// every invocation turns its own evidence into litter, and the second run of a step needs the same workspace anyway.
const fresh = argv.includes('--fresh');
// The inventory half of step 16: list every control a screen offers, so the number of controls that write is a number
// somebody counted rather than a word in a plan.
const inventoryMode = argv.includes('--inventory');
// Reuse by default: one named workspace, created if absent and used if present. A full run covers every screen,
// width, language and role in one pass, so a workspace per invocation is how a dozen of them end up on the live site
// by Friday. --fresh creates a tagged one for the runs that need counts nobody else has touched.
const reuse = arg('reuse', process.env.HARNESS_SLUG ?? 'harness-live');
const widths = arg('widths', 'both');
const langs = arg('langs', 'en,ar');

const PASSWORD = 'Harness-Pass1';

// ---------------------------------------------------------------------------------------------------------------
// The screens, read out of the router itself (src/app/app.routes.ts): every admin page it declares, with the API path
// its guard asks about and the title it carries. A list typed by a person drifts from the product the moment a route is
// added, and a URL that is not a route redirects to the public page, which loads happily and would be counted as a pass.
// A route with a parameter in it cannot be loaded without an id, so it is reported as not measured rather than guessed.
const routesFile = [process.env.ROUTES_FILE,
  new URL('../../src/app/app.routes.ts', import.meta.url).pathname,
  new URL('../src/app/app.routes.ts', import.meta.url).pathname].find((candidate) => candidate && existsSync(candidate));
if (!routesFile) throw new Error('app.routes.ts was not found: set ROUTES_FILE to it');
const routesSource = await readFile(routesFile, 'utf8');
const ROUTES = [];
const SKIPPED = [];
const UNCLASSIFIED = [];

// The app's own words for "there is nothing here", read from the dictionary beside the router rather than typed into
// this runner. A hand-typed list of empty-state sentences is the same fault as a hand-typed screen list: it drifts
// from the product, and it is exactly the sentence a screen uses to report a refusal as an absence.
// Every language the app ships, not just English: an Arabic screen's empty state is invisible to a rule that only
// knows the English sentences, which is how the editor's contracts screen read "failed request" in Arabic and
// "refusal shown as empty" in English for the same defect.
const EMPTY_CLAIMS = [];
const CLAIM_LANGUAGES = [];
try {
  for (const language of ['en', 'ar', 'de', 'es', 'fr']) {
    const dictionaryPath = new URL(`../../src/assets/i18n/${language}.json`, import.meta.url).pathname;
    const dictionary = JSON.parse(await readFile(dictionaryPath, 'utf8'));
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value !== 'string' || value.trim().length < 12) continue;
      if (/empty|nothing|noResults|noRows/i.test(key) || /^\s*No\s+[a-z]/i.test(value)) EMPTY_CLAIMS.push(value.trim());
    }
    CLAIM_LANGUAGES.push(language);
  }
} catch { /* a checkout without the dictionaries leaves the rule unarmed, and the report says so */ }
for (const line of routesSource.split('\n')) {
  const path = line.match(/path:\s*'([^']+)'/)?.[1];
  if (!path || !line.includes('loadComponent') || !line.includes('./pages/admin-')) continue;
  // The sign-in page lives under admin- but is not an admin screen: it is the door, and it answers a signed-in person
  // by sending them on to the console, which is not a screen that refused them.
  if (line.includes('./pages/admin-login/')) continue;
  // Which API path this screen's guard actually asks about. routeAccessGuard names one; listingsGuard asks about the
  // catalogue; a page with no guard is open to anybody the admin shell lets in. Any other guard is a declaration this
  // parse does not understand, and it fails loudly rather than treating the screen as unguarded - an unclassified
  // guard is how a screen silently stops being measured.
  let guard = line.match(/routeAccessGuard\('([^']+)'\)/)?.[1] ?? null;
  if (!guard && line.includes('listingsGuard')) guard = '/api/admin/properties';
  if (!guard && /canActivate:\s*\[[^\]]*[A-Za-z]/.test(line) && !line.includes('listingsGuard')) {
    UNCLASSIFIED.push(line.trim().slice(0, 120));
    continue;
  }
  const title = line.match(/title:\s*'([^']+)'/)?.[1] ?? path;
  if (path.includes(':')) { SKIPPED.push(`/admin/${path} (needs an id)`); continue; }
  ROUTES.push([`/admin/${path}`, title.toLowerCase(), guard]);
}
if (UNCLASSIFIED.length) {
  throw new Error(`the route parse could not classify ${UNCLASSIFIED.length} guard declaration(s), so it refuses to `
    + `report a count: ${UNCLASSIFIED.join(' | ')}`);
}
if (!ROUTES.length) throw new Error('no admin routes were found in app.routes.ts: the list is derived from it, so an empty list is a broken parse, not an empty product');

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

// ---------------------------------------------------------------------------------------------------------------
// Setup: one disposable workspace, through the same public door a company uses, then the people the screens need.
// Nothing in an existing workspace is read or written.

async function call(pathname, { method = 'GET', token, slug, body } = {}) {
  const response = await fetch(`${API}${pathname}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      // A signed-in call may name its workspace by host; an anonymous one cannot, because the host in front of the API
      // answers an unknown hostname itself and the app then falls back to the default workspace - somebody else's.
      // X-Tenant is what the app reads for a caller who is not signed in.
      ...(slug ? (token ? { host: `${slug}.runasp.net` } : { 'x-tenant': slug }) : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* a page, not json */ }
  return { status: response.status, json, text };
}

/** Sign in to a workspace an earlier run created, and use it as it stands. Nothing is created. */
async function reuseWorkspace(slug) {
  // The slug a signup derives from "Harness <tag>" is "harness-<tag>", and the accounts are named after the tag.
  const name = slug.startsWith('harness-') ? slug.slice('harness-'.length) : slug;
  const adminEmail = `harness-${name}@example.com`;
  const login = await call('/api/auth/login', { method: 'POST', body: { email: adminEmail, password: PASSWORD } });
  if (login.status >= 300) throw new Error(`reuse: login answered ${login.status}: ${login.text.slice(0, 200)}`);
  const tokens = { admin: login.json.token };
  const people = {};
  for (const role of ['Manager', 'Sales', 'Editor']) {
    const email = `${role.toLowerCase()}-${name}@example.com`;
    const session = await call('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
    if (session.status >= 300) throw new Error(`reuse: ${role} login answered ${session.status}`);
    tokens[role.toLowerCase()] = session.json.token;
    people[role.toLowerCase()] = { email };
  }
  const inventory = { companyName: `Harness ${name}`, adminEmail, slug, unitId: null, people, tokens, reused: true };
  await writeFile(path.join(outDir, 'inventory.json'), JSON.stringify(inventory, null, 2));
  return inventory;
}

async function setup(companyName) {
  const name = companyName.replace(/^Harness /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const adminEmail = `harness-${name}@example.com`;
  const signup = await call('/api/auth/signup', {
    method: 'POST',
    body: { companyName, fullName: 'Harness Admin', email: adminEmail, password: PASSWORD },
  });
  if (signup.status >= 300) throw new Error(`signup answered ${signup.status}: ${signup.text.slice(0, 300)}`);

  // The workspace's address comes from the signup answer: the published API predates the login response carrying a
  // tenant object, and a harness that reads it from there would work on main and fail on the build it is here to
  // measure.
  const slug = signup.json.tenantSlug;
  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: PASSWORD },
  });
  if (login.status >= 300) throw new Error(`login answered ${login.status}: ${login.text.slice(0, 300)}`);
  const adminToken = login.json.token;

  const people = {};
  for (const role of ['Manager', 'Sales', 'Editor']) {
    const email = `${role.toLowerCase()}-${name}@example.com`;
    const created = await call('/api/admin/users', {
      method: 'POST', token: adminToken, slug,
      body: { email, fullName: `${role} Person`, password: PASSWORD, role },
    });
    if (created.status >= 300) throw new Error(`adding ${role} answered ${created.status}: ${created.text.slice(0, 200)}`);
    const session = await call('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
    people[role.toLowerCase()] = { email, token: session.json.token };
  }

  // Something on the screens: one unit, one enquiry, so the lists are not empty and a screen that renders nothing is
  // visible as such rather than looking like a quiet workspace.
  const unit = await call('/api/admin/properties', {
    method: 'POST', token: adminToken, slug,
    body: {
      title: 'Harness Villa', description: 'A unit the harness made', type: 'villa', status: 'available',
      price: 2_000_000, currency: 'EGP', bedrooms: 3, bathrooms: 2, areaSqm: 200, city: 'Cairo',
      district: 'New Cairo', isPublished: true, isFeatured: false, features: ['Garden'],
    },
  });
  await call('/api/leads', {
    method: 'POST', slug,
    body: { name: 'Harness Visitor', email: `visitor-${name}@example.com`, message: 'Is it available?' },
  });

  const inventory = {
    companyName, adminEmail, slug, unitId: unit.json?.id ?? null,
    people: Object.fromEntries(Object.entries(people).map(([role, p]) => [role, { email: p.email }])),
    tokens: { admin: adminToken, ...Object.fromEntries(Object.entries(people).map(([role, p]) => [role, p.token])) },
  };
  // Written before a single screen is measured: a run that dies must still leave the list of what it created on the
  // live site, because an unlisted workspace is exactly what the plan says never to leave behind.
  await writeFile(path.join(outDir, 'inventory.json'), JSON.stringify(inventory, null, 2));
  return inventory;
}

// ---------------------------------------------------------------------------------------------------------------

async function measure(browser, { role, token, pathname, label, lang, viewport, expected = true, api = null }) {
  const context = await browser.newContext({
    viewport: VIEWPORTS[viewport],
    locale: lang === 'ar' ? 'ar-EG' : 'en-US',
  });
  // The front keeps its session and its language in local storage; the harness sets both before the first paint, which
  // is the same state a person arrives in after signing in.
  await context.addInitScript(([t, l]) => {
    localStorage.setItem('enhance.token', t);
    localStorage.setItem('enhance.lang', l);
  }, [token, lang]);

  const page = await context.newPage();
  const failures = [];
  const consoleErrors = [];
  page.on('response', (response) => {
    const status = response.status();
    const url = response.url();
    if (status >= 400 && !url.includes('favicon')) failures.push(`${status} ${url.replace(API, '').slice(0, 120)}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 200));
  });

  const started = Date.now();
  let documentStatus = null;
  let error = null;
  try {
    const response = await page.goto(`${FRONT}${pathname}`, { waitUntil: 'networkidle', timeout: 45_000 });
    documentStatus = response?.status() ?? null;
  } catch (e) {
    error = String(e.message ?? e).slice(0, 200);
  }
  const elapsed = Date.now() - started;

  let controls = null;
  if (inventoryMode) {
    controls = await page.evaluate(() => {
      const label = (element) => (element.getAttribute('aria-label') || element.innerText || element.getAttribute('placeholder')
        || element.getAttribute('name') || element.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      const rows = [];
      document.querySelectorAll('button, a[routerlink], a[href], input, select, textarea, [role="switch"], [role="tab"], [contenteditable="true"]')
        .forEach((element) => {
          if (element.closest('[hidden]')) return;
          const box = element.getBoundingClientRect();
          if (box.width === 0 && box.height === 0) return;
          const tag = element.tagName.toLowerCase();
          rows.push({
            tag,
            type: element.getAttribute('type') || element.getAttribute('role') || '',
            label: label(element),
            writes: /save|create|add|delete|remove|restore|send|upload|assign|invite|switch|toggle|publish|issue|cancel|approve|decline|mark|update|edit|move/i
              .test(label(element)) || tag === 'input' || tag === 'select' || tag === 'textarea',
          });
        });
      return rows;
    });
  }

  let metrics = { overflow: null, paintMs: null, textLength: 0, panels: 0, emptyClaims: [], notice: null };
  try {
    metrics = await page.evaluate(([claims]) => {
      const paint = performance.getEntriesByType('paint').find((entry) => entry.name === 'first-contentful-paint');
      const body = document.body;
      const text = body?.innerText ?? '';
      // Which of the product's own "nothing here" sentences are on this screen, and whether the screen says anything
      // about a request it could not make. Both are read off the page, so the rule below judges what a person sees.
      const emptyClaims = claims.filter((claim) => text.includes(claim)).slice(0, 3);
      const said = [...document.querySelectorAll('[role="alert"], [role="status"], .error, .error-block, .notice, .problem, .field__error')]
        .map((element) => (element.textContent ?? '').trim())
        .filter((line) => line.length > 3 && !emptyClaims.some((claim) => line.includes(claim)));
      return {
        overflow: body ? body.scrollWidth - window.innerWidth : null,
        paintMs: paint ? Math.round(paint.startTime) : null,
        textLength: text.trim().length,
        panels: document.querySelectorAll('[role="alert"], .error, .failure').length,
        emptyClaims,
        notice: said[0] ? said[0].slice(0, 90) : null,
      };
    }, [EMPTY_CLAIMS]);
  } catch { /* a page that would not evaluate is already an error above */ }

  const shot = path.join(outDir, `${role}-${lang}-${viewport}-${label.replace(/[^a-z0-9]+/gi, '-')}.png`);
  try { await page.screenshot({ path: shot, fullPage: false }); } catch { /* screenshot is evidence, not the claim */ }
  await context.close();

  const finalPath = (() => { try { return new URL(page.url()).pathname; } catch { return null; } })();
  const redirected = finalPath !== null && finalPath !== pathname;

  // The two ways a screen can be wrong: a screen the map allows that refuses or bounces, and a screen the map refuses
  // that opens anyway. A refusal the map predicts is a pass - the guard did its job.
  let verdict;
  if (error) verdict = 'error';
  else if (expected === false) verdict = (redirected || failures.some((f) => f.startsWith('403')) || documentStatus === 403)
    ? 'pass (refused as the map says)' : 'WRONG: the map refuses this screen and it opened';
  else if (redirected) verdict = `WRONG: bounced to ${finalPath}`;
  else if (documentStatus && documentStatus >= 400) verdict = `status ${documentStatus}`;
  else if (failures.length) {
    // A refusal is a refusal; a refusal dressed as an absence is worse, because the person is told there is nothing to
    // chase rather than that they cannot see it. Both are judged from what the screen shows, not from how it looks.
    const refused = failures.filter((line) => /^(401|403)\b/.test(line));
    if (refused.length && metrics.emptyClaims.length) {
      verdict = `refusal shown as empty ("${metrics.emptyClaims[0].slice(0, 60)}")`;
    } else if (refused.length && !metrics.notice) {
      verdict = 'refused with nothing said on screen';
    } else {
      verdict = 'failed request';
    }
  }
  else if (metrics.overflow !== null && metrics.overflow > 1) verdict = `overflow ${metrics.overflow}px`;
  else if (metrics.textLength < 40) verdict = 'empty';
  else verdict = 'pass';

  return { role, pathname, label, lang, viewport, api, expected, finalPath, redirected, documentStatus, error, failures,
    consoleErrors, ...metrics, controls, elapsed, verdict, screenshot: path.relative(process.cwd(), shot) };
}

/**
 * Everything that can fail without touching the live site fails here: the API answers, the front answers, and a
 * browser actually launches and renders a page. Only then is a workspace created, because a run that dies on a
 * missing browser must not leave one behind.
 */
async function preflight() {
  const health = await call('/api/health');
  if (health.status >= 300) throw new Error(`the API answered ${health.status} for /api/health`);
  const front = await fetch(FRONT, { method: 'GET' });
  if (front.status >= 400) throw new Error(`the front answered ${front.status}`);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(FRONT, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.close();
  return browser;
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const health = await call('/api/health');
  const build = await call('/api/build');

  // The browser first. If this throws, nothing has been created on the live site.
  const browser = await preflight();

  let inventory;
  try {
    if (fresh) {
      inventory = await setup(`Harness ${tag}`);
    } else {
      try {
        inventory = await reuseWorkspace(reuse);
      } catch (error) {
        // No such workspace yet, which is the first run's ordinary case: create the named one, and say so.
        console.log(`reuse of ${reuse} failed (${error.message.slice(0, 80)}); creating it`);
        inventory = await setup(`Harness ${reuse.replace(/^harness-/, '')}`);
      }
    }
  } catch (error) {
    // The workspace may exist even though the setup did not finish. Say so, in the run's own folder and on the
    // console, rather than letting a half-built workspace become litter nobody knows about.
    await writeFile(path.join(outDir, 'CLEANUP-NEEDED.txt'),
      `Setup failed: ${error.message}\n\nCheck the live site for a workspace named "Harness" created just now and `
      + `delete it from the platform console.\n`);
    await browser.close();
    throw error;
  }
  const buildLine = build.status === 200
    ? JSON.stringify(build.json)
    : `the deployed API answers ${build.status} for /api/build, so it predates the route that reports its own commit; /api/health reports ${JSON.stringify(health.json)}`;

  const roles = whichScreens === 'all' ? ['admin', 'manager', 'sales', 'editor'] : whichScreens.split(',');
  const viewportNames = widths === 'both' ? Object.keys(VIEWPORTS) : [widths];
  const langNames = langs.split(',');

  const rows = [];
  const writeSoFar = async () => {
    await writeFile(path.join(outDir, 'report.json'), JSON.stringify({ ranAt: new Date().toISOString(), front: FRONT,
      api: API, measuredBuild: buildLine, inventory, totals: { screens: rows.length,
        pass: rows.filter((row) => row.verdict.startsWith('pass')).length }, rows }, null, 2));
  };
  try {
  for (const role of roles) {
    const token = inventory.tokens[role];
    if (!token) throw new Error(`no account for ${role}`);
    // What the product says this role may read, route by route, from the same map the screen draws itself from.
    const map = {};
    const mine = await call('/api/permissions/me', { token, slug: inventory.slug });
    for (const row of mine.json?.routes ?? []) map[row.path] = row.allowed;

    for (const [pathname, label, api] of ROUTES) {
      if (only && label !== only) continue;
      if (part === 1 && ROUTES.findIndex(([p]) => p === pathname) % 2 === 1) continue;
      if (part === 2 && ROUTES.findIndex(([p]) => p === pathname) % 2 === 0) continue;
      const expected = api ? (map[api] ?? null) : true;
      for (const lang of langNames) {
        for (const viewport of viewportNames) {
          const row = await measure(browser, { role, token, pathname, label, lang, viewport, expected, api });
          rows.push(row);
          await writeSoFar();
        }
      }
    }
  }
  } catch (error) {
    await browser.close();
    await writeFile(path.join(outDir, 'CLEANUP-NEEDED.txt'),
      `The run died part way through: ${error.message}\n\nWorkspace ${inventory.companyName} (slug ${inventory.slug}) `
      + `exists on the live site with the accounts in inventory.json. Delete it from the platform console.\n`);
    throw error;
  }
  await browser.close();

  const passes = rows.filter((row) => row.verdict.startsWith('pass')).length;
  const report = {
    ranAt: new Date().toISOString(),
    front: FRONT,
    api: API,
    measuredBuild: buildLine,
    inventory,
    totals: { screens: rows.length, pass: passes, notPass: rows.length - passes },
    rows,
  };
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  const lines = [
    `# Harness run ${report.ranAt}`,
    '',
    `Front: ${FRONT}`,
    `API: ${API}`,
    `Build measured: ${buildLine}`,
    '',
    `Routes found in ${routesFile}: ${ROUTES.length}`,
    `Empty-state sentences read from the dictionaries (${CLAIM_LANGUAGES.join('/') || 'none'}): ${EMPTY_CLAIMS.length}${EMPTY_CLAIMS.length ? '' : ' (the rule that a refusal shown as an empty list fails is UNARMED in this run)'}`,
    ...ROUTES.map(([pathname, label, api]) => `- ${pathname} (${label})${api ? ` guard ${api}` : ' no component guard'}`),
    ...(SKIPPED.length ? ['', 'Not measured, needs an id or a person:', ...SKIPPED.map((line) => `- ${line}`)] : []),
    '',
    `Screens: ${rows.length}, pass: ${passes}, not pass: ${rows.length - passes}`,
    '',
    '| Role | Screen | Lang | Width | Status | Overflow | Paint ms | Verdict | What went wrong |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row.role} | ${row.label} (${row.pathname}) | ${row.lang} | ${row.viewport} | ${row.documentStatus ?? '-'} | ${row.overflow ?? '-'} | ${row.paintMs ?? '-'} | ${row.verdict} | ${[row.error, ...row.failures, ...row.consoleErrors].filter(Boolean).join('; ').slice(0, 160) || ''} |`),
    '',
    '## Inventory this run created (delete or keep, never leave unlisted)',
    '',
    `- Workspace: ${inventory.companyName} (slug ${inventory.slug})`,
    `- Admin: ${inventory.adminEmail}`,
    `- People: ${Object.values(inventory.people).map((p) => p.email).join(', ')}`,
    `- Unit: ${inventory.unitId ?? 'not created'}`,
    '',
  ];
  await writeFile(path.join(outDir, 'measurements.md'), lines.join('\n'));

  if (inventoryMode) {
    const controlLines = ['# Controls on each screen', '',
      '| Role | Screen | Lang | Width | Controls | Of which write |', '| --- | --- | --- | --- | --- | --- |'];
    for (const row of rows) {
      if (!row.controls) continue;
      controlLines.push(`| ${row.role} | ${row.label} | ${row.lang} | ${row.viewport} | ${row.controls.length} | ${row.controls.filter((c) => c.writes).length} |`);
    }
    controlLines.push('', '## Every control, with what it is', '');
    for (const row of rows) {
      if (!row.controls) continue;
      controlLines.push(`### ${row.role} / ${row.label} (${row.lang}, ${row.viewport})`, '');
      for (const control of row.controls) {
        controlLines.push(`- ${control.writes ? '**writes**' : 'reads'} · ${control.tag}${control.type ? '[' + control.type + ']' : ''} · ${control.label || '(no label)'}`);
      }
      controlLines.push('');
    }
    await writeFile(path.join(outDir, 'controls.md'), controlLines.join('\n'));
  }
  console.log(lines.slice(0, 14).join('\n'));
  console.log(`\nWrote ${outDir}/measurements.md and report.json`);

  // A screen that does not behave as the product's own map says is a failure of the run, not a row to read past: the
  // next person to add a screen that does not exist must not get a green run for it.
  const wrong = rows.filter((row) => row.verdict.startsWith('WRONG') || row.verdict === 'error');
  if (wrong.length) {
    console.error(`\n${wrong.length} screen(s) did not behave as the map says:`);
    for (const row of wrong) console.error(`  ${row.role} ${row.pathname} ${row.lang} ${row.viewport}: ${row.verdict}`);
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
