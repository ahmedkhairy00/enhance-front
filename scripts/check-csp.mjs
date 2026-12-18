#!/usr/bin/env node
/**
 * The CSP in vercel.json names the exact inline script and inline event handler the build emits, by hash.
 *
 * That is the whole reason the policy can say no to inline script: the one inline script the page needs is named, and
 * everything else is refused. It is also the way this policy breaks: change the boot script in src/index.html, or
 * upgrade Angular so its critical-CSS link carries a different handler, and the next deploy ships a page whose script
 * the browser refuses to run. The site does not crash, it just does less, and nobody would know why.
 *
 * So the build checks it. Every inline script and every inline event handler in the built HTML must be covered by a
 * hash in the policy, and script-src must not have been loosened to 'unsafe-inline' to make that pass.
 *
 *   node scripts/check-csp.mjs                 # the built site (what `npm run build` runs)
 *   node scripts/check-csp.mjs --dir some/dir  # any directory of built HTML, for a quick look
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = process.cwd();
const dirArg = process.argv.indexOf('--dir');
const htmlRoot = resolve(root, dirArg > 0 ? process.argv[dirArg + 1] : 'dist/web/browser');

const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const header = (config.headers ?? [])
  .flatMap((entry) => entry.headers ?? [])
  .find((h) => String(h.key).toLowerCase() === 'content-security-policy');

if (!header) {
  console.error('check-csp: vercel.json sets no Content-Security-Policy header, so there is nothing to check.');
  process.exit(1);
}

/** The policy as a directive -> sources map, which is all this check needs. */
const directives = new Map();
for (const part of header.value.split(';')) {
  const [name, ...sources] = part.trim().split(/\s+/).filter(Boolean);
  if (name) directives.set(name.toLowerCase(), sources);
}

const hashOf = (text) => `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`;
const scripts = directives.get('script-src') ?? [];
const handlerSources = directives.get('script-src-attr') ?? [];

const problems = [];
if (scripts.includes("'unsafe-inline'") || scripts.includes('*')) {
  problems.push("script-src allows inline script ('unsafe-inline' or *), which is the thing this policy exists to stop");
}
if (scripts.length === 0) problems.push('script-src is missing');

/** Every .html file the build wrote, wherever it put it. */
const pages = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (entry.endsWith('.html')) pages.push(full);
  }
};
try {
  walk(htmlRoot);
} catch {
  console.error(`check-csp: no built HTML under ${relative(root, htmlRoot)} - run npm run build first.`);
  process.exit(1);
}

/** Script types the browser runs. Everything else (application/json, application/ld+json) is data, not code. */
const runs = (type) => {
  const value = (type ?? '').trim().toLowerCase();
  return value === '' || value === 'module' || value === 'text/javascript' || value === 'application/javascript';
};

let inlineScripts = 0;
let inlineHandlers = 0;

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const name = relative(htmlRoot, page);

  for (const tag of html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? []) {
    const open = tag.slice(0, tag.indexOf('>') + 1);
    if (/\bsrc\s*=/i.test(open)) continue;
    const type = /\btype\s*=\s*"([^"]*)"/i.exec(open)?.[1];
    if (!runs(type)) continue;
    const body = tag.slice(open.length, tag.lastIndexOf('</script>'));
    inlineScripts += 1;
    const hash = hashOf(body);
    if (!scripts.includes(`'${hash}'`)) {
      problems.push(`${name}: inline <script> (${body.length} chars) has no hash in script-src. Add '${hash}' to the Content-Security-Policy in vercel.json, or move the script into a file.`);
    }
  }

  for (const tag of html.match(/<[a-z][^>]*>/gi) ?? []) {
    for (const [, attribute, value] of tag.matchAll(/\s(on[a-z]+)\s*=\s*"([^"]*)"/gi)) {
      inlineHandlers += 1;
      const hash = hashOf(value);
      if (!handlerSources.includes("'unsafe-hashes'") || !handlerSources.includes(`'${hash}'`)) {
        problems.push(`${name}: <${tag.slice(1, 40)}…> carries ${attribute}="${value}", which script-src-attr does not name. Add 'unsafe-hashes' '${hash}' to script-src-attr in vercel.json, or remove the handler.`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`check-csp: the policy in vercel.json does not match the build (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`check-csp: ${pages.length} pages, ${inlineScripts} inline scripts and ${inlineHandlers} inline handlers, all named by the policy.`);
