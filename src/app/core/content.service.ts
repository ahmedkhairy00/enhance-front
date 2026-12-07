import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { LanguageService } from './language.service';
import { Section, SiteContent, SitePage } from './models';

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
      const content = await firstValueFrom(
        this.api.get<SiteContent>('/api/content/site', { lang: this.language.current() })
      );
      this.site.set(content);
      this.language.languages.set(content.languages);
    } catch (error) {
      this.error.set('Content is unavailable right now.');
      console.error('content load failed', error);
    } finally {
      this.loading.set(false);
    }
  }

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
