import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Language } from './models';
import { readStored, writeStored } from './browser';
import { I18N_DICTIONARIES, PRERENDER_LANGUAGE } from './i18n-dictionaries';

const STORAGE_KEY = 'enhance.lang';

/**
 * What the picker offers when the languages call fails. It carries all five languages the site ships, because a
 * two-entry fallback silently hides three of them from a visitor whenever the API hiccups: the dictionaries are
 * static assets, so they are there to be read whether or not the server answers.
 */
const FALLBACK: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English', isRtl: false, isDefault: true },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', isRtl: true, isDefault: false },
  { code: 'es', name: 'Spanish', nativeName: 'Español', isRtl: false, isDefault: false },
  { code: 'de', name: 'German', nativeName: 'Deutsch', isRtl: false, isDefault: false },
  { code: 'fr', name: 'French', nativeName: 'Français', isRtl: false, isDefault: false }
];

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  /**
   * The dictionaries the site ships, present only in the build. A browser has no provider for this and fetches the
   * files instead; the prerender has no address to fetch against and reads them here. Null in the browser, which is
   * the answer the page already handles.
   */
  private readonly shipped = inject(I18N_DICTIONARIES, { optional: true });

  /** The language this prerender pass writes, present only in the build. Null in the browser. */
  private readonly prerenderLanguage = inject(PRERENDER_LANGUAGE, { optional: true });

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
    this.strings.set({ ...strings, ...(this.overrides.get(code) ?? {}) });
    writeStored(STORAGE_KEY, code);
    const html = this.document.documentElement;
    const rtl = this.languages().find(l => l.code === code)?.isRtl ?? false;
    html.setAttribute('lang', code);
    html.setAttribute('dir', rtl ? 'rtl' : 'ltr');
  }

  /**
   * Wording the workspace has rewritten in the back office. It sits over the shipped dictionary for the
   * current language, so an edited label reaches every screen without a release.
   */
  private readonly overrides = new Map<string, Record<string, string>>();

  applyOverrides(strings: Record<string, string>): void {
    this.overrides.set(this.current(), strings);
    this.strings.set({ ...(this.strings()), ...strings });
  }

  t(key: string, fallback?: string): string {
    return this.strings()[key] ?? fallback ?? key;
  }

  /**
   * A counted phrase, in the form this language actually uses for that number. The words live in the dictionary under
   * the key plus the form name - one, two, few, many, other - and which form a number takes is the language's own
   * rule, asked of the browser rather than approximated with "add an s when it is not one": Arabic has a dual and a
   * separate form for three to ten and for eleven and above, and a phrase that ignores that reads as a translation.
   *
   * The number goes inside the phrase through {n}, because the languages do not agree on where it belongs: "1 property"
   * prints the number, "عقار واحد" does not need it at all, and "عقاران" cannot carry it.
   */
  plural(key: string, count: number, fallback: string): string {
    const locale = this.current() || 'en';
    let form = 'other';
    try {
      form = new Intl.PluralRules(locale).select(count);
    } catch {
      form = count === 1 ? 'one' : 'other';
    }
    const strings = this.strings();
    const text = strings[`${key}.${form}`] ?? strings[`${key}.other`] ?? strings[key] ?? fallback;
    return text.replace(/\{n\}/g, String(count));
  }

  private async load(code: string): Promise<Record<string, string>> {
    const cached = this.dictionaries.get(code);
    if (cached) return cached;

    const read = async (lang: string): Promise<Record<string, string>> => {
      // A prerender cannot fetch a relative address, and an empty dictionary there is not a smaller page but an
      // English page wearing another language's lang attribute. The build reads the files, so ask it first.
      const shipped = this.shipped?.[lang];
      if (shipped && Object.keys(shipped).length) return shipped;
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
    // A prerender pass is told which language it is writing. Without this the app has nothing to go on there - no
    // stored preference and no navigator - so every pass would render the default and the second one would be a
    // copy of the first with an Arabic lang attribute on it.
    if (typeof window === 'undefined' && this.prerenderLanguage) return this.prerenderLanguage;
    const stored = readStored(STORAGE_KEY);
    if (stored) return stored;
    const browser = (typeof navigator !== 'undefined' ? navigator.language : '')?.split('-')[0] ?? 'en';
    return ['ar', 'en', 'es', 'de', 'fr'].includes(browser) ? browser : 'en';
  }
}
