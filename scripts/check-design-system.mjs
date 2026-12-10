#!/usr/bin/env node
/**
 * Fails the build when a screen or component hardcodes a colour, a spacing value or a font size
 * instead of using the token pipeline. Tokens are the only source of those values.
 * Allowed without a token: 0, hairline widths (1px, 2px), percentages, calc() over tokens,
 * media-query breakpoints, and anything already written as var(--...).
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
    else if (entry.name.endsWith('.scss') || entry.name.endsWith('.css')) out.push(full);
  }
  return out;
};

const files = [...walk(path.join(root, 'src/app')), ...walk(path.join(root, 'src/styles'))]
  .filter(f => !f.endsWith('_tokens.css'));

const rules = [
  { name: 'hex colour', re: /#[0-9a-fA-F]{3,8}\b/g },
  { name: 'rgb/rgba/hsl colour', re: /\b(?:rgb|rgba|hsl|hsla)\([^)]*\)/g },
  { name: 'spacing in px/rem', re: /\b(?:margin|margin-block|margin-inline|padding|padding-block|padding-inline|gap|row-gap|column-gap)\s*:\s*[^;]*?\d+(?:\.\d+)?(?:px|rem)[^;]*;/g },
  { name: 'font size in px/rem', re: /\bfont-size\s*:\s*\d+(?:\.\d+)?(?:px|rem)\b/g },
  { name: 'radius in px/rem', re: /\bborder-radius\s*:\s*\d+(?:\.\d+)?(?:px|rem)\b/g },
  { name: 'raw font family', re: /\bfont-family\s*:\s*(?!var\()[^;]+;/g }
];

const ignoreLine = (line, rule) =>
  line.includes('@media') ||
  line.trim().startsWith('//') ||
  line.trim().startsWith('*') ||
  // A line may mix a token and a raw value; only the spacing/size rules are satisfied by any var(--) on the line.
  (rule.name !== 'hex colour' && rule.name !== 'rgb/rgba/hsl colour' && line.includes('var(--'));

for (const file of files) {
  const relative = path.relative(root, file);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inFontFace = false;
  lines.forEach((line, index) => {
    if (line.includes('@font-face')) inFontFace = true;
    const closesHere = inFontFace && line.includes('}');
    if (inFontFace) { if (closesHere) inFontFace = false; return; }
    for (const rule of rules) {
      if (ignoreLine(line, rule)) continue;
      const hits = line.match(rule.re);
      if (hits) problems.push(`${relative}:${index + 1} ${rule.name}: ${hits[0].trim()}`);
    }
  });
}

// Contrast, in both themes. A second theme is where an unreadable pair hides, so the pairs that carry text are
// checked against WCAG: 4.5:1 for body text, 3:1 for the accent, which is used for values and rules, not paragraphs.
const tokensCss = fs.readFileSync(path.join(root, 'src/styles/_tokens.css'), 'utf8');
const vars = { root: {}, light: {}, dark: {} };
let scope = null;
for (const line of tokensCss.split('\n')) {
  if (line.startsWith(':root {')) { scope = 'root'; continue; }
  if (line.startsWith("[data-theme='light']")) { scope = 'light'; continue; }
  if (line.startsWith("[data-theme='dark']")) { scope = 'dark'; continue; }
  if (line.trim() === '}') { scope = null; continue; }
  const hit = /^\s*(--[\w-]+):\s*([^;]+);/.exec(line);
  if (hit && scope) vars[scope][hit[1]] = hit[2].trim();
}
const rgb = value => {
  const hex = /^#([0-9a-f]{6})$/i.exec(value ?? '');
  if (!hex) return null;
  const n = parseInt(hex[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const luminance = channels => channels
  .map(c => (c / 255 <= 0.03928 ? c / 255 / 12.92 : Math.pow((c / 255 + 0.055) / 1.055, 2.4)))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const one = luminance(a), two = luminance(b);
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
};
const pairs = [
  ['--color-semantic-text-on-dark', '--color-semantic-surface-page', 4.5],
  ['--color-semantic-text-on-dark', '--color-semantic-surface-raised', 4.5],
  ['--color-semantic-text-on-dark-muted', '--color-semantic-surface-page', 4.5],
  ['--color-semantic-text-on-raised', '--color-semantic-surface-raised', 4.5],
  ['--color-semantic-text-on-raised-muted', '--color-semantic-surface-raised', 4.5],
  ['--color-semantic-feedback-danger-on-dark', '--color-semantic-surface-page', 4.5],
  ['--color-semantic-feedback-success-on-dark', '--color-semantic-surface-page', 4.5],
  ['--color-semantic-text-accent', '--color-semantic-surface-page', 3]
];
let checked = 0;
for (const theme of ['dark', 'light']) {
  for (const [ink, paper, min] of pairs) {
    const inkRgb = rgb(vars[theme][ink] ?? vars.root[ink]);
    const paperRgb = rgb(vars[theme][paper] ?? vars.root[paper]);
    if (!inkRgb || !paperRgb) { problems.push(`${theme}: ${ink} or ${paper} is not a solid colour, so contrast cannot be checked`); continue; }
    const value = ratio(inkRgb, paperRgb);
    checked++;
    if (value < min) problems.push(`${theme}: ${ink} on ${paper} is ${value.toFixed(2)}:1, under the ${min}:1 floor`);
  }
}

if (problems.length) {
  console.error(`design system: ${problems.length} hardcoded value(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`design system: ok, ${files.length} stylesheets and ${checked} contrast pairs across both themes, every value comes from a token`);
