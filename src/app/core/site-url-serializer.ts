import { Injectable } from '@angular/core';
import { DefaultUrlSerializer, UrlTree } from '@angular/router';
import { setSiteSlug, siteSlug, slugFromPath } from './site-context';

/**
 * Keeps every link inside the workspace's own address. A visitor who arrives at /s/beta-realty is looking at beta's
 * site: the address is taken off the path before the router matches it, and put back on every link the router
 * writes, so clicking through the menu, a property or a project stays on beta's site instead of dropping to the
 * default one. The admin and the register page belong to the platform, not to a workspace, so they are left alone.
 */
@Injectable({ providedIn: 'root' })
export class SiteUrlSerializer extends DefaultUrlSerializer {
  override parse(url: string): UrlTree {
    const slug = slugFromPath(url);
    if (!slug) return super.parse(url);
    setSiteSlug(slug);
    return super.parse(url.replace(/^\/s\/[^/?#]+/, '') || '/');
  }

  override serialize(tree: UrlTree): string {
    const url = super.serialize(tree);
    const slug = siteSlug();
    if (!slug || url.startsWith('/s/') || url.startsWith('/admin') || url.startsWith('/signup')) return url;
    return `/s/${slug}${url === '/' ? '' : url}`;
  }
}
