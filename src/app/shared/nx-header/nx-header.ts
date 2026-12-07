import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../nx-button/nx-button';

@Component({
  selector: 'nx-header',
  imports: [RouterLink, RouterLinkActive, NxButton],
  template: `
    <header class="header">
      <div class="container header__inner">
        <a class="brand" routerLink="/" [attr.aria-label]="brandName()">
          <span class="brand__mark" aria-hidden="true"></span>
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
              <option [value]="lang.code">{{ lang.nativeName }}</option>
            }
          </select>
          <a class="header__cta" routerLink="/admin/login">{{ t('nav.admin', 'Admin') }}</a>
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

  readonly brandName = computed(() => this.content.settings('brand.name', 'Enhance'));
  readonly navigation = computed(() => this.content.site()?.navigation ?? []);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  changeLanguage(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    void this.language.use(code).then(() => this.content.load());
  }
}
