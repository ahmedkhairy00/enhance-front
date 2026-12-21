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
import { mkdir, writeFile } from 'node:fs/promises';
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
// Reuse a workspace an earlier run made instead of creating another one. A harness that leaves a workspace behind on
// every invocation turns its own evidence into litter, and the second run of a step needs the same workspace anyway.
const fresh = argv.includes('--fresh');
// Reuse by default: one named workspace, created if absent and used if present. A full run covers every screen,
// width, language and role in one pass, so a workspace per invocation is how a dozen of them end up on the live site
// by Friday. --fresh creates a tagged one for the runs that need counts nobody else has touched.
const reuse = arg('reuse', process.env.HARNESS_SLUG ?? 'harness-live');
const widths = arg('widths', 'both');
const langs = arg('langs', 'en,ar');

const PASSWORD = 'Harness-Pass1';

// ---------------------------------------------------------------------------------------------------------------
// The screens. Each role's own list, taken from the front's role map (docs/roles) rather than invented here: a
// screen this list does not name is a screen the harness does not claim to have measured.
const SCREENS = {
  admin: [
    ['/admin', 'dashboard'],
    ['/admin/properties', 'properties'],
    ['/admin/projects', 'projects'],
    ['/admin/leads', 'enquiries'],
    ['/admin/viewings', 'viewings'],
    ['/admin/contracts', 'contracts'],
    ['/admin/campaigns', 'campaigns'],
    ['/admin/reports', 'reports'],
    ['/admin/users', 'people'],
    ['/admin/teams', 'teams'],
    ['/admin/permissions', 'privileges'],
    ['/admin/deleted', 'deleted records'],
    ['/admin/site', 'site content'],
    ['/admin/settings', 'site details'],
  ],
  manager: [
    ['/admin', 'dashboard'],
    ['/admin/properties', 'properties'],
    ['/admin/leads', 'enquiries'],
    ['/admin/viewings', 'viewings'],
    ['/admin/contracts', 'contracts'],
    ['/admin/campaigns', 'campaigns'],
    ['/admin/reports', 'reports'],
    ['/admin/teams', 'teams'],
  ],
  sales: [
    ['/admin', 'dashboard'],
    ['/admin/leads', 'enquiries'],
    ['/admin/viewings', 'viewings'],
    ['/admin/contracts', 'contracts'],
    ['/admin/campaigns', 'campaigns'],
    ['/admin/reports/mine', 'my numbers'],
  ],
  editor: [
    ['/admin', 'dashboard'],
    ['/admin/site', 'site content'],
    ['/admin/settings', 'site details'],
    ['/admin/properties', 'properties'],
  ],
};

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
      ...(slug ? { host: `${slug}.runasp.net` } : {}),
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

async function measure(browser, { role, token, pathname, label, lang, viewport }) {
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

  let metrics = { overflow: null, paintMs: null, textLength: 0, panels: 0 };
  try {
    metrics = await page.evaluate(() => {
      const paint = performance.getEntriesByType('paint').find((entry) => entry.name === 'first-contentful-paint');
      const body = document.body;
      return {
        overflow: body ? body.scrollWidth - window.innerWidth : null,
        paintMs: paint ? Math.round(paint.startTime) : null,
        textLength: (body?.innerText ?? '').trim().length,
        panels: document.querySelectorAll('[role="alert"], .error, .failure').length,
      };
    });
  } catch { /* a page that would not evaluate is already an error above */ }

  const shot = path.join(outDir, `${role}-${lang}-${viewport}-${label.replace(/[^a-z0-9]+/gi, '-')}.png`);
  try { await page.screenshot({ path: shot, fullPage: false }); } catch { /* screenshot is evidence, not the claim */ }
  await context.close();

  const verdict = error ? 'error'
    : documentStatus && documentStatus >= 400 ? `status ${documentStatus}`
    : failures.length ? 'failed request'
    : metrics.overflow !== null && metrics.overflow > 1 ? `overflow ${metrics.overflow}px`
    : metrics.textLength < 40 ? 'empty'
    : 'pass';

  return { role, pathname, label, lang, viewport, documentStatus, error, failures, consoleErrors, ...metrics,
    elapsed, verdict, screenshot: path.relative(process.cwd(), shot) };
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

  const roles = whichScreens === 'all' ? Object.keys(SCREENS) : whichScreens.split(',');
  const viewportNames = widths === 'both' ? Object.keys(VIEWPORTS) : [widths];
  const langNames = langs.split(',');

  const rows = [];
  const writeSoFar = async () => {
    await writeFile(path.join(outDir, 'report.json'), JSON.stringify({ ranAt: new Date().toISOString(), front: FRONT,
      api: API, measuredBuild: buildLine, inventory, totals: { screens: rows.length,
        pass: rows.filter((row) => row.verdict === 'pass').length }, rows }, null, 2));
  };
  try {
  for (const role of roles) {
    const token = inventory.tokens[role];
    if (!token) throw new Error(`no account for ${role}`);
    for (const [pathname, label] of SCREENS[role]) {
      if (only && label !== only) continue;
      for (const lang of langNames) {
        for (const viewport of viewportNames) {
          rows.push(await measure(browser, { role, token, pathname, label, lang, viewport }));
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

  const passes = rows.filter((row) => row.verdict === 'pass').length;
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
  console.log(lines.slice(0, 12).join('\n'));
  console.log(`\nWrote ${outDir}/measurements.md and report.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
