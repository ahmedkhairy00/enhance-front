#!/usr/bin/env node
/**
 * Writes the neutral shell the server hands to every route it does not have a file for.
 *
 * The build prerenders the platform's own front page into index.html. Vercel rewrites every extension-less path to
 * index.html, so a workspace address such as /s/beta-realty was served the platform's marketing page and painted it
 * for about a second before the tenant's own page replaced it: our brand on a customer's address, and a hero that
 * swapped for the stored one on the root. The shell is the client-rendered document with an empty app root: it
 * carries no page's words, so the first paint belongs to nobody and the real page paints once its data is in.
 *
 * An empty root is also a document with nothing to paint, which the reader spent 1.2-2.7s looking at on a desktop
 * connection and 10.5-11.9s looking at on slow 3G. So the shell is written with the page's shape in it - src/
 * boot-skeleton.html: no words, no logo, no console frame - and the app takes that shape away when it renders. The
 * shape is added here rather than carried in index.html on purpose: the prerendered public pages are complete
 * documents that paint their own words, and they should not download a skeleton they never show.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join('dist', 'web', 'browser');
const csr = join(out, 'index.csr.html');
const shell = join(out, 'shell.html');

if (!existsSync(csr)) {
  console.error('write-shell: dist/web/browser/index.csr.html is missing, so there is no neutral shell to write');
  process.exit(1);
}

const fragment = readFileSync(join('src', 'boot-skeleton.html'), 'utf8');
const [style, markup] = fragment.split('<!-- boot-skeleton:markup -->');
if (!style || !markup) {
  console.error('write-shell: src/boot-skeleton.html has no boot-skeleton:markup marker, so the shell would paint nothing');
  process.exit(1);
}

const html = readFileSync(csr, 'utf8')
  .replace('</head>', `${style}</head>`)
  .replace('<app-root>', `<app-root>${markup}`);
writeFileSync(shell, html);

// The shell is the only thing a client-rendered address paints before its bundle runs, and what it paints is the
// skeleton written into it. A build that quietly stopped carrying one would go back to the blank band without
// failing anything, which is how the blank band survived as long as it did.
if (!readFileSync(shell, 'utf8').includes('data-boot-skeleton')) {
  console.error('write-shell: shell.html carries no boot skeleton, so a client-rendered address would paint nothing until the bundle runs');
  process.exit(1);
}

console.log('write-shell: shell.html written from index.csr.html, with the boot skeleton');
