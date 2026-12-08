#!/usr/bin/env node
/**
 * Writes public/runtime-config.js from the environment, so the deployed bundle knows which API to call.
 * API_BASE_URL wins; without it the local development API is assumed. Runs before every build.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'public', 'runtime-config.js');
const api = (process.env.API_BASE_URL || 'http://localhost:5080').replace(/\/$/, '');

if (!/^https?:\/\//.test(api)) {
  console.error(`API_BASE_URL must be an absolute http(s) URL, got: ${api}`);
  process.exit(1);
}

mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, `// Written at build time from API_BASE_URL.\nwindow.__ENHANCE_CONFIG__ = { apiBaseUrl: ${JSON.stringify(api)} };\n`);
console.log(`runtime config: apiBaseUrl = ${api}`);
