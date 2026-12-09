/**
 * The workspace whose site is being read at /s/<slug>. A workspace created by signup has its own pages, menu and
 * brand in the database, but a deployment serves one address, so the address of a site is the only thing that says
 * which workspace a visitor is looking at. It is held here, outside Angular's dependency injection, because the
 * API client needs it on the very first anonymous request, before any component exists.
 */
let currentSlug: string | null = null;

export function siteSlug(): string | null { return currentSlug; }

export function setSiteSlug(slug: string | null): void { currentSlug = slug; }

/** Reads the slug out of a path: /s/beta-realty/properties -> beta-realty. Null for any path without one. */
export function slugFromPath(path: string): string | null {
  const match = /^\/s\/([^/?#]+)/.exec(path);
  return match ? decodeURIComponent(match[1]) : null;
}
