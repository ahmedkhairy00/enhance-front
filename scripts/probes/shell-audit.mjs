#!/usr/bin/env node
/**
 * Back-office frame audit: does the frame gate, and does it fit a phone?
 *
 * Two questions, measured rather than asserted, over every screen a workspace admin opens:
 *
 *   1. With no session, does the frame stay shut? Every admin address is loaded signed out and the address the
 *      browser ends on is recorded, together with whether the frame's own chrome (the rail, the bar) was ever drawn.
 *   2. At a phone width, does the page fit? document scrollWidth against clientWidth, plus every element whose box
 *      leaves the viewport, with the frame's own boxes named so the offender is not a guess.
 *
 * The build under test is served locally with its API stubbed, so a run measures the frame and nothing else: the
 * same stub answers before and after, which is what makes the two runs comparable.
 *
 * Usage: node scripts/probes/shell-audit.mjs <mode> <label>
 *   mode: signed-out | signed-in | expired
 *   label: name for the output file, e.g. before / after
 * Output: /tmp/shell-audit-<label>.json, and one line per route on stdout.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const mode = process.argv[2] ?? 'signed-in';
const label = process.argv[3] ?? mode;
const ROOT = process.env.DIST_DIR ?? 'dist/web/browser';
const PORT = Number(process.env.AUDIT_PORT ?? 4400);
const ORIGIN = `http://localhost:${PORT}`;

const routes = [
  { path: '/admin/dashboard', name: 'dashboard' },
  { path: '/admin/backoffice', name: 'backoffice' },
  { path: '/admin/backoffice#people', name: 'backoffice#people' },
  { path: '/admin/backoffice#privileges', name: 'backoffice#privileges' },
  { path: '/admin/appointments', name: 'appointments' },
  { path: '/admin/campaigns', name: 'campaigns' },
  { path: '/admin/reports', name: 'reports' },
  { path: '/admin/deleted', name: 'deleted' },
  { path: '/admin/teams', name: 'teams' },
  { path: '/admin/properties', name: 'properties' },
  { path: '/admin/properties/new', name: 'properties/new' },
  { path: '/admin/properties/00000000-0000-0000-0000-000000000001', name: 'properties/:id' },
  { path: '/admin/contracts', name: 'contracts' },
  { path: '/admin/contracts/new', name: 'contracts/new' },
  { path: '/admin/contracts/00000000-0000-0000-0000-000000000002', name: 'contracts/:id' },
  { path: '/admin/contract-template', name: 'contract-template' },
  { path: '/admin/hero', name: 'hero' },
  { path: '/admin/settings', name: 'settings' },
  { path: '/admin/menu', name: 'menu' },
  { path: '/admin/strings', name: 'strings' },
  { path: '/admin/account', name: 'account' }
];
/** A paper sheet on purpose, so it is measured and reported but kept out of the "nothing overflows" count. */
const printRoute = { path: '/admin/contracts/00000000-0000-0000-0000-000000000002/print', name: 'contracts/:id/print' };

const navRoutes = [
  '/api/admin/overview', '/api/admin/leads', '/api/admin/appointments', '/api/admin/campaigns',
  '/api/admin/reports/schedule', '/api/admin/users', '/api/admin/teams', '/api/admin/properties',
  '/api/admin/contracts', '/api/admin/projects', '/api/admin/content/translations', '/api/admin/content/pages',
  '/api/admin/media', '/api/admin/permissions', '/api/billing/subscription', '/api/admin/reports',
  '/api/admin/reports/mine', '/api/admin/content/hero', '/api/admin/content/settings', '/api/admin/content/nav',
  '/api/admin/tenants', '/api/admin/deleted'
];

const stubUser = {
  id: 'stub-user', email: 'stub@example.com', fullName: 'Ahmed Khairy', jobTitle: 'Owner', isActive: true,
  roles: ['Admin'], roleLabels: ['Admin'], createdAt: '2026-12-13T00:00:00Z',
  tenant: { id: 'stub-tenant', slug: 'palm-court-realty', name: 'Palm Court Realty' }, avatarUrl: null
};

// ---------- the build under test, served from disk ----------
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.txt': 'text/plain'
};
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  // The browser must talk to this origin, so the API address in the runtime config is this server, and every
  // /api/ call is answered by the stub below.
  if (path === '/runtime-config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(`window.__ENHANCE_CONFIG__ = { apiBaseUrl: ${JSON.stringify(ORIGIN)}, tenant: "" };\n`);
    return;
  }
  const attempt = async file => {
    const body = await readFile(join(ROOT, file));
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
    return true;
  };
  try {
    await attempt(path === '/' ? 'index.html' : path.replace(/^\//, ''));
  } catch {
    try {
      // Every admin route is drawn in the browser, so an address with no file behind it gets the shell document.
      await attempt('index.html');
    } catch {
      res.writeHead(404); res.end('not found');
    }
  }
});
await new Promise(resolve => server.listen(PORT, resolve));

// ---------- the stub API ----------
const json = body => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

