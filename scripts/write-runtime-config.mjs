#!/usr/bin/env node
/**
 * Writes public/runtime-config.js from the environment, so the deployed bundle knows which API to call.
 * API_BASE_URL wins; a Vercel build without it falls back to the production API, and any other build
 * assumes the local development API. Runs before every build.
 */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'public', 'runtime-config.js');
const PRODUCTION_API = 'https://enahnce.runasp.net';

// The prerender reads the same address from src/app/core/api.config.ts. When the two disagreed the build shipped
// empty HTML for every prerendered route and the browser filled it in afterwards, so the check below fails the
// build rather than letting that happen again silently.
{
  const cfg = readFileSync(join(here, '..', 'src', 'app', 'core', 'api.config.ts'), 'utf8');
  const declared = /PRODUCTION_API\s*=\s*'([^']+)'/.exec(cfg);
  if (!declared || declared[1] !== PRODUCTION_API) {
    console.error(`write-runtime-config: api.config.ts declares ${declared ? declared[1] : 'no PRODUCTION_API'}, this script writes ${PRODUCTION_API}`);
    process.exit(1);
  }
}

// The dashboard once held "enhance.runasp.net", one letter short of "enahnce.runasp.net". That host does not
// exist, so every API call from the deployed site died at DNS while the page itself still rendered.
const KNOWN_BAD_HOSTS = ['https://enhance.runasp.net', 'http://enhance.runasp.net'];

const fallback = process.env.VERCEL ? PRODUCTION_API : 'http://localhost:5080';
let api = (process.env.API_BASE_URL || fallback).replace(/\/$/, '');

if (KNOWN_BAD_HOSTS.includes(api.toLowerCase())) {
  console.warn(`runtime config: API_BASE_URL is the known-bad host ${api}; using ${PRODUCTION_API} instead.`);
  api = PRODUCTION_API;
}

if (!/^https?:\/\//.test(api)) {
  console.error(`API_BASE_URL must be an absolute http(s) URL, got: ${api}`);
  process.exit(1);
}

mkdirSync(dirname(file), { recursive: true });
// A deployed site lets the API resolve the tenant from its host; a local build names the workspace its own
// seeded database carries, because localhost tells the API nothing.
const tenant = process.env.TENANT_SLUG || (process.env.VERCEL ? '' : 'enhance');

writeFileSync(file, `// Written at build time from API_BASE_URL.\nwindow.__ENHANCE_CONFIG__ = { apiBaseUrl: ${JSON.stringify(api)}, tenant: ${JSON.stringify(tenant)} };\n`);
console.log(`runtime config: apiBaseUrl = ${api}`);
