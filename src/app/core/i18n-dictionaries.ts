import { InjectionToken } from '@angular/core';

/**
 * The dictionaries the site ships, read from the repository at build time.
 *
 * The browser fetches `/assets/i18n/<lang>.json` over HTTP, and that is right for the browser. The prerender is not
 * a browser: it runs in node with no page to resolve a relative address against, so the same fetch answers nothing
 * there and every `t()` falls back to the English text written beside its key. A prerender that asks for Arabic and
 * gets English fallbacks writes a document that looks translated to a script and reads as English to a person, which
 * is worse than not translating it at all. So the build reads the files themselves.
 *
 * Provided by the server config and by nothing else, the same way the page snapshots are: the browser build carries
 * none of them.
 */
export type Dictionaries = Readonly<Record<string, Readonly<Record<string, string>>>>;

export const I18N_DICTIONARIES = new InjectionToken<Dictionaries | null>('shipped dictionaries (build only)');

/**
 * The language this prerender pass is writing, from `PRERENDER_LANG`.
 *
 * Without it the app has nothing to go on during a prerender: there is no stored preference and no `navigator`, so
 * `LanguageService.initialCode` answers the site's default and every pass renders English. Null in the browser.
 */
export const PRERENDER_LANGUAGE = new InjectionToken<string | null>('prerender language (build only)');

/** Every language the site ships a dictionary for, in the order the picker offers them. */
export const SHIPPED_LANGUAGES = ['en', 'ar', 'es', 'de', 'fr'] as const;

/** Where the dictionary files live, relative to the project root. The build runs from the project root. */
export const I18N_DIR = 'src/assets/i18n';
