import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering } from '@angular/platform-server';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { appConfig } from './app.config';
import { PAGE_SNAPSHOTS, PageSnapshot, PageSnapshots, SNAPSHOT_DIR } from './core/prerender-snapshot';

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
 * What the app gets when it runs on the server, at build time. Everything else is the same config the browser uses,
 * so the HTML the prerender writes is produced by the same components and the same content the visitor would get.
 * The one addition is the snapshot above, which exists only here: the browser reads the live page, not a file that
 * was committed weeks ago.
 */
export const config: ApplicationConfig = mergeApplicationConfig(appConfig, {
  providers: [provideServerRendering(), { provide: PAGE_SNAPSHOTS, useValue: readSnapshots() }]
});
