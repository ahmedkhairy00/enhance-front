#!/usr/bin/env node
/**
 * Writes the neutral shell the server hands to every route it does not have a file for.
 *
 * The build prerenders the platform's own front page into index.html. Vercel rewrites every extension-less path to
 * index.html, so a workspace address such as /s/beta-realty was served the platform's marketing page and painted it
 * for about a second before the tenant's own page replaced it: our brand on a customer's address, and a hero that
 * swapped for the stored one on the root. The shell is the client-rendered document with an empty app root: it
 * carries no page's words, so the first paint belongs to nobody and the real page paints once its data is in.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const out = join('dist', 'web', 'browser');
const csr = join(out, 'index.csr.html');
const shell = join(out, 'shell.html');

if (!existsSync(csr)) {
  console.error('write-shell: dist/web/browser/index.csr.html is missing, so there is no neutral shell to write');
  process.exit(1);
}
copyFileSync(csr, shell);
console.log('write-shell: shell.html written from index.csr.html');