async function stub(route) {
  const url = new URL(route.request().url());
  const path = url.pathname.toLowerCase();
  if (mode === 'expired') return route.fulfill({ status: 401, contentType: 'application/json', body: '{"title":"Unauthorized","status":401}' });
  if (path === '/api/auth/me') return route.fulfill(json(stubUser));
  if (path === '/api/permissions/me') {
    return route.fulfill(json({
      role: 'Admin',
      components: [
        { key: 'platform.workspaces', label: 'Workspaces', group: 'platform', description: '', visible: true, source: 'role' },
        { key: 'admin.people', label: 'People', group: 'admin', description: '', visible: true, source: 'role' },
        { key: 'admin.properties', label: 'Properties', group: 'admin', description: '', visible: true, source: 'role' },
        { key: 'admin.contracts', label: 'Contracts', group: 'admin', description: '', visible: true, source: 'role' }
      ],
      routes: navRoutes.map(path => ({ method: 'GET', path, allowed: true }))
    }));
  }
  if (path === '/api/billing/subscription') {
    return route.fulfill(json({
      planCode: 'growth', planName: 'Growth', status: 'Active', currency: 'EGP', amount: 0,
      trialEndsAt: null, renewsAt: null, isReadOnly: false, allowsCampaigns: true, allowsCustomDomain: false,
      limits: [], features: []
    }));
  }
  return route.fulfill(json({}));
}

// ---------- measurement ----------
const readFrame = () => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const offenders = [];
  const described = el => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    return el.tagName.toLowerCase() + cls;
  };
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (rect.right <= vw + 1 && rect.left >= -1) continue;
    // Anything an ancestor clips or scrolls is inside its own box, which is a different question than the page
    // pushing past the window; the audit asks about the window.
    let clipped = false;
    for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') { clipped = true; break; }
    }
    if (clipped) continue;
    offenders.push({
      el: described(el),
      left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width),
      text: (el.textContent ?? '').trim().slice(0, 40)
    });
  }
  const box = selector => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      width: Math.round(rect.width), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
      minWidth: style.minWidth, grid: style.gridTemplateColumns
    };
  };
  const paint = performance.getEntriesByType('paint').find(entry => entry.name === 'first-contentful-paint');
  return {
    viewport: vw, scrollWidth: de.scrollWidth, dir: de.dir, lang: de.lang,
    firstPaintMs: paint ? Math.round(paint.startTime) : null,
    shellDrawn: !!document.querySelector('nx-admin-shell .rail') || !!document.querySelector('nx-admin-shell .bar'),
    rail: box('.rail'), bar: box('.bar'), content: box('.shell__content'),
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 6)
  };
};

// A full run is every route at both widths in both languages. The filters exist so a long run can be split across
// calls without measuring anything twice.
const languages = (process.env.LANGS ?? 'en,ar').split(',').filter(Boolean);
const widths = (process.env.WIDTHS ?? '1440,390').split(',').filter(Boolean).map(Number);
const only = (process.env.ROUTES_ONLY ?? '').split(',').filter(Boolean);
const measuredRoutes = only.length ? routes.filter(route => only.includes(route.name)) : [...routes, printRoute];

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu'] });
const results = [];
for (const language of languages) {
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    if (mode !== 'signed-out') {
      await context.addInitScript(() => {
        try { localStorage.setItem('enhance.token', 'stub-token'); } catch { /* first paint before storage exists */ }
      });
    }
    await context.addInitScript(code => {
      try { localStorage.setItem('enhance.lang', code); } catch { /* same */ }
    }, language);
    await context.route('**/api/**', stub);
    const page = await context.newPage();

    for (const route of measuredRoutes) {
      const started = Date.now();
      await page.goto(ORIGIN + route.path, { waitUntil: 'load' }).catch(() => {});
      // The frame is the last thing to settle on the slow screens, so wait for its own content rather than a clock.
      await page.waitForFunction(
        () => document.querySelector('.rail, .bar, .shell__content, form, input') !== null,
        null, { timeout: 8_000 }
      ).catch(() => {});
      await page.waitForTimeout(300);
      const measured = await page.evaluate(readFrame).catch(error => ({ error: String(error) }));
      results.push({
        route: route.name, path: route.path, language, width,
        landedOn: new URL(page.url()).pathname, tookMs: Date.now() - started, ...measured
      });
    }
    await context.close();
  }
}

await browser.close();
server.close();

const out = `/tmp/shell-audit-${label}.json`;
writeFileSync(out, JSON.stringify({ mode, label, results }, null, 2));
console.log(`\n${mode} run (${label}): ${results.length} loads -> ${out}\n`);
for (const row of results) {
  const overflow = row.scrollWidth - row.viewport;
  const flag = row.path.includes('/print') ? 'print' : (overflow > 1 ? 'OVERFLOW' : 'fits');
  console.log(
    `${row.language} ${String(row.width).padEnd(4)} ${row.route.padEnd(24)} ${flag.padEnd(8)} ` +
    `sw=${String(row.scrollWidth).padStart(4)} vw=${String(row.viewport).padStart(4)} ` +
    `offenders=${String(row.offenderCount ?? '-').padStart(3)} landed=${row.landedOn.padEnd(22)} shell=${row.shellDrawn ? 'yes' : 'no '} ` +
    `${row.bar ? `bar=${row.bar.width}/${row.bar.scrollWidth}` : ''} ${row.content ? `content=${row.content.width}` : ''}`
  );
}
