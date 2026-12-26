#!/usr/bin/env node
/**
 * Saves the platform page for every language the site ships, so the build can prerender it without the API.
 *
 * Why this exists. On 17 December the deployed build's own diagnostic, /prerender-status.json, read: status
 * "degraded", route "platform page", attempts 3, attemptMs 30000, kind "transport-failure". The build had tried
 * three times for thirty seconds each and reached the API on none of them, so it wrote the designed page and said so.
 * The API was fine - it answered 200 from a cloud box, from the deployed origin and from a foreign origin - so the
 * block was the build host's own egress, which is not ours to fix and which the next build will meet again.
 *
 * So the page is fetched here, by something that can reach the API, and committed as a file per language. The
 * prerender reads that file instead of the network. What a build produces stops depending on a network it does not
 * control, and a build that never runs this keeps serving the last page it was given, which is correct and old, and
 * says how old in the same diagnostic.
 *
 * Run it after any window that changes what the platform page says: a merge that changes the page's content, an
 * operator saving the page in the console, or a deploy of the API that changes the page's shape.
 *
 *   npm run snapshot:page                     # every language the site ships
 *   npm run snapshot:page -- ar en            # named languages only
 *   API_BASE_URL=http://localhost:5080 npm run snapshot:page   # against a local API
 *
 * The address defaults to production because that is the page a deployed build should carry; a snapshot taken from
 * a development API would ship development words to the public page.
 *
 * All languages are fetched before any file is written, so a failed refresh leaves the previous set whole rather
 * than a set of files with different dates in it.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PRODUCTION_API = 'https://enahnce.runasp.net';
const API = (process.env.API_BASE_URL || PRODUCTION_API).replace(/\/$/, '');
const OUT_DIR = 'src/app/core/prerender-snapshot';
const ATTEMPTS = 3;
const ATTEMPT_MS = 30_000;
const PAUSE_MS = 2_000;

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node scripts/snapshot-platform-page.mjs [lang ...]

Fetches ${API}/api/content/platform/page for each language (default: every dictionary in src/assets/i18n)
and writes it to ${OUT_DIR}/platform-page.<lang>.json for the prerender to read.

Set API_BASE_URL to snapshot a different API. Nothing else is written and nothing is published.`);
  process.exit(0);
}

/** Every language the site ships a dictionary for, which is every language the prerender could be asked for. */
const shipped = readdirSync('src/assets/i18n')
  .filter(name => name.endsWith('.json'))
  .map(name => name.replace(/\.json$/, ''))
  .sort();
const languages = args.length ? args : shipped;
const unknown = languages.filter(code => !shipped.includes(code));
if (unknown.length) {
  console.error(`snapshot: no dictionary for ${unknown.join(', ')}. The site ships ${shipped.join(', ')}.`);
  process.exit(1);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** One language's page, retried the way the prerender retries it: this host idles the app and a cold start is slow. */
async function read(lang) {
  const url = `${API}/api/content/platform/page?lang=${encodeURIComponent(lang)}`;
  let lastError = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ATTEMPT_MS);
      const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
      const body = await response.text();
      clearTimeout(timer);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText} - ${body.slice(0, 200)}`);
      const page = JSON.parse(body);
      if (!Array.isArray(page?.sections)) throw new Error('the answer carries no sections array');
      // An empty page is not a page: it would pin the designed page into the build with a fresh date on it, which is
      // the one failure this file exists to make visible. Refuse it instead.
      if (page.sections.length === 0) throw new Error('the answer carries zero sections, so the platform has saved no page');
      return { page, url, ms: Date.now() - started };
    } catch (error) {
      lastError = error;
      console.error(`snapshot: ${lang} attempt ${attempt}/${ATTEMPTS} failed after ${Date.now() - started}ms - ${error?.name === 'AbortError' ? 'timed out' : error?.message ?? error}`);
      if (attempt < ATTEMPTS) await wait(PAUSE_MS * attempt);
    }
  }
  throw new Error(`${url} could not be read: ${lastError?.message ?? lastError}`);
}

const started = Date.now();
const fetched = [];
for (const lang of languages) {
  const { page, url, ms } = await read(lang);
  fetched.push({ lang, page, url, ms });
}

mkdirSync(OUT_DIR, { recursive: true });
const fetchedAt = new Date().toISOString();
const summary = [];
for (const { lang, page, url, ms } of fetched) {
  const file = join(OUT_DIR, `platform-page.${lang}.json`);
  // The fetch time travels inside the file, not in its mtime: a checkout, a copy or a re-clone gives every file the
  // same mtime, and the one thing a reader of the build's diagnostic needs to know is how old the words are.
  const body = { lang, source: url, fetchedAt, page };
  writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`);
  const hero = page.sections.find(section => section.key === 'hero')?.text?.title ?? '';
  summary.push({ lang, file, bytes: JSON.stringify(body).length, sections: page.sections.length, updatedAt: page.updatedAt, hero, ms });
}

const totalMs = Date.now() - started;
for (const row of summary) {
  console.log(`snapshot: ${row.lang} ${row.sections} sections, ${row.bytes} bytes, page updated ${row.updatedAt}, read in ${row.ms}ms -> ${row.file}`);
  console.log(`          hero: "${row.hero}"`);
}
console.log(`snapshot: ${summary.length} language(s) written from ${API} in ${(totalMs / 1000).toFixed(1)}s, fetched ${fetchedAt}`);
console.log('snapshot: commit these files. The build prerenders from them, so the next deploy carries this page and not the designed one.');
