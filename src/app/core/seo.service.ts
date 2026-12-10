import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { LanguageService } from './language.service';

export interface PageSeo {
  /** The page's own title, already in the visitor's language. */
  title: string;
  description: string;
  /** The route without the language, such as "/" or "/contact". */
  path: string;
  /** Absolute site origin, so canonical and hreflang are full URLs and not paths. */
  origin: string;
  /**
   * The address of this page in each language, when those addresses actually exist. Omitted means the app serves
   * every language at one address, and then there is nothing to declare: a hreflang pointing at a URL that renders
   * a different language is worse than no hreflang at all.
   */
  alternates?: { code: string; url: string }[];
  /** Structured data for this page, matching what it actually shows. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

/**
 * What a search engine reads about a page: the title, the description, the address it should be indexed under, the
 * languages it exists in, and the structured data that describes it.
 *
 * Every page sets its own rather than inheriting one static line from index.html, because a site whose pages all
 * carry the same title is a site a search engine has to guess about. Setting these in the app means the values come
 * from the same content the page renders; prerendering is what puts them in the HTML a crawler receives without
 * running JavaScript.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly language = inject(LanguageService);

  apply(seo: PageSeo): void {
    const head = this.document.head;
    const current = this.language.current();
    const canonical = `${seo.origin}${seo.path}`;

    this.document.title = seo.title;
    this.setMeta('name', 'description', seo.description);
    this.setLink('canonical', canonical);

    for (const alternate of seo.alternates ?? []) {
      this.setLink('alternate', alternate.url, alternate.code);
    }
    const fallback = (seo.alternates ?? []).find(alternate => alternate.code === 'en') ?? (seo.alternates ?? [])[0];
    if (fallback) this.setLink('alternate', fallback.url, 'x-default');

    // Open Graph and the card a link shows in a chat app: the same title and description the page carries.
    this.setMeta('property', 'og:title', seo.title);
    this.setMeta('property', 'og:description', seo.description);
    this.setMeta('property', 'og:url', canonical);
    this.setMeta('property', 'og:type', 'website');
    this.setMeta('property', 'og:locale', current);
    this.setMeta('name', 'twitter:card', 'summary_large_image');
    this.setMeta('name', 'twitter:title', seo.title);
    this.setMeta('name', 'twitter:description', seo.description);

    this.setJsonLd(seo.jsonLd);
  }

  private setMeta(attribute: 'name' | 'property', key: string, content: string): void {
    let tag = this.document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
    if (!tag) {
      tag = this.document.createElement('meta');
      tag.setAttribute(attribute, key);
      this.document.head.appendChild(tag);
    }
    tag.setAttribute('content', content);
  }

  /** A link, keyed by rel and hreflang, so setting the same page twice replaces rather than duplicates. */
  private setLink(rel: string, href: string, hreflang?: string): void {
    const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`;
    let tag = this.document.head.querySelector<HTMLLinkElement>(selector);
    if (!tag) {
      tag = this.document.createElement('link');
      tag.rel = rel;
      if (hreflang) tag.hreflang = hreflang;
      this.document.head.appendChild(tag);
    }
    tag.href = href;
  }

  private setJsonLd(jsonLd: PageSeo['jsonLd']): void {
    const existing = this.document.getElementById('page-json-ld');
    if (existing) existing.remove();
    if (!jsonLd) return;
    const script = this.document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'page-json-ld';
    script.textContent = JSON.stringify(jsonLd);
    this.document.head.appendChild(script);
  }
}
