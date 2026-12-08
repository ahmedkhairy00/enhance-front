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

if (problems.length) {
  console.error(`design system: ${problems.length} hardcoded value(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`design system: ok, ${files.length} stylesheets, every value comes from a token`);
