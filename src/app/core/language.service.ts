import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Language } from './models';

const STORAGE_KEY = 'enhance.lang';
const FALLBACK: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English', isRtl: false, isDefault: true },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', isRtl: true, isDefault: false }
];

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  readonly languages = signal<Language[]>(FALLBACK);
  readonly current = signal<string>(this.initialCode());
  readonly isRtl = computed(() => this.languages().find(l => l.code === this.current())?.isRtl ?? false);
  readonly strings = signal<Record<string, string>>({});
  private readonly dictionaries = new Map<string, Record<string, string>>();

  async initialise(): Promise<void> {
    try {
      const languages = await firstValueFrom(this.api.get<Language[]>('/api/content/languages'));
      if (languages.length) this.languages.set(languages);
    } catch {
      this.languages.set(FALLBACK);
    }
    await this.use(this.current());
  }

  async use(code: string): Promise<void> {
    this.current.set(code);
    const strings = await this.load(code);
    this.strings.set(strings);
    localStorage.setItem(STORAGE_KEY, code);
    const html = this.document.documentElement;
    const rtl = this.languages().find(l => l.code === code)?.isRtl ?? false;
    html.setAttribute('lang', code);
    html.setAttribute('dir', rtl ? 'rtl' : 'ltr');
  }

  t(key: string, fallback?: string): string {
    return this.strings()[key] ?? fallback ?? key;
  }

  private async load(code: string): Promise<Record<string, string>> {
    const cached = this.dictionaries.get(code);
    if (cached) return cached;

    const read = async (lang: string): Promise<Record<string, string>> => {
      try {
        return await firstValueFrom(this.http.get<Record<string, string>>(`/assets/i18n/${lang}.json`));
      } catch {
        return {};
      }
    };

    const base = await read('en');
    const target = code === 'en' ? base : await read(code);
    const merged = { ...base, ...target };
    this.dictionaries.set(code, merged);
    return merged;
  }

  private initialCode(): string {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
    const browser = navigator.language?.split('-')[0] ?? 'en';
    return ['ar', 'en', 'es', 'de', 'fr'].includes(browser) ? browser : 'en';
  }
}
