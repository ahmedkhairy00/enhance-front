import { Injectable, signal } from '@angular/core';
import { readStored, writeStored } from './browser';

export type ThemeName = 'dark' | 'light';
const KEY = 'enhance.theme';

/** Dark is the brand default. Light is a full theme, not a filter: the tokens carry both. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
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
    document.documentElement.setAttribute('data-theme', theme);
  }

  private initial(): ThemeName {
    const stored = readStored(KEY);
    return stored === 'light' ? 'light' : 'dark';
  }
}
