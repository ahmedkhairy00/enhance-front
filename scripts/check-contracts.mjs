#!/usr/bin/env node
/**
 * Fails the build when the frontend and the backend disagree: a route the frontend calls that the
 * server does not expose, a model whose fields differ from the server's record, or an accepted
 * enum value that the server does not actually store. Run: npm run check:contracts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..');
const apiRoot = process.env.API_ROOT || path.resolve(webRoot, '..', 'enhance-backend');
const problems = [];

const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const walk = (dir, ext) => {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!['bin', 'obj', 'node_modules', '.git', 'dist'].includes(entry.name)) out.push(...walk(full, ext)); }
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
};

// This gate compares the frontend against the backend source, so it needs a backend checkout. It used to print a
// line and exit 0 when there was none, which made a build without a backend read as a green contracts check.
// Now it fails, and the one place that legitimately has no backend is Vercel, where the front deploys alone: there
// it says loudly that the check did not run, so nobody reads that build as proof of anything.
if (!fs.existsSync(apiRoot)) {
  const noBackendHere = Boolean(process.env.VERCEL) || process.env.SKIP_CONTRACTS === '1';
  const message = `contracts: NOT RUN - no backend checkout at ${apiRoot}. Set API_ROOT to the backend repository.`;
  if (noBackendHere) {
    console.log(`${message} This host deploys the frontend alone (VERCEL/SKIP_CONTRACTS set), so the check is skipped by choice, not passed.`);
    process.exit(0);
  }
  console.error(message);
  console.error('Refusing to report a contracts check that never ran. Set API_ROOT, or SKIP_CONTRACTS=1 to skip it on purpose.');
  process.exit(1);
}

// ---------- routes ----------
const routeKey = (method, template) =>
  `${method.toUpperCase()} ${template.replace(/\{[^}]*\}/g, '{}').replace(/\/$/, '')}`;

const serverRoutes = new Set();
for (const file of walk(apiRoot, '.cs')) {
  const source = fs.readFileSync(file, 'utf8');
  const groups = {};
  for (const m of source.matchAll(/var\s+(\w+)\s*=\s*(\w+)\.MapGroup\("([^"]*)"\)/g)) groups[m[1]] = m[3];
  for (const m of source.matchAll(/(\w+)\.Map(Get|Post|Put|Patch|Delete)\("([^"]*)"/g)) {
    const [, variable, method, suffix] = m;
    // Every endpoint family is mounted under the /api group, whether it is registered on `api`
    // directly or inside an extension that receives the group builder.
    const prefix = variable === 'api' || variable === 'app' ? '' : groups[variable] ?? '';
    const template = `/api${prefix}${suffix}`.replace(/\/+/g, '/');
    serverRoutes.add(routeKey(method, template));
  }
}

const clientRoutes = new Map();
for (const file of walk(path.join(webRoot, 'src'), '.ts')) {
  const source = fs.readFileSync(file, 'utf8');
  const re = /api\.(get|post|put|patch|delete|upload)(?:<[^>]*>)?\(\s*[`'"]([^`'"]+)[`'"]/g;
  for (const m of source.matchAll(re)) {
    const method = m[1] === 'upload' ? 'post' : m[1];
    const template = m[2].replace(/\$\{[^}]*\}/g, '{}');
    clientRoutes.set(routeKey(method, template), path.relative(webRoot, file));
  }
}

for (const [route, file] of clientRoutes) {
  if (!serverRoutes.has(route)) problems.push(`route: frontend calls ${route} (${file}) but the server does not expose it`);
}

// ---------- models ----------
// A comment inside a record's parameter list is not a field. Strip comments first: the field splitter below reads
// every comma, so the word after a comma in a comment ("... advertises one, when it ...") used to arrive as a field
// name and fail the build over a field the server never declared.
const stripComments = source => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const parseRecords = source => {
  const records = new Map();
  for (const m of stripComments(source).matchAll(/record\s+(\w+)\s*\(([^)]*)\)/g)) {
    const fields = [];
    let depth = 0, current = '';
    for (const ch of m[2]) {
      if (ch === '<') depth++;
      else if (ch === '>') depth--;
      else if (ch === ',' && depth === 0) { fields.push(current); current = ''; }
      else current += ch;
    }
    if (current.trim()) fields.push(current);
    const names = fields
      // A comment inside the record is not a field: "// ... advertises ..." was being read as one called advertises.
      .filter(f => !f.trim().startsWith('//'))
      .map(f => f.split('=')[0].trim().split(/\s+/).pop()?.replace(/^@/, ''))
      .filter(Boolean)
      .map(n => n[0].toLowerCase() + n.slice(1));
    records.set(m[1], names);
  }
  return records;
};

const serverRecords = new Map();
for (const file of walk(apiRoot, '.cs')) {
  for (const [name, fields] of parseRecords(fs.readFileSync(file, 'utf8'))) serverRecords.set(name, fields);
}
const baseName = n => n.replace(/(Dto|Request|Response)$/, '').toLowerCase();

const models = stripComments(read(webRoot, 'src/app/core/models.ts'));
const interfaces = new Map();
for (const m of models.matchAll(/export interface\s+(\w+)\s*\{([^}]*)\}/g)) {
  const fields = m[2].split(';').filter(l => l.includes(':')).map(l => l.split(/\??:/)[0].trim()).filter(Boolean);
  interfaces.set(m[1], fields);
}

for (const [name, fields] of interfaces) {
  const candidates = [...serverRecords.entries()].filter(([serverName]) => baseName(serverName) === baseName(name));
  if (!candidates.length) continue;
  const [, serverFields] = candidates.sort((a, b) => a[0].length - b[0].length)[0];
  const missing = serverFields.filter(f => !fields.includes(f));
  const extra = fields.filter(f => !serverFields.includes(f));
  if (missing.length) problems.push(`model: ${name} is missing server field(s) ${missing.join(', ')}`);
  if (extra.length) problems.push(`model: ${name} has field(s) the server does not send: ${extra.join(', ')}`);
}

// ---------- enums ----------
const enumFile = read(apiRoot, 'Domain/Enums.cs');
const serverEnums = new Map();
for (const m of enumFile.matchAll(/enum\s+(\w+)\s*\{([^}]*)\}/g)) {
  const values = m[2].split(',').map(v => v.split('=')[0].trim()).filter(Boolean)
    .map(v => v[0].toLowerCase() + v.slice(1));
  serverEnums.set(m[1], values);
}
const ruleSet = read(apiRoot, 'Domain/Validation/RuleSet.cs');
for (const m of ruleSet.matchAll(/string\[\]\s+(\w+)\s*=\s*\[([^\]]*)\]/g)) {
  const values = [...m[2].matchAll(/"([^"]+)"/g)].map(v => v[1]);
  for (const [enumName, enumValues] of serverEnums) {
    const overlap = values.filter(v => enumValues.includes(v)).length;
    if (overlap === 0) continue;
    const stray = values.filter(v => !enumValues.includes(v));
    if (stray.length) problems.push(`enum: ${m[1]} accepts ${stray.join(', ')} which ${enumName} does not store`);
  }
}

// ---------- error shape ----------
// A rejected request must look the same to both sides: { errors: { field: [messages] } }.
const serverErrors = read(apiRoot, 'Common/FieldErrors.cs');
if (!serverErrors.includes('Results.ValidationProblem')) {
  problems.push('error shape: FieldErrors.Problem no longer returns a validation problem with an errors dictionary');
}
const clientErrors = read(webRoot, 'src/app/core/validation.service.ts');
if (!clientErrors.includes('errors?: Record<string, string[]>')) {
  problems.push('error shape: the frontend no longer reads { errors: { field: [..] } } from a rejected request');
}

// ---------- report ----------
if (problems.length) {
  console.error(`contracts: ${problems.length} mismatch(es)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`contracts: ok, ${serverRoutes.size} server routes, ${clientRoutes.size} called by the frontend, ${interfaces.size} models checked`);
