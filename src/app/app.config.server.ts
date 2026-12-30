import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering } from '@angular/platform-server';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { appConfig } from './app.config';
import { PAGE_SNAPSHOTS, PageSnapshot, PageSnapshots, SNAPSHOT_DIR } from './core/prerender-snapshot';
import { Dictionaries, I18N_DICTIONARIES, I18N_DIR, PRERENDER_LANGUAGE, SHIPPED_LANGUAGES } from './core/i18n-dictionaries';

/**
 * The page the API served when `npm run snapshot:page` last ran, read from the committed files.
 *
 * The prerender used to ask the API for this page, and on the machine that builds the deployed site it could not
 * reach the API at all: three attempts of thirty seconds, then the designed page, which is what a crawler kept until
 * somebody noticed. Reading a committed file removes that dependency, and it is also the honest shape: the page is
 * the operator's words, not a live feed, and a build should produce the same HTML from the same commit.
 *
 * A directory that is missing, empty or unreadable is not an error here. It means no snapshot was ever taken, and the
 * page falls back to what it did before: ask the API, and if that fails, ship the designed page and say so in
 * /prerender-status.json. The build must not stop because a file it can live without is not there.
 */
function readSnapshots(): PageSnapshots | null {
  const dir = `${process.cwd()}/${SNAPSHOT_DIR}`;
  if (!existsSync(dir)) {
    console.warn(`prerender: no snapshot directory at ${dir}. The build will ask the API for the page, and ship the designed page if that fails.`);
    return null;
  }
  const snapshots: Record<string, PageSnapshot> = {};
  for (const name of readdirSync(dir)) {
    // One file per language, named for the language, so adding a language to the site does not need a code change.
    const match = /^platform-page\.([a-z]{2}(?:-[a-z]{2})?)\.json$/.exec(name);
    if (!match) continue;
    try {
      const parsed = JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) as PageSnapshot;
      if (Array.isArray(parsed?.page?.sections) && parsed.page.sections.length) snapshots[match[1]] = parsed;
      else console.warn(`prerender: ${name} carries no sections, so it is ignored and the build behaves as if it were absent.`);
    } catch (error) {
      console.warn(`prerender: ${name} could not be read (${(error as Error)?.message ?? error}), so it is ignored.`);
    }
  }
  if (!Object.keys(snapshots).length) {
    console.warn(`prerender: ${dir} holds no readable snapshot. The build will ask the API for the page.`);
    return null;
  }
  return snapshots;
}

/**
 * The dictionaries the site ships, read from disk rather than fetched.
 *
 * The browser resolves `/assets/i18n/ar.json` against its own address. The prerender has no such address, so the same
 * request answers nothing and every key falls back to the English text beside it - a document that reads as English
 * while carrying an Arabic `lang` and `dir`. Reading the committed files is the only way this pass can be honest.
 *
 * A language with no readable dictionary is not a warning here. A prerender that was asked for Arabic and could not
 * read Arabic must stop, because the page it would write is the exact failure this work exists to remove.
 */
function readDictionaries(): Dictionaries {
  const dir = `${process.cwd()}/${I18N_DIR}`;
  if (!existsSync(dir)) {
    throw new Error(`prerender: no dictionary directory at ${dir}. Every prerendered language would fall back to English.`);
  }
  const dictionaries: Record<string, Record<string, string>> = {};
  for (const name of readdirSync(dir)) {
    const match = /^([a-z]{2}(?:-[a-z]{2})?)\.json$/.exec(name);
    if (!match) continue;
    try {
      const parsed = JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) as Record<string, unknown>;
      const strings: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed)) if (typeof value === 'string') strings[key] = value;
      dictionaries[match[1]] = strings;
    } catch (error) {
      throw new Error(`prerender: ${dir}/${name} could not be read (${(error as Error)?.message ?? error}). A prerender in that language would ship English words under a foreign lang attribute.`);
    }
  }
  return dictionaries;
}

/**
 * Which language this pass writes, and whether the site can actually write it.
 *
 * Absent means the default pass, which is English and is what the build has always done. A value the site does not
 * ship, or a language with no readable dictionary, stops the build here rather than at the page it would have written.
 */
function readPrerenderLanguage(dictionaries: Dictionaries): string | null {
  // The app's own typings give `process` nothing but cwd(), which is all the snapshot reader needed. The build reads
  // the environment through a cast rather than widening that shim: the browser bundle has no `process` at all, and
  // this file is only ever compiled for the server.
  const env = (process as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const asked = (env['PRERENDER_LANG'] ?? '').trim();
  if (!asked) return null;
  if (!(SHIPPED_LANGUAGES as readonly string[]).includes(asked)) {
    throw new Error(`prerender: PRERENDER_LANG is "${asked}", which the site does not ship. Shipped: ${SHIPPED_LANGUAGES.join(', ')}.`);
  }
  const dictionary = dictionaries[asked];
  if (!dictionary || !Object.keys(dictionary).length) {
    throw new Error(`prerender: PRERENDER_LANG is "${asked}" but ${I18N_DIR}/${asked}.json is missing or holds no strings. Writing this pass would ship English words under lang="${asked}".`);
  }
  return asked;
}

const dictionaries = readDictionaries();
const prerenderLanguage = readPrerenderLanguage(dictionaries);

/**
 * What the app gets when it runs on the server, at build time. Everything else is the same config the browser uses,
 * so the HTML the prerender writes is produced by the same components and the same content the visitor would get.
 * The one addition is the snapshot above, which exists only here: the browser reads the live page, not a file that
 * was committed weeks ago.
 */
export const config: ApplicationConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideServerRendering(),
    { provide: PAGE_SNAPSHOTS, useValue: readSnapshots() },
    { provide: I18N_DICTIONARIES, useValue: dictionaries },
    { provide: PRERENDER_LANGUAGE, useValue: prerenderLanguage }
  ]
});
