#!/usr/bin/env node
/**
 * Fails the build when a check exists that nothing runs and nothing lists.
 *
 * The contracts check sat in prebuild for weeks printing "skipped" and exiting 0, and eleven other checks were in
 * no build and no document at all, so a sweep could read as green while most of it had never run. This makes that
 * impossible: every scripts/check-*.mjs file has to be named either in package.json or in .workflow/WORKFLOW.md,
 * where each one says what it needs and what it proves.
 *
 * Run: npm run check:gates
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const workflowPath = path.join(root, '.workflow', 'WORKFLOW.md');
const workflow = fs.existsSync(workflowPath) ? fs.readFileSync(workflowPath, 'utf8') : '';
const scripts = Object.values(pkg.scripts ?? {}).join('\n');

const gates = fs.readdirSync(here).filter(f => /^check-.*\.mjs$/.test(f)).sort();
const orphans = gates.filter(f => !scripts.includes(f) && !workflow.includes(f));

if (orphans.length) {
  console.error(`check:gates - ${orphans.length} check(s) exist that nothing runs and nothing lists:`);
  for (const f of orphans) console.error(`  - scripts/${f}`);
  console.error('Name each one in package.json or in .workflow/WORKFLOW.md, with what it needs and what it proves.');
  process.exit(1);
}
console.log(`check:gates: ok, ${gates.length} checks, every one named in package.json or .workflow/WORKFLOW.md`);
