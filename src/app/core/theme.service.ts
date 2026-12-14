import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { readStored, writeStored } from './browser';

export type ThemeName = 'dark' | 'light';
const KEY = 'enhance.theme';

/** Dark is the brand default. Light is a full theme, not a filter: the tokens carry both. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  /**
   * The document comes from Angular rather than the global one. Prerendering has no global `document`, and reading
   * it here threw during the server render: every public page that carries the theme switch rendered empty HTML
   * and the browser painted it afterwards.
   */
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<ThemeName>(this.initial());

  constructor() {
    this.apply(this.theme());
  }

  set(theme: ThemeName): void {
    this.theme.set(theme);
    writeStored(KEY, theme);
    this.apply(theme);
  }

  toggle(): void {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }

  private apply(theme: ThemeName): void {
    this.document.documentElement?.setAttribute('data-theme', theme);
  }

  private initial(): ThemeName {
    const stored = readStored(KEY);
    return stored === 'light' ? 'light' : 'dark';
  }
}
