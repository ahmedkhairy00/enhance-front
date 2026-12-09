import { CanMatchFn } from '@angular/router';
import { siteSlug } from './site-context';

/**
 * The root address is the platform's own page, and a workspace's site answers at /s/<slug>. The serializer takes the
 * slug off the path before the router matches it, so both arrive as the empty path: this tells them apart by asking
 * whether the address named a workspace.
 */
export const onWorkspaceSite: CanMatchFn = () => siteSlug() !== null;

/** The platform's own pages, which a workspace address must never reach. */
export const onPlatformSite: CanMatchFn = () => siteSlug() === null;
