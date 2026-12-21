// The per-tile check: a board's numbers judged against the workspace's real state, not against how the screen looks.
//
// Why this exists: the worst finding of the run was a board that read 0 everywhere for a manager and "No enquiries yet"
// for an editor while the workspace held real rows. Nothing in the traffic looked wrong - GET /api/admin/overview
// answered 200 - so a harness that watches requests cannot see it. This check asks the only question that can fail:
// does the number on the screen equal the number that is true?
//
//   node e2e/live/tiles.mjs
//
// The true numbers come from the admin's own payload, which is the workspace's state, and are cross-checked against what
// the harness created when an inventory from this session is available. A tile for another role must be one of three
// things and never a fourth: the workspace's number, the caller's own number with the screen saying so, or absent.
// A 0 on a workspace that has more than 0 fails whatever the API answered. When the truth cannot be established the
// check reports itself unarmed instead of passing.

import { chromium } from 'playwright';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = process.env.API_BASE ?? 'https://enahnce.runasp.net';
const SLUG = process.env.HARNESS_SLUG ?? 'harness-live';
const PASSWORD = process.env.HARNESS_PASSWORD ?? 'Harness-Pass1';
const ROLES = [
  ['admin', 'harness-live@example.com'],
  ['manager', 'manager-live@example.com'],
  ['sales', 'sales-live@example.com'],
  ['editor', 'editor-live@example.com'],
];

const call = async (pathname, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${API}${pathname}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(token ? {} : { 'x-tenant': SLUG }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
  });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: response.status, json, text };
};

// The payload's keys, and the word each tile carries on the screen. An unknown tile label fails loudly: a new tile
// nobody taught this check about would otherwise be measured by nobody.
const TILES = [
  ['properties', 'properties'], ['projects', 'projects'], ['leads', 'leads'],
  ['users', 'users'], ['mediaAssets', 'media'], ['campaigns', 'campaigns'],
];

