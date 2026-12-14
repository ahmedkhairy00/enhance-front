#!/usr/bin/env node
/**
 * Runs every browser check against a running stack, in order, and stops at the first red one.
 *
 * These twelve need a live API and SPA, so they cannot sit in prebuild: they need a stack, a database and seeded
 * accounts. That is why they used to run only when somebody remembered. This gives them one entry point with a
 * name, so "it needs the API" stops being the reason nobody ran it.
 *
 * Usage: npm run check:all                     against http://localhost:4200 and http://localhost:5080
 *        WEB_URL=... API_URL=... npm run check:all
 */
import { spawn } from 'node:child_process';

const web = process.env.WEB_URL ?? 'http://localhost:4200';
const api = process.env.API_URL ?? 'http://localhost:5080';

const checks = [
  ['a11y', 'scripts/audit-a11y.mjs', [web, api]],
  // check-keyboard takes the tab count as its second argument, not the API, so it is passed the web URL only and
  // keeps its own default of 25 tabs. Passing the API there once produced "0 focus stops", which reads as a pass.
  ['keyboard', 'scripts/check-keyboard.mjs', [web]],
  ['errors', 'scripts/check-errors.mjs', [web, api]],
  ['console', 'scripts/check-console.mjs', [web, api]],
  ['forms', 'scripts/e2e-forms.mjs', [web, api]],
  // Creates a workspace and removes it again, so it is local only: it refuses a non-local URL unless an
  // operator is named, which keeps a schedule from leaving workspaces behind on a real host.
  ['signup', 'scripts/check-signup.mjs', [web, api]],
  ['content', 'scripts/check-content.mjs', [web, api]],
  ['media', 'scripts/check-media.mjs', [web, api]],
  ['viewing', 'scripts/check-viewing.mjs', [web, api]],
  ['deleted-records', 'scripts/check-deleted-records.mjs', [web, api]],
  ['assistant', 'scripts/check-assistant.mjs', [web]],
  ['properties-admin', 'scripts/check-properties-admin.mjs', [web, api]],
  ['privileges-redesign', 'scripts/check-privileges-redesign.mjs', [web, api]],
  ['privileges-switch', 'scripts/check-privileges-switch.mjs', [web, api]],
];

const results = [];
for (const [name, file, args] of checks) {
  const started = Date.now();
  const code = await new Promise(resolve => {
    const child = spawn(process.execPath, [file, ...args], { stdio: 'inherit' });
    child.on('exit', resolve);
    child.on('error', () => resolve(1));
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  results.push({ name, code, seconds });
  console.log(`check:all - ${name}: ${code === 0 ? 'pass' : 'FAIL'} in ${seconds}s`);
  if (code !== 0) break;
}

console.log('\ncheck:all summary');
for (const r of results) console.log(`  ${r.code === 0 ? 'pass' : 'FAIL'}  ${r.name.padEnd(20)} ${r.seconds}s`);
const ran = new Set(results.map(r => r.name));
const skipped = checks.map(c => c[0]).filter(n => !ran.has(n));
if (skipped.length) console.log(`  not run: ${skipped.join(', ')}`);
process.exit(results.every(r => r.code === 0) && !skipped.length ? 0 : 1);
