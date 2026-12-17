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
// The prerender says why it fell back to the designed page, in a meta tag in the document it wrote. Copy that into a
// static file beside the runtime config, so the reason can be read with one curl against the deployed site by
// somebody who cannot open the build log. Absent tag means the build read the page.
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
writeFileSync(join(out, 'prerender-status.json'), JSON.stringify(status, null, 2) + '\n');
if (status.status !== 'ok') {
  console.error('prerendered content: DEGRADED - the build shipped the designed page instead of the saved one:');
  console.error(`  route ${status.route ?? 'unknown'}, ${status.attempts ?? '?'} attempts of ${status.attemptMs ?? '?'}ms, reason ${status.kind ?? 'unknown'}${status.at ? `, at ${status.at}` : ''}`);
  console.error(`  written to ${join(out, 'prerender-status.json')} and served at /prerender-status.json`);
} else {
  console.log('prerender status: ok, the saved page was read and the HTML carries it');
}
console.log(`prerendered content: ok, ${routes.length} public routes carry text and none carries the skeleton`);
