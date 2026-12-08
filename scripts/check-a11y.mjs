#!/usr/bin/env node
/**
 * Static accessibility checks for WCAG 2.2 AA basics that a build can catch:
 * images need alt text, icon-only controls need an accessible name, raw inputs need a label,
 * the document needs a language, and interactive elements must not be plain divs with a click handler.
 * Run: npm run check:a11y
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const problems = [];

const walk = dir => {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.html')) out.push(full);
  }
  return out;
};

for (const file of walk(path.join(root, 'src/app'))) {
  const relative = path.relative(root, file);
  const source = fs.readFileSync(file, 'utf8');
  const lines = source.split('\n');

  lines.forEach((line, index) => {
    const where = `${relative}:${index + 1}`;
    // A control wrapped by a <label> in the lines just above is labelled by it.
    const wrapped = lines.slice(Math.max(0, index - 4), index).some(l => l.includes('<label'));
    if (/<img\b(?![^>]*(?:alt|\[alt\])=)/.test(line)) problems.push(`${where} image without alt text`);
    if (/<button\b[^>]*>\s*<[^>]+>\s*<\/button>/.test(line) && !/aria-label|title=/.test(line))
      problems.push(`${where} icon-only button without an accessible name`);
    if (/<input\b/.test(line) && !wrapped && !/type="hidden"|aria-label|aria-labelledby|\bid=|\[id\]|\[attr\.id\]/.test(line))
      problems.push(`${where} input without an id, label or aria-label`);
    if (/<div\b[^>]*\(click\)/.test(line)) problems.push(`${where} click handler on a div instead of a button`);
    if (/tabindex="[1-9]/.test(line)) problems.push(`${where} positive tabindex breaks the natural focus order`);
    if (/outline:\s*none/.test(line)) problems.push(`${where} removes the focus outline`);
  });

  if (/role="alert"/.test(source) === false && /errorFor\(|field__error/.test(source) && relative.includes('shared/nx-field')) {
    problems.push(`${relative} shows field errors without role="alert"`);
  }
}

const index = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
if (!/<html[^>]*lang=/.test(index)) problems.push('src/index.html: the document has no lang attribute');

const styles = fs.readFileSync(path.join(root, 'src/styles.scss'), 'utf8');
if (!/:focus-visible/.test(styles)) problems.push('src/styles.scss: no global :focus-visible style');

if (problems.length) {
  console.error(`a11y: ${problems.length} issue(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('a11y: ok on the static checks');
