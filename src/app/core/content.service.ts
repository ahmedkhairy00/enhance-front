import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiService } from './api.service';
import { LanguageService } from './language.service';
import { NavItem, Section, SiteContent, SitePage } from './models';

@Injectable({ providedIn: 'root' })
export class ContentService {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly site = signal<SiteContent | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      // Bounded: an API that hangs must not leave the site on a loading line for ever. When the wait runs out
      // the page keeps the built-in content, which is a whole landing page rather than nothing.
      // Bounded, so an API that hangs never leaves a visitor on a loading line: eight seconds in the browser.
      // Prerendering is the other case. It runs once, on a machine that is usually the first caller in a while,
      // and the host idles the app - a cold start there can take tens of seconds. Eight seconds was never a
      // sensible ceiling for a build, and when it ran out the page was written to disk empty.
      const budget = typeof window === 'undefined' ? 45_000 : 8_000;
      const content = await firstValueFrom(
        this.api.get<SiteContent>('/api/content/site', { lang: this.language.current() }).pipe(timeout(budget))
      );
      this.site.set(content);
      this.language.languages.set(content.languages);
      this.language.applyOverrides(content.strings ?? {});
    } catch (error) {
      // A workspace that does not exist yet answers 404, and that is not a fault to put in front of a visitor:
      // site stays null and every screen renders its own built-in content instead.
      this.error.set('Content is unavailable right now.');
      console.warn('content load failed', error);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * The menu. A brand-new workspace has no content of its own yet, and a site whose header and footer carry no
   * links at all is a dead end, so the standard pages stand in until the workspace publishes its own menu.
   */
  readonly navigation = computed<NavItem[]>(() => {
    const own = this.site()?.navigation ?? [];
    if (!own.length) return ContentService.standingMenu.map(([url, key, label]) =>
      ({ id: `default-${key}`, label: this.language.t(key, label), url }));

    // A workspace with no pages yet has no translations of its own either, so the menu it gets from the API
    // is written in the default language. The visitor still reads it in the language they picked.
    if ((this.site()?.pages?.length ?? 0) > 0) return own;
    const labels = new Map(ContentService.standingMenu.map(([url, key, label]) => [url, { key, label }]));
    return own.map(item => {
      const known = labels.get(item.url);
      return known ? { ...item, label: this.language.t(known.key, item.label || known.label) } : item;
    });
  });

  private static readonly standingMenu: [string, string, string][] = [
    ['/', 'nav.home', 'Home'],
    ['/properties', 'nav.properties', 'Properties'],
    ['/projects', 'nav.projects', 'Projects'],
    ['/offering', 'nav.offering', 'What we offer'],
    ['/contact', 'nav.contact', 'Contact']
  ];

  page(slug: string): SitePage | null {
    return this.site()?.pages.find(page => page.slug === slug) ?? null;
  }

  settings(key: string, fallback = ''): string {
    return this.site()?.settings?.[key] ?? fallback;
  }

  section(slug: string, kind: string): Section | null {
    return this.page(slug)?.sections.find(section => section.kind === kind) ?? null;
  }
}
