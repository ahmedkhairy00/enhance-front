import { Component, HostListener, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../nx-button/nx-button';
import { NxBrand } from '../nx-brand/nx-brand';
import { ThemeService } from '../../core/theme.service';
import { AuthService } from '../../core/auth.service';
import { siteSlug } from '../../core/site-context';

@Component({
  selector: 'nx-header',
  imports: [RouterLink, RouterLinkActive, NgTemplateOutlet, NxButton, NxBrand],
  template: `
    <header class="header" [class.header--open]="open()" [class.header--over]="over()">
      <!-- The language picker, the theme switch and the desk link are defined once and placed either in the
           header row (desktop) or inside the opened menu (phone), so a narrow header stays one line. -->
      <!-- The language picker and the theme switch belong to both rows. The staff link does not: on the public
           site the loud slot belongs to the thing a visitor came to do, and the desk link lives in the phone
           menu and the footer instead. -->
      <ng-template #locale>
        <label class="sr-only" for="language">{{ t('nav.language', 'Language') }}</label>
        <select id="language" class="lang" [value]="language.current()" (change)="changeLanguage($event)">
          @for (lang of language.languages(); track lang.code) {
            <option [value]="lang.code" [selected]="lang.code === language.current()">{{ lang.nativeName }}</option>
          }
        </select>
        <button class="theme-toggle" type="button" (click)="theme.toggle()" [attr.aria-pressed]="theme.theme() === 'light'">
          {{ theme.theme() === 'light' ? t('nav.dark', '') : t('nav.light', '') }}
        </button>
      </ng-template>

      <ng-template #desk>
        @if (auth.isAuthenticated()) {
          <a class="header__cta" routerLink="/sales">{{ t('nav.desk', '') }}</a>
        } @else {
          <a class="header__cta" routerLink="/admin/login">{{ t('nav.admin', '') }}</a>
        }
      </ng-template>

      <div class="container header__inner">
        <a class="brand" routerLink="/" [attr.aria-label]="brandName()">
          <nx-brand [size]="30" />
          <span class="brand__name" dir="auto">{{ brandName() }}</span>
        </a>

        @if (collapsed() && !minimal()) {
          <button class="menu-toggle" type="button" [attr.aria-expanded]="open()" aria-controls="primary-nav" (click)="open.set(!open())">
            <span class="sr-only">{{ t('nav.menu', 'Menu') }}</span>
            <span aria-hidden="true">{{ open() ? '✕' : '☰' }}</span>
          </button>
        }

        <nav id="primary-nav" class="nav" [class.nav--open]="open()" [class.nav--hidden]="minimal()">
          @for (item of navigation(); track item.id) {
            <a class="nav__link" [routerLink]="item.url" routerLinkActive="nav__link--active" (click)="open.set(false)">{{ item.label }}</a>
          }
          @if (narrow()) {
            <div class="nav__actions">
              @if (!workspaceSite()) {
                <a class="header__cta" routerLink="/signup" (click)="open.set(false)">{{ t('nav.freeTrial', 'Free trial') }}</a>
              }
              <ng-container [ngTemplateOutlet]="locale" />
              <ng-container [ngTemplateOutlet]="desk" />
            </div>
          }
        </nav>

        @if (!narrow() || minimal()) {
          <div class="header__actions">
            @if (!minimal() && !workspaceSite()) {
              <a class="header__cta header__trial" routerLink="/signup">{{ t('nav.freeTrial', 'Free trial') }}</a>
            }
            <ng-container [ngTemplateOutlet]="locale" />
            @if (!minimal()) {
              <a class="header__book" routerLink="/contact">
                <nx-button>{{ t('nav.bookViewing', '') }}</nx-button>
              </a>
            }
          </div>
        }
      </div>
    </header>
  `,
  styleUrl: './nx-header.scss'
})
export class NxHeader {
  /**
   * A page whose whole job is one form keeps the brand and the language picker and nothing else: a menu and a
   * second call to action above the form are louder than the thing the visitor came to do.
   */
  readonly minimal = input(false);

  readonly content = inject(ContentService);
  readonly language = inject(LanguageService);
  readonly open = signal(false);
  readonly theme = inject(ThemeService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /**
   * The header floats over the photograph on the home page while the page is still at its top, the way the
   * reference lays it out, and takes its solid band back as soon as the page moves.
   */
  private readonly home = signal(true);
  private readonly atTop = signal(true);
  readonly over = computed(() => this.home() && this.atTop() && !this.open());

  @HostListener('window:scroll')
  onScroll(): void { this.atTop.set((window.scrollY || 0) < 40); }

  /** Phone widths get the one-line header: brand and menu button, everything else inside the menu. */
  readonly narrow = signal(false);
  /** A laptop row that cannot hold the menu and a customer's own name side by side keeps the name and puts the
   *  menu behind the button. The pickers and the booking button stay in the row. */
  readonly collapsed = signal(false);
  private query?: MediaQueryList;
  private wide?: MediaQueryList;

  constructor() {
    this.home.set(this.router.url === '/' || this.router.url.startsWith('/?'));
    this.onSite.set(siteSlug() !== null);
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.home.set(event.urlAfterRedirects === '/');
        this.onSite.set(siteSlug() !== null);
      }
    });
    if (typeof window === 'undefined' || !window.matchMedia) return;
    this.query = window.matchMedia('(max-width: 1023px)');
    this.narrow.set(this.query.matches);
    this.query.addEventListener('change', event => {
      this.narrow.set(event.matches);
      if (!event.matches) this.open.set(false);
    });
    this.wide = window.matchMedia('(max-width: 1279px)');
    this.collapsed.set(this.wide.matches);
    this.wide.addEventListener('change', event => {
      this.collapsed.set(event.matches);
      if (!event.matches) this.open.set(false);
    });
  }

  @HostListener('document:keydown.escape')
  closeMenu(): void { this.open.set(false); }

  /** The free trial belongs to our own marketing site. On a customer's site it is our advertisement inside their
   *  navigation, pointing their buyers at our signup, so it stays at the root and nowhere else. */
  private readonly onSite = signal(false);
  readonly workspaceSite = computed(() => this.onSite());

  readonly brandName = computed(() => this.content.settings('brand.name', 'Enhance'));
  /**
   * The site's own menu. One row never renders on a workspace site: the platform's "What we offer" page, which sells
   * the software to a brokerage. A buyer reading a brokerage's site is not the customer for it, so the item is
   * dropped here rather than waiting on a seed change, and it comes back the day there is a page for the buyer.
   */
  readonly navigation = computed(() => {
    const items = this.content.navigation();
    return this.onSite() ? items.filter(item => item.url !== '/offering') : items;
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  changeLanguage(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    void this.language.use(code).then(() => this.content.load());
  }
}
