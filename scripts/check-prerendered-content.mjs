#!/usr/bin/env node
/**
 * Fails the build when a prerendered public route ships without its content.
 *
 * The defect this exists for: ThemeService read the global `document` while prerendering, the server render threw,
 * and every content route was written to disk empty - /offering held 13 characters - while the deploy reported
 * success. The browser then painted the page from its own request, so it looked right to anyone who only opened it,
 * and a crawler and the first paint got a blank band. Nothing failed, so nothing was fixed.
 *
 * The signal is the empty state itself, not a length. A page with its header, its title, the "Loading content" line
 * and its footer is several hundred characters and would sail past a length check - that mistake shipped once
 * already. The offering page's empty state carries data-empty-state="content-missing", and a content route that
 * prerenders with that attribute did not get its content. The length check stays as a second net for a route that
 * renders nothing at all.
 *
 * `/` is exempt on purpose: the served root is the neutral shell written by write-shell.mjs, so a workspace address
 * never opens on the platform's page, and the prerendered copy of `/` is not what is served.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MIN_TEXT = 200;
const EMPTY_MARKER = 'data-empty-state';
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
  const file = join(out, route.replace(/^\//, ''), 'index.html');
  if (!existsSync(file)) { failures.push(`${route}: no prerendered file at ${file}`); continue; }
  const html = readFileSync(file, 'utf8');
  const text = visible(html);
  if (html.includes(EMPTY_MARKER)) failures.push(`${route}: prerendered with its empty state - the page rendered without its content (${text.length} characters, starting "${text.slice(0, 60)}")`);
  else if (text.length < MIN_TEXT) failures.push(`${route}: ${text.length} characters of text, expected at least ${MIN_TEXT} - "${text.slice(0, 60)}"`);
}

if (failures.length) {
  console.error('prerendered content: FAILED. These routes would ship as a page without its content:');
  for (const f of failures) console.error(`  ${f}`);
  console.error('');
  console.error('This is fatal, not cosmetic: the prerendered file is what a crawler indexes and what the first paint');
  console.error('shows, and it only fills in later if the browser can reach the API. The usual causes, in order: the');
  console.error('build could not reach the API the runtime config points at (the build log shows warm-api\'s attempts');
  console.error('and any "content load failed" line); a component read the global `document` or `window` during the');
  console.error('server render, which aborts that route; or the API answered with a tenant that has no content for it.');
  process.exit(1);
}
console.log(`prerendered content: ok, ${routes.length - SHELL_ROUTES.size} content routes carry their content`);
