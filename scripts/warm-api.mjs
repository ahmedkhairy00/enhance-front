#!/usr/bin/env node
/**
 * Wakes the API before the prerender asks it for content.
 *
 * The API runs on shared hosting that idles the application. A browser usually finds it warm because somebody
 * hit it a moment ago; a build machine is often the first caller in a while and pays the cold start, which on
 * this host can take tens of seconds. The prerender asks for the site's content once, so a cold start there is
 * the difference between a page and an empty file.
 *
 * This makes that first request itself, with a long timeout and a few attempts, and prints how long each took.
 * It never fails the build: if the API cannot be woken, the content check after the build is what decides,
 * and it names the route that came out empty.
 */
const PRODUCTION_API = 'https://enahnce.runasp.net';
const base = (process.env.API_BASE_URL || (process.env.VERCEL ? PRODUCTION_API : 'http://localhost:5080')).replace(/\/$/, '');
const url = `${base}/api/content/site?lang=en`;
const attempts = 3;
const timeoutMs = 60_000;

for (let i = 1; i <= attempts; i++) {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    clearTimeout(timer);
    const body = await response.text();
    console.log(`warm-api: attempt ${i} ${response.status} in ${Date.now() - started}ms, ${body.length} bytes`);
    if (response.ok && body.length > 0) process.exit(0);
  } catch (error) {
    console.log(`warm-api: attempt ${i} failed after ${Date.now() - started}ms - ${error?.name === 'AbortError' ? 'timed out' : error?.message ?? error}`);
  }
  if (i < attempts) await new Promise(resolve => setTimeout(resolve, 2000));
}

console.warn(`warm-api: could not reach ${url}. The build continues; the prerendered content check will say whether that mattered.`);
