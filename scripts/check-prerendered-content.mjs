#!/usr/bin/env node
/**
 * Fails the build when a prerendered route ships without its content.
 *
 * This is the check that was missing. ThemeService read the global `document`, which does not exist while
 * prerendering, so the server render threw and every public route was written out empty - /offering held 13
 * characters, /contact 15, /assistant 11 - and the deploy reported success. The browser then painted the page
 * from its own request, so the site looked right to anyone who only opened it, while a crawler and the first
 * paint got a blank band. Nothing failed, so nothing was fixed for as long as nobody measured.
 *
 * The rule: every route in src/prerender-routes.txt must carry content, `/` included. An earlier version of this
 * check exempted `/` on the belief that the served root was the neutral shell. It is not: vercel.json rewrites `/`
 * to /index.html, and only unknown paths go to /shell.html, so the prerendered root is exactly what a crawler and a
 * first paint get. The exemption let the one route that matters most ship as a loading line for two days.
 *
 * A route also fails if it carries the loading skeleton, because a skeleton is what a page shows before its words
 * exist: an HTML file holding one is a page that was never rendered, however many characters surround it.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MIN_TEXT = 200;
const SKELETON = 'nx-page-skeleton';
// A phrase the real page carries and the skeleton cannot: the footer line comes from the shipped dictionary, so it
// does not depend on the API answering during the build. If it is missing the page rendered, but not as itself.
const FOOTER = JSON.parse(readFileSync('src/assets/i18n/en.json', 'utf8'))['platform.foot'];
const routes = readFileSync('src/prerender-routes.txt', 'utf8')
  .split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));

const out = join('dist', 'web', 'browser');
const visible = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const failures = [];
for (const route of routes) {
  const file = route === '/' ? join(out, 'index.html') : join(out, route.replace(/^\//, ''), 'index.html');
  if (!existsSync(file)) { failures.push(`${route}: no prerendered file at ${file}`); continue; }
  const html = readFileSync(file, 'utf8');
  const text = visible(html);
  if (text.length < MIN_TEXT) failures.push(`${route}: ${text.length} characters of text, expected at least ${MIN_TEXT} - "${text.slice(0, 80)}"`);
  if (html.includes(SKELETON)) failures.push(`${route}: the loading skeleton is in the HTML, so the page never rendered`);
  // The platform's own footer belongs to the root page only; the other routes carry their own.
  if (route === '/' && FOOTER && !text.includes(FOOTER)) {
    failures.push(`${route}: no "${FOOTER}" in the HTML, so the page did not render as itself`);
  }
}

if (failures.length) {
  console.error('prerendered content: FAILED. These routes were prerendered empty and would ship as a blank page:');
  for (const f of failures) console.error(`  ${f}`);
  console.error('');
  console.error('An empty prerender is fatal, not cosmetic: it is what a crawler indexes and what the first paint shows,');
  console.error('and the page only fills in later if the browser can reach the API. The usual causes, in order: the');
  console.error('build could not reach the API the runtime config points at (check API_BASE_URL and the build log for');
  console.error('"content load failed"); a component read the global `document` or `window` during the server render,');
  console.error('which aborts the render of that route; or the API answered with a tenant that has no content for it.');
  process.exit(1);
}
// The prerender says where the page came from, in a meta tag in the document it wrote: the committed snapshot, the
// API during the build, or the designed page because neither was available. Copy that into a static file beside the
// runtime config, so the answer can be read with one curl against the deployed site by somebody who cannot open the
// build log. Absent tag means an older build that only wrote the tag when it had something to complain about.
const indexFile = join(out, 'index.html');
let status = { status: 'ok' };
if (existsSync(indexFile)) {
  const html = readFileSync(indexFile, 'utf8');
  const match = /<meta[^>]+name="prerender-status"[^>]+content="([^"]*)"/i.exec(html);
  if (match) {
    try {
      status = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    } catch {
      status = { status: 'degraded', reason: match[1] };
    }
  }
}
status.checkedAt = new Date().toISOString();
status.routes = routes;
// A snapshot with no date on it is a trap: it looks as authoritative as a fresh one. Carry the age into the served
// file so the answer to "is the crawler reading yesterday's page?" is one curl away rather than a guess.
const STALE_HOURS = 24 * 7;
if (status.status === 'snapshot' && typeof status.snapshotAgeHours === 'number') {
  status.stale = status.snapshotAgeHours > STALE_HOURS;
}

// Age is only half of it. A snapshot taken this morning of a page the operator edited this afternoon is fresh and
// wrong, so the page's own stamp is compared with the live one when the build host can reach the API. Two conditions,
// either one warns: the fetch is a week old, or the page has been edited since the fetch. Neither alone catches both.
if (status.status === 'snapshot' && status.snapshotSource && status.pageUpdatedAt) {
  try {
    const response = await fetch(status.snapshotSource, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error(`${response.status}`);
    const live = (await response.json())?.updatedAt ?? null;
    const liveAt = live ? Date.parse(live) : NaN;
    const snapshotAt = Date.parse(status.pageUpdatedAt);
    status.livePageUpdatedAt = live;
    status.pageEditedSinceSnapshot = Number.isFinite(liveAt) && Number.isFinite(snapshotAt) && liveAt > snapshotAt;
    if (status.pageEditedSinceSnapshot) status.stale = true;
  } catch (error) {
    // A build host that cannot reach the API is the reason snapshots exist. Not knowing is not a failure; it is
    // recorded so the answer to "was drift checked?" is in the file rather than assumed.
    status.pageDriftChecked = false;
    status.pageDriftReason = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'the API did not answer in 6s' : String(error?.message ?? error);
  }
}
writeFileSync(join(out, 'prerender-status.json'), JSON.stringify(status, null, 2) + '\n');
const age = (hours) => (typeof hours !== 'number' ? 'an unreadable date'
  : hours < 1 ? `${Math.round(hours * 60)} minutes` : hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`);
if (status.status === 'snapshot') {
  console.log(`prerendered content: the page came from the committed snapshot (${status.lang ?? 'en'}), fetched ${age(status.snapshotAgeHours)} ago at ${status.snapshotFetchedAt}.`);
  if (status.pageEditedSinceSnapshot) {
    console.warn(`prerendered content: the page has been edited since this snapshot was taken - the live page says ${status.livePageUpdatedAt}, the snapshot carries ${status.pageUpdatedAt}. The prerendered HTML is the older words. Run npm run snapshot:page before this build ships.`);
  } else if (status.stale) {
    console.warn(`prerendered content: that snapshot is ${age(status.snapshotAgeHours)} old. The HTML is the operator's page, not the designed one, so it is right to ship - but if the page has changed since, run npm run snapshot:page.`);
  }
  if (status.pageDriftChecked === false) {
    console.warn(`prerendered content: drift was not checked (${status.pageDriftReason}). Only the age of the fetch was measured, so a page edited since the snapshot would not be caught by this build.`);
  }
  console.log(`  written to ${join(out, 'prerender-status.json')} and served at /prerender-status.json`);
} else if (status.status !== 'ok') {
  console.error('prerendered content: DEGRADED - the build shipped the designed page instead of the saved one:');
  console.error(`  route ${status.route ?? 'unknown'}, ${status.attempts ?? '?'} attempts of ${status.attemptMs ?? '?'}ms, reason ${status.kind ?? 'unknown'}${status.at ? `, at ${status.at}` : ''}`);
  console.error('  no committed snapshot covered this language, and the API did not answer the build.');
  console.error(`  written to ${join(out, 'prerender-status.json')} and served at /prerender-status.json`);
} else {
  console.log(`prerender status: ok, the saved page was read from the API during this build (${status.lang ?? 'en'}, ${status.sections ?? '?'} sections)`);
}
console.log(`prerendered content: ok, ${routes.length} public routes carry text and none carries the skeleton`);
