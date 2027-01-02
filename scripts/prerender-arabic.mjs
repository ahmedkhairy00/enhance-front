#!/usr/bin/env node
/**
 * Writes the public pages a second time, in Arabic, at their own addresses.
 *
 * The build prerenders four routes in one language - the site's default - so an Arabic reader and an Arabic crawler
 * both got an English document: html lang="en" dir="ltr" with the language menu as the only Arabic on it, and the
 * Arabic words arrived only after the bundle ran. Measured on the deployed site: 1,851 Latin characters against 7
 * Arabic ones, and Arabic painting 3.5x slower than English in the same build because it waits for the app.
 *
 * A second prerender pass with PRERENDER_LANG=ar writes the same four routes in Arabic. This script runs that pass,
 * moves its documents to /ar/<route>/, puts the English documents back where they were, and links the two with
 * hreflang alternates so a crawler can tell the two readings of one page apart.
 *
 * It fails the build rather than shipping a document that says lang="ar" and holds English words.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const out = join('dist', 'web', 'browser');
const routes = readFileSync(join('src', 'prerender-routes.txt'), 'utf8')
  .split('\n').map(l => l.trim()).filter(Boolean);

/** Where a route's document lives in dist, and where its Arabic reading goes. */
const docFor = route => join(out, route === '/' ? 'index.html' : `${route.replace(/^\//, '')}/index.html`);
const arabicFor = route => join(out, 'ar', route === '/' ? 'index.html' : `${route.replace(/^\//, '')}/index.html`);

const english = new Map();
for (const route of routes) {
  const file = docFor(route);
  if (!existsSync(file)) {
    console.error(`prerender-arabic: ${route} has no prerendered document at ${file}, so there is nothing to translate`);
    process.exit(1);
  }
  english.set(route, readFileSync(file, 'utf8'));
}

// The Arabic pass. PRERENDER_LANG is read by app.config.server, which refuses a language the site does not ship.
console.log('prerender-arabic: building the Arabic pass');
execFileSync('npx', ['ng', 'build'], { stdio: 'inherit', env: { ...process.env, PRERENDER_LANG: 'ar' } });

const arabic = new Map();
for (const route of routes) {
  const file = docFor(route);
  const html = readFileSync(file, 'utf8');
  const words = (html.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (html.match(/[A-Za-z]/g) ?? []).length;
  // A document that says it is Arabic and holds English words is worse than no Arabic document: it is a lie a
  // crawler indexes. The bar is crude on purpose - the language menu alone is 7 Arabic characters.
  // The bar is the page's own chrome, not its content: the operator's Arabic is theirs and can be as mixed as their
  // own writing is. What the build owes is an Arabic document - the frame, the nav and the headings it owns - and a
  // page whose only Arabic is the language menu is the failure this check exists to catch.
  if (words < 400) {
    console.error(`prerender-arabic: ${route} came back with ${words} Arabic characters against ${latin} Latin ones, so the Arabic pass did not translate it`);
    process.exit(1);
  }
  if (!/lang="ar"/.test(html) || !/dir="rtl"/.test(html)) {
    console.error(`prerender-arabic: ${route} is not marked lang="ar" dir="rtl"`);
    process.exit(1);
  }
  arabic.set(route, html);
}

// Put the English documents back, then write the Arabic ones at their own addresses.
for (const route of routes) writeFileSync(docFor(route), english.get(route));
for (const route of routes) {
  const target = arabicFor(route);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, arabic.get(route));
}

// Alternates, so the two readings of one page are one page to a crawler rather than two pages competing.
const linksFor = (route, self) => {
  const en = `https://enhance-front.vercel.app${route}`;
  const ar = `https://enhance-front.vercel.app/ar${route === '/' ? '/' : route}`;
  return [
    `<link rel="alternate" hreflang="en" href="${en}">`,
    `<link rel="alternate" hreflang="ar" href="${ar}">`,
    `<link rel="alternate" hreflang="x-default" href="${en}">`
  ].join('');
};
for (const route of routes) {
  for (const [file, self] of [[docFor(route), 'en'], [arabicFor(route), 'ar']]) {
    const html = readFileSync(file, 'utf8');
    if (html.includes('hreflang="ar"')) continue;
    writeFileSync(file, html.replace('</head>', `${linksFor(route, self)}</head>`));
  }
}

console.log(`prerender-arabic: ${routes.length} routes written in Arabic under /ar/, English documents restored, hreflang alternates linked`);
