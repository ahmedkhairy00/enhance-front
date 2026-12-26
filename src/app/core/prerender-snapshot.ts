import { InjectionToken } from '@angular/core';
import type { PublicPage } from './platform-page.models';

/**
 * One language's copy of the platform page, saved from the API by `npm run snapshot:page`.
 *
 * The build reads it instead of the API. That is the whole point: the build machine that shipped the designed page
 * on 17 December could not reach the API at all - three attempts of thirty seconds, classified transport-failure -
 * while the API answered everybody else. A snapshot is the one thing that makes the prerender's output depend on
 * the repository rather than on the build host's egress.
 */
export interface PageSnapshot {
  /** The language this copy was read in. */
  lang: string;
  /** The exact address it was read from, so a snapshot taken against a local API is visible as one. */
  source: string;
  /** When it was read. Inside the file, because a checkout gives every file the same modification time. */
  fetchedAt: string;
  page: PublicPage;
}

/** Every committed snapshot, by language. Absent means "no snapshot for this language", never "read the API later". */
export type PageSnapshots = Readonly<Record<string, PageSnapshot>>;

/**
 * The snapshots, provided by the server config and by nothing else, so the browser build carries none of them.
 * The page asks for it optionally: in a browser there is no such provider and the answer is null, which is right,
 * because a browser reads the live page rather than a file committed weeks ago.
 */
export const PAGE_SNAPSHOTS = new InjectionToken<PageSnapshots | null>('platform page snapshots (build only)');

/** Where the snapshot files live, relative to the project root. The build runs from the project root. */
export const SNAPSHOT_DIR = 'src/app/core/prerender-snapshot';

/**
 * How old a snapshot was when a build used it, in hours. Null when the file carries no readable date, which is a
 * snapshot somebody edited by hand and is worth saying out loud rather than treating as fresh.
 */
export function snapshotAgeHours(snapshot: PageSnapshot, now: number = Date.now()): number | null {
  const at = Date.parse(snapshot.fetchedAt);
  if (!Number.isFinite(at)) return null;
  return Math.round(((now - at) / 3_600_000) * 10) / 10;
}

/** The age in the words a build log wants: hours while that is readable, days once it stops being. */
export function describeAge(hours: number | null): string {
  if (hours === null) return 'an unreadable date';
  if (hours < 1) return `${Math.round(hours * 60)} minutes`;
  if (hours < 48) return `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}
