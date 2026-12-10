/**
 * The browser is not always there. The app is prerendered at build time, where there is no localStorage, no
 * window.matchMedia and no location to read, and a page that throws in that pass produces no HTML at all. These
 * helpers answer "nothing stored" and "no preference" instead, which is exactly what a first visit gets.
 */
export const inBrowser = (): boolean => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

export function readStored(key: string): string | null {
  try {
    return inBrowser() ? localStorage.getItem(key) : null;
  } catch {
    // A browser with storage blocked is a first visit, not a failure.
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    if (inBrowser()) localStorage.setItem(key, value);
  } catch {
    // Storage being unavailable must never break the page the visitor is reading.
  }
}

export function removeStored(key: string): void {
  try {
    if (inBrowser()) localStorage.removeItem(key);
  } catch {
    // As above.
  }
}

/**
 * Where the platform site is published. Prerendering has no address of its own, and a canonical, an og:url or a
 * sitemap entry that says "/" tells a search engine nothing, so the build uses this one.
 */
export const PUBLISHED_ORIGIN = 'https://enhance-front.vercel.app';

/** The address the page is being read at, or the published one while prerendering. */
export function currentOrigin(): string {
  return inBrowser() ? window.location.origin : PUBLISHED_ORIGIN;
}
