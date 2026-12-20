#!/usr/bin/env node
// The front validates forms with rules the API publishes at /api/meta/validation. Until that answer arrives - offline,
// or a proxy that eats the request - it falls back to the copy in src/app/core/validation.service.ts. A copy that has
// drifted offers a person a value the server refuses, so this gate compares the copy against the server's own source
// and fails the build when they differ.
//
// validators.ts keeps a second copy of the per-field limits, used by the pure validate() function the forms call, so
// it is compared too: a limit that lives in two frontend files drifts twice as fast.
// The rules are read from the backend source (API_ROOT, the same variable check-contracts.mjs uses) rather than from a
// running API, so the gate runs on a laptop with no server and cannot pass by accident against a stale response.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const apiRoot = process.env.API_ROOT || resolve('..', 'enhance-backend');
const ruleSetPath = resolve(apiRoot, 'Domain/Validation/RuleSet.cs');
const enumsPath = resolve(apiRoot, 'Domain/Enums.cs');
const servicePath = resolve('src/app/core/validation.service.ts');

const fail = (message) => { console.error(`validation parity: ${message}`); process.exit(1); };

let ruleSet, enums, service;
try {
  ruleSet = readFileSync(ruleSetPath, 'utf8');
  enums = readFileSync(enumsPath, 'utf8');
  service = readFileSync(servicePath, 'utf8');
} catch (error) {
  // Vercel has no backend checkout beside the frontend, so the comparison cannot run there. Skipped loudly rather
  // than silently: this gate, like the contracts one, only bites once CI checks out both repositories (step 2).
  if (process.env.VERCEL === '1' || process.env.SKIP_VALIDATION === '1') {
    console.log('validation parity: skipped - no backend checkout here (Vercel, or SKIP_VALIDATION=1)');
    process.exit(0);
  }
  // Refusing rather than passing: a gate that reports success because it could not find the backend is worse than none.
  fail(`NOT RUN - ${error.message}. Set API_ROOT to the backend repository, or SKIP_VALIDATION=1 to skip it on purpose.`);
}

const verbatim = (name) => {
  const match = ruleSet.match(new RegExp(`${name}\\s*=\\s*@"([^"]*)"`));
  if (!match) fail(`RuleSet has no verbatim constant ${name}`);
  return match[1];
};
const number = (name) => {
  const match = ruleSet.match(new RegExp(`const\\s+decimal\\s+${name}\\s*=\\s*([0-9_]+)`)) ??
                ruleSet.match(new RegExp(`const\\s+int\\s+${name}\\s*=\\s*([0-9_]+)`));
  if (!match) fail(`RuleSet has no numeric constant ${name}`);
  return Number(match[1].replaceAll('_', ''));
};
const stringArray = (name) => {
  const match = ruleSet.match(new RegExp(`${name}\\s*=\\s*\\[([^\\]]*)\\]`));
  if (!match) fail(`RuleSet has no string array ${name}`);
  return [...match[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
};
const enumNames = (name) => {
  const match = enums.match(new RegExp(`enum\\s+${name}\\s*\\{([^}]*)\\}`));
  if (!match) fail(`Enums.cs has no enum ${name}`);
  return match[1].split(',').map((part) => part.split('=')[0].trim()).filter(Boolean)
    .map((word) => word[0].toLowerCase() + word.slice(1));
};

// The fallback literal, evaluated as data. It is a plain object of strings and numbers.
const start = service.indexOf('const FALLBACK: ValidationRules = {');
if (start < 0) fail('validation.service.ts has no FALLBACK');
const body = service.slice(service.indexOf('{', start));
let depth = 0, end = -1;
for (let i = 0; i < body.length; i++) {
  if (body[i] === '{') depth++;
  else if (body[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
if (end < 0) fail('the FALLBACK literal does not close');
// eslint-disable-next-line no-new-func
const fallback = new Function(`return (${body.slice(0, end)});`)();

const expected = {
  patterns: { email: verbatim('EmailPattern'), phone: verbatim('PhonePattern'), slug: verbatim('SlugPattern') },
  lengths: {
    name: { min: number('NameMin'), max: number('NameMax') },
    email: { max: number('EmailMax') },
    message: { max: number('MessageMax') },
    password: { min: number('PasswordMin'), max: number('PasswordMax') }
  },
  ranges: { budget: { min: number('BudgetMin'), max: number('BudgetMax') }, pageSize: { max: number('PageSizeMax') } },
  allowed: {
    languages: stringArray('Languages'),
    roles: stringArray('Roles'),
    audiences: enumNames('AudienceKind'),
    leadStatuses: enumNames('LeadStatus')
  }
};

// The pure validator's own limits, read from validators.ts.
const validatorSource = readFileSync(resolve('src/app/core/validators.ts'), 'utf8');
const limitOf = (kind) => {
  const match = validatorSource.match(new RegExp(`${kind}:\\s*\\{\\s*min:\\s*([0-9]+),\\s*max:\\s*([0-9]+)\\s*\\}`));
  if (!match) fail(`validators.ts has no LIMITS entry for ${kind}`);
  return { min: Number(match[1]), max: Number(match[2]) };
};

const differences = [];
const walk = (want, have, path) => {
  if (Array.isArray(want) || Array.isArray(have)) {
    const server = want ?? [], frontend = have ?? [];
    const missing = server.filter((value) => !frontend.includes(value));
    const extra = frontend.filter((value) => !server.includes(value));
    if (missing.length || extra.length) {
      const parts = [];
      if (extra.length) parts.push(`the fallback offers ${JSON.stringify(extra)} which the server does not accept`);
      if (missing.length) parts.push(`the server accepts ${JSON.stringify(missing)} which the fallback does not offer`);
      differences.push(`${path}: ${parts.join('; ')}`);
    }
    return;
  }
  if (want && typeof want === 'object') {
    for (const key of Object.keys(want)) walk(want[key], have?.[key], `${path}.${key}`);
    return;
  }
  if (want !== have) differences.push(`${path}: server ${JSON.stringify(want)} vs frontend ${JSON.stringify(have)}`);
};
walk(expected, fallback, 'rules');

// Only the limits the server states as numbers can be compared; phone and slug are decided by patterns there.
const limitPairs = [
  ['name', 'lengths.name'],
  ['email', 'lengths.email'],
  ['password', 'lengths.password']
];
for (const [kind, key] of limitPairs) {
  const client = limitOf(kind);
  const server = key.split('.').reduce((value, part) => value?.[part], expected);
  if (server?.min !== undefined && client.min !== server.min)
    differences.push(`validators.ts ${kind}.min: server ${server.min} vs frontend ${client.min}`);
  if (server?.max !== undefined && client.max !== server.max)
    differences.push(`validators.ts ${kind}.max: server ${server.max} vs frontend ${client.max}`);
}

if (differences.length) {
  console.error('validation parity: the frontend fallback has drifted from the server rules');
  for (const line of differences) console.error(`  ${line}`);
  process.exit(1);
}
console.log('validation parity: the fallback matches RuleSet and the enums it derives from');