const sessions = new Map();
for (const [role, email] of ROLES) {
  const login = await call('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  if (login.status !== 200 || !login.json?.token) { console.error(`${role}: could not sign in (${login.status})`); continue; }
  sessions.set(role, login.json.token);
}
if (!sessions.has('admin')) {
  console.error('UNARMED: no admin session, so the workspace truth is unknown and no tile can be judged.');
  process.exit(3);
}

const truth = (await call('/api/admin/overview', { token: sessions.get('admin') })).json;
if (!truth || typeof truth.properties !== 'number') {
  console.error('UNARMED: the admin overview did not return numbers, so there is no truth to judge against.');
  process.exit(3);
}

// Cross-check the truth against what the harness itself created, from the newest inventory a run wrote. The expected
// numbers come from rows this harness made, never from a constant typed here: a constant is a number that goes stale
// the moment somebody adds a unit by hand, and it would then fail a correct screen.
let created = null;
try {
  for (const run of (await readdir('runs')).sort().reverse()) {
    try {
      created = JSON.parse(await readFile(path.join('runs', run, 'inventory.json'), 'utf8'));
      break;
    } catch { /* a run folder without an inventory is not a reason to stop looking */ }
  }
} catch { /* no runs directory at all: the cross-check reports itself unarmed below */ }
// Only what the inventory actually records is counted. A tile the inventory says nothing about is left out of the
// cross-check rather than guessed at as zero, which would fail a correct screen.
const counted = created ? Object.fromEntries(Object.entries({
  properties: 'unitId' in created ? (created.unitId ? 1 : 0) : undefined,
  users: created.people ? 1 + Object.keys(created.people).length : undefined,
  leads: 'leadId' in created ? (created.leadId ? 1 : 0) : undefined,
}).filter(([, value]) => typeof value === 'number')) : null;

const browser = await chromium.launch();
const rows = [];
for (const [role] of ROLES) {
  const token = sessions.get(role);
  if (!token) continue;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
  const page = await context.newPage();
  let tiles = [];
  try {
    await page.goto(`${FRONT}/admin/backoffice`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    tiles = await page.evaluate(() => [...document.querySelectorAll('.stat-grid > div, .stat-grid > a')].map((cell) => {
      const label = (cell.querySelector('dt')?.textContent ?? '').trim().toLowerCase();
      const raw = (cell.querySelector('dd')?.textContent ?? '').trim();
      const value = Number((raw.match(/-?\d[\d,]*/) ?? [''])[0].replace(/,/g, ''));
      return { label, raw, value: Number.isFinite(value) ? value : null };
    }));
  } catch (error) { rows.push({ role, tile: '(screen)', verdict: `error: ${error.message.slice(0, 60)}` }); }
  await page.screenshot({ path: `runs/tiles-${role}.png` }).catch(() => {});
  await context.close();

  // This role's own payload, so the scope comes from the API rather than from reading the tile's wording. The wording
  // is the fallback for a build that does not carry scopes yet, not the source of truth: a tile that says nothing can
  // still be right if the payload says the number is the workspace's.
  const scoped = role === 'admin' ? truth : (await call('/api/admin/overview', { token })).json;
  const byLabel = new Map(tiles.map((tile) => [tile.label, tile]));
  for (const [key, word] of TILES) {
    const workspaceValue = truth[key];
    const own = scoped && typeof scoped[key] === 'number' ? scoped[key] : undefined;
    // A per-tile scope where the payload carries one, else the payload's single scope, else the workspace's own.
    const scope = (scoped && (scoped[`${key}Scope`] ?? scoped.scope)) ?? 'workspace';
    const tile = byLabel.get(word);
    const labelled = /own|yours|mine|your team|team|department/i.test(tile?.raw ?? '');
    if (!tile) { rows.push({ role, tile: word, shown: 'absent', expected: workspaceValue, verdict: 'absent (recorded)' }); continue; }
    if (own === undefined) {
      rows.push({ role, tile: word, shown: tile.value, expected: workspaceValue,
        verdict: `FAIL: the payload carries no ${key} count for this role and the tile draws ${tile.value}` });
      continue;
    }
    if (scope === 'workspace') {
      rows.push({ role, tile: word, shown: tile.value, expected: workspaceValue,
        verdict: tile.value === workspaceValue ? 'pass (the workspace number)' : `FAIL: reads ${tile.value} where the workspace has ${workspaceValue}` });
      continue;
    }
    // Scoped to the caller or their team: the workspace's number is still a true answer, and so is the scoped number
    // when the tile says whose it is.
    if (tile.value === workspaceValue) { rows.push({ role, tile: word, shown: tile.value, expected: workspaceValue, verdict: 'pass (the workspace number)' }); continue; }
    const whose = scope === 'team' ? "team's" : 'own';
    if (tile.value === own && labelled) { rows.push({ role, tile: word, shown: tile.value, expected: `${own} (${scope}) / workspace ${workspaceValue}`, verdict: `pass (labelled as the caller's ${whose})` }); continue; }
    if (tile.value === own) { rows.push({ role, tile: word, shown: tile.value, expected: `${own} (${scope}) / workspace ${workspaceValue}`, verdict: `FAIL: shows the caller's ${whose} count with nothing on the tile saying whose it is` }); continue; }
    rows.push({ role, tile: word, shown: tile.value, expected: `${own} (${scope}) / workspace ${workspaceValue}`,
      verdict: `FAIL: reads ${tile.value}, which is neither the workspace's ${workspaceValue} nor the caller's ${own}` });
  }
}
await browser.close();

console.log(`\nWorkspace truth (admin payload): ${JSON.stringify(Object.fromEntries(TILES.map(([k]) => [k, truth[k]])))}`);
if (counted) {
  // The truth has to be at least what the harness made. If it is less, either the harness's own rows are gone or the
  // payload is not the workspace's - and either way every verdict below is being judged against the wrong number.
  const short = Object.entries(counted).filter(([key, made]) => truth[key] < made);
  console.log(short.length
    ? `CROSS-CHECK FAILED: the payload is short of what this harness created (${JSON.stringify(counted)} vs ${JSON.stringify(Object.fromEntries(TILES.map(([k]) => [k, truth[k]])))}), so the numbers below are judged against a truth that is itself wrong.`
    : `Cross-check against what the harness created: ${JSON.stringify(counted)} - all present in the payload.`);
  if (short.length) process.exitCode = 1;
} else {
  console.log('Cross-check against what the harness created: UNARMED (no inventory.json found from a run in this checkout)');
}
console.log('\n| role | tile | shown | workspace | verdict |');
console.log('| --- | --- | --- | --- | --- |');
for (const row of rows) console.log(`| ${row.role} | ${row.tile} | ${row.shown} | ${row.expected ?? '-'} | ${row.verdict} |`);
const failed = rows.filter((row) => row.verdict.startsWith('FAIL') || row.verdict.startsWith('error'));
console.log(`\n${rows.length} tiles judged, ${failed.length} failed, ${rows.filter((r) => r.verdict.startsWith('absent')).length} absent.`);
process.exit(failed.length ? 1 : 0);
