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
 * The rule: a route in src/prerender-routes.txt that is meant to carry content must carry some. `/` is exempt
 * on purpose - the served root is the neutral shell, written by write-shell.mjs, so that a workspace address
 * never opens on the platform's page (see that script). The prerendered copy of `/` is not what is served.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MIN_TEXT = 200;
const SHELL_ROUTES = new Set(['/']);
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
  if (SHELL_ROUTES.has(route)) continue;
  const file = route === '/' ? join(out, 'index.html') : join(out, route.replace(/^\//, ''), 'index.html');
  if (!existsSync(file)) { failures.push(`${route}: no prerendered file at ${file}`); continue; }
  const text = visible(readFileSync(file, 'utf8'));
  if (text.length < MIN_TEXT) failures.push(`${route}: ${text.length} characters of text, expected at least ${MIN_TEXT} - "${text.slice(0, 80)}"`);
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
console.log(`prerendered content: ok, ${routes.length - SHELL_ROUTES.size} content routes carry text`);
