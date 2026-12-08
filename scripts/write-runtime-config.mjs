#!/usr/bin/env node
/**
 * Writes public/runtime-config.js from the environment, so the deployed bundle knows which API to call.
 * API_BASE_URL wins; a Vercel build without it falls back to the production API, and any other build
 * assumes the local development API. Runs before every build.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'public', 'runtime-config.js');
const PRODUCTION_API = 'https://enahnce.runasp.net';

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
