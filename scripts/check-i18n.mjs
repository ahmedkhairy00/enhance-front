#!/usr/bin/env node
/**
 * Fails the build when the five dictionaries disagree.
 *
 * A key added to two languages and forgotten in the other three passes every other check, because each `t()` call
 * carries its own English fallback: the gap does not break anything, it just shows an untranslated sentence to a
 * customer. That is what happened on 15 December, when a console guard fix shipped its one new key in English and
 * Arabic and the other three languages were corrected a day later. This is the check that would have caught it in
 * the build that introduced it.
 *
 * What it enforces, in the order it reports them:
 *   - every file is valid JSON, and every dictionary is flat (a key is a dotted name, not a nested object);
 *   - no key appears twice in one file, because a duplicate is silently resolved by whichever copy comes last;
 *   - every key in any language exists in all five.
 *
 * There is no allowlist, because there is nothing to allow today: all five files carry the same 1567 keys. A key that
 * genuinely belongs to one language only would be a product decision, and the place to record it is a list in this
 * file with a reason beside each entry - not a silent exception. Adding one without that reason is how a check stops
 * being a check.
 *
 * It reads the JSON files directly rather than through the build. The dictionaries are copied into the bundle
 * verbatim (angular.json lists src/assets as an asset glob), so the file this reads is byte for byte the file that
 * ships; and a gate that runs in `prebuild` cannot depend on a build having happened.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join('src', 'assets', 'i18n');

/** The strictest reader we can use: it reports a duplicate key, which JSON.parse silently swallows. */
function parseStrict(text, file) {
  let i = 0;
  const duplicates = [];
  const fail = (message) => {
    const line = text.slice(0, i).split('\n').length;
    throw new Error(`${file}:${line}: ${message}`);
  };
  const ws = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const string = () => {
    if (text[i] !== '"') fail('expected a string');
    const start = i++;
    while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    if (i >= text.length) fail('unterminated string');
    i++;
    return JSON.parse(text.slice(start, i));
  };
  const value = (path) => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      const out = {};
      if (text[i] === '}') { i++; return out; }
      for (;;) {
        ws();
        const key = string();
        ws();
        if (text[i] !== ':') fail(`expected ":" after ${key}`);
        i++;
        const v = value(path ? `${path}.${key}` : key);
        if (Object.prototype.hasOwnProperty.call(out, key)) duplicates.push(path ? `${path}.${key}` : key);
        out[key] = v;
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return out; }
        fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++; ws();
      const out = [];
      if (text[i] === ']') { i++; return out; }
      for (;;) {
        out.push(value(path));
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return out; }
        fail('expected "," or "]"');
      }
    }
    if (c === '"') return string();
    const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i));
    if (!m) fail('unexpected character');
    i += m[0].length;
    return JSON.parse(m[0]);
  };
  const root = value('');
  ws();
  if (i < text.length) fail('trailing content after the dictionary');
  return { root, duplicates };
}

const files = readdirSync(DIR).filter(name => name.endsWith('.json')).sort();
const problems = [];
const byLanguage = new Map();

for (const file of files) {
  const code = file.replace(/\.json$/, '');
  let parsed;
  try {
    parsed = parseStrict(readFileSync(join(DIR, file), 'utf8'), file);
  } catch (error) {
    problems.push(error.message);
    continue;
  }
  for (const duplicate of parsed.duplicates) problems.push(`${file}: "${duplicate}" appears twice`);
  const nested = Object.entries(parsed.root).filter(([, v]) => v && typeof v === 'object');
  for (const [key] of nested) problems.push(`${file}: "${key}" is an object, and these dictionaries are flat`);
  byLanguage.set(code, new Set(Object.keys(parsed.root).filter(k => typeof parsed.root[k] === 'string')));
}

// Every key in any language must be in all of them. Reported per language, with the key names, because a count tells
// the person fixing it nothing they can act on.
const everyKey = new Set();
for (const keys of byLanguage.values()) for (const key of keys) everyKey.add(key);
const sortedKeys = [...everyKey].sort();
const missingByLanguage = new Map();
for (const [code, keys] of byLanguage) {
  const missing = sortedKeys.filter(key => !keys.has(key));
  if (missing.length) missingByLanguage.set(code, missing);
}

if (missingByLanguage.size || problems.length) {
  console.error('i18n: FAILED. The dictionaries do not carry the same keys.');
  for (const [code, missing] of [...missingByLanguage].sort()) {
    console.error(`  ${code}.json is missing ${missing.length} ${missing.length === 1 ? 'key' : 'keys'}:`);
    for (const key of missing) console.error(`    ${key}`);
  }
  for (const problem of problems) console.error(`  ${problem}`);
  console.error('');
  console.error(`Each language must carry every key: ${files.length} dictionaries, ${sortedKeys.length} keys.`);
  process.exit(1);
}

console.log(`i18n: ok, ${files.length} dictionaries, ${sortedKeys.length} keys each, no duplicates`);
