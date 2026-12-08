import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../nx-button/nx-button';
import { NxBrand } from '../nx-brand/nx-brand';
import { ThemeService } from '../../core/theme.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'nx-header',
  imports: [RouterLink, RouterLinkActive, NxButton, NxBrand],
  template: `
    <header class="header">
      <div class="container header__inner">
        <a class="brand" routerLink="/" [attr.aria-label]="brandName()">
          <nx-brand [size]="30" />
          <span class="brand__name">{{ brandName() }}</span>
        </a>

        <button class="menu-toggle" type="button" [attr.aria-expanded]="open()" aria-controls="primary-nav" (click)="open.set(!open())">
          <span class="sr-only">{{ t('nav.menu', 'Menu') }}</span>
          <span aria-hidden="true">{{ open() ? '✕' : '☰' }}</span>
        </button>

        <nav id="primary-nav" class="nav" [class.nav--open]="open()">
          @for (item of navigation(); track item.id) {
            <a class="nav__link" [routerLink]="item.url" routerLinkActive="nav__link--active" (click)="open.set(false)">{{ item.label }}</a>
          }
        </nav>

        <div class="header__actions">
          <label class="sr-only" for="language">{{ t('nav.language', 'Language') }}</label>
          <select id="language" class="lang" [value]="language.current()" (change)="changeLanguage($event)">
            @for (lang of language.languages(); track lang.code) {
              <option [value]="lang.code" [selected]="lang.code === language.current()">{{ lang.nativeName }}</option>
            }
          </select>
          <button class="theme-toggle" type="button" (click)="theme.toggle()" [attr.aria-pressed]="theme.theme() === 'light'">
            {{ theme.theme() === 'light' ? t('nav.dark', 'Dark') : t('nav.light', 'Light') }}
          </button>
          @if (auth.isAuthenticated()) {
            <a class="header__cta" routerLink="/sales">{{ t('nav.desk', 'Sales desk') }}</a>
          } @else {
            <a class="header__cta" routerLink="/admin/login">{{ t('nav.admin', 'Admin') }}</a>
          }
        </div>
      </div>
    </header>
  `,
  styleUrl: './nx-header.scss'
})
export class NxHeader {
  readonly content = inject(ContentService);
  readonly language = inject(LanguageService);
  readonly open = signal(false);
  readonly theme = inject(ThemeService);
  readonly auth = inject(AuthService);

  readonly brandName = computed(() => this.content.settings('brand.name', 'Enhance'));
  readonly navigation = computed(() => this.content.navigation());

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  changeLanguage(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    void this.language.use(code).then(() => this.content.load());
  }
}
