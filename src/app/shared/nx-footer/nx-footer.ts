import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { slugFromPath } from '../../core/site-context';

interface FooterLink { label: string; url: string; }

@Component({
  selector: 'nx-footer',
  imports: [RouterLink],
  template: `
    <footer class="footer">
      <div class="container footer__grid" [class.footer__grid--no-contact]="!hasContact()">
        <div class="footer__brand-block">
          <a class="footer__brand" routerLink="/" [attr.aria-label]="brandName()">
            <span class="footer__monogram" aria-hidden="true">{{ initial() }}</span>
            <span class="footer__wordmark">{{ brandName() }}</span>
          </a>
          <p class="footer__about">{{ about() }}</p>

          <p class="footer__heading">{{ t('footer.newsletter', 'Newsletter') }}</p>
          <form class="footer__newsletter" (submit)="subscribe($event)">
            <label class="sr-only" for="footer-email">{{ t('footer.email', 'Email address') }}</label>
            <input id="footer-email" class="footer__input" type="email" name="email" autocomplete="email"
              [placeholder]="t('footer.emailPlaceholder', 'your@email.com')" />
            <button class="footer__subscribe" type="submit">{{ t('footer.subscribe', 'Subscribe') }}</button>
          </form>

          @if (socials().length) {
            <div class="footer__social">
              @for (link of socials(); track link.label) {
                <a class="footer__social-link" [href]="link.url" [attr.aria-label]="link.label" target="_blank" rel="noopener noreferrer">
                  {{ link.label }}
                </a>
              }
            </div>
          }
        </div>

        <nav class="footer__column" [attr.aria-label]="t('footer.properties', 'Properties')">
          <p class="footer__heading">{{ t('footer.properties', 'Properties') }}</p>
          @for (item of propertyLinks(); track item.label) {
            <a class="footer__link" [routerLink]="item.url">{{ item.label }}</a>
          }
        </nav>

        <nav class="footer__column" [attr.aria-label]="t('footer.company', 'Company')">
          <p class="footer__heading">{{ t('footer.company', 'Company') }}</p>
          @for (item of companyLinks(); track item.label) {
            <a class="footer__link" [routerLink]="item.url">{{ item.label }}</a>
          }
        </nav>

        @if (hasContact()) {
        <div class="footer__column footer__contact-col">
          <p class="footer__heading">{{ t('footer.contact', 'Contact') }}</p>
          <ul class="footer__contact">
            @if (address()) {
              <li>
                <svg class="footer__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>
                <span>{{ address() }}</span>
              </li>
            }
            @if (phone()) {
              <li>
                <svg class="footer__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z"/></svg>
                <a [href]="'tel:' + phone()">{{ phone() }}</a>
              </li>
            }
            @if (email()) {
              <li>
                <svg class="footer__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
                <a [href]="'mailto:' + email()">{{ email() }}</a>
              </li>
            }
          </ul>
        </div>
        }
      </div>

      <div class="container footer__base">
        <p class="footer__copyright">© {{ year }} {{ brandName() }}. {{ t('footer.rights', 'All rights reserved.') }}</p>
        <p class="footer__legal">
          <a class="footer__legal-link" routerLink="/admin/login">{{ t('nav.admin', '') }}</a>
          @for (item of legalLinks(); track item.label) {
            @if (item.url) {
              <a class="footer__legal-link" [routerLink]="item.url">{{ item.label }}</a>
            } @else {
              <span class="footer__legal-link">{{ item.label }}</span>
            }
          }
        </p>
      </div>
    </footer>
  `,
  styleUrl: './nx-footer.scss'
})
export class NxFooter {
  private readonly router = inject(Router);
  readonly content = inject(ContentService);
  readonly language = inject(LanguageService);
  readonly year = new Date().getFullYear();
  readonly brandName = computed(() => this.content.settings('brand.name', 'Enhance'));
  readonly initial = computed(() => (this.brandName() || 'E').trim().charAt(0).toUpperCase());
  /** Workspace copy first; with nothing set, the dictionary's standing line keeps the brand block from reading as a
   logo in an empty box. */
  readonly about = computed(() => this.content.settings('brand.about') || this.content.settings('footer.note')
    || this.content.settings('brand.tagline') || this.t('footer.tagline', ''));

  constructor() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) this.onSite.set(slugFromPath(event.urlAfterRedirects) !== null);
    });
  }

  readonly address = computed(() => this.content.settings('contact.address'));
  readonly phone = computed(() => this.content.settings('contact.phone'));
  readonly email = computed(() => this.content.settings('contact.email'));

  /** A heading with nothing under it reads as broken, so the column exists only when it has something to say. */
  readonly hasContact = computed(() => !!(this.address() || this.phone() || this.email()));

  /** The catalogue's own types, so every link here lands on a real filtered list. */
  readonly propertyLinks = computed<FooterLink[]>(() => [
    { label: this.t('property.apartment', 'Apartments'), url: '/properties' },
    { label: this.t('property.villa', 'Villas and estates'), url: '/properties' },
    { label: this.t('property.penthouse', 'Penthouses'), url: '/properties' },
    { label: this.t('property.townhouse', 'Townhouses'), url: '/properties' },
    { label: this.t('property.commercial', 'Commercial'), url: '/properties' },
    { label: this.t('property.offplan', 'Off plan'), url: '/projects' }
  ]);

  /**
   * The pages this workspace actually has, in the order the menu gives them. A workspace with no content, or an
   * API that is not answering, must not leave the column with a heading and nothing under it, so the standing
   * pages of the site are the floor here.
   */
  readonly companyLinks = computed<FooterLink[]>(() => {
    const own = this.content.navigation().filter(item => item.url !== '/');
    if (own.length) return own.filter(item => this.keep(item.url)).map(item => ({ label: item.label, url: item.url }));
    return [
      { label: this.t('nav.properties', 'Properties'), url: '/properties' },
      { label: this.t('nav.projects', 'Projects'), url: '/projects' },
      { label: this.t('nav.offering', 'What we offer'), url: '/offering' },
      { label: this.t('nav.contact', 'Contact'), url: '/contact' }
    ].filter(item => this.keep(item.url));
  });

  /**
   * The platform's own "What we offer" page sells the software to a brokerage. On a brokerage's site the reader is a
   * buyer, so the link is dropped here the same way the header drops the menu item, and it comes back the day there
   * is a page written for the buyer.
   */
  private readonly onSite = signal(slugFromPath(this.router.url) !== null);
  private keep(url: string): boolean { return !(this.onSite() && url === '/offering'); }

  readonly socials = computed<FooterLink[]>(() => ([
    { label: 'Instagram', url: this.content.settings('social.instagram') },
    { label: 'X', url: this.content.settings('social.x') },
    { label: 'LinkedIn', url: this.content.settings('social.linkedin') }
  ]).filter(link => !!link.url));

  /** A policy page is a link only when the workspace publishes one; the label stays either way. */
  readonly legalLinks = computed<FooterLink[]>(() => [
    { label: this.t('footer.privacy', 'Privacy policy'), url: this.content.settings('legal.privacyUrl') },
    { label: this.t('footer.terms', 'Terms of service'), url: this.content.settings('legal.termsUrl') },
    { label: this.t('footer.cookies', 'Cookie policy'), url: this.content.settings('legal.cookiesUrl') }
  ]);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** No newsletter list exists yet, so the address goes to the enquiry form instead of a fake confirmation. */
  subscribe(event: Event): void {
    event.preventDefault();
    const input = (event.target as HTMLFormElement).querySelector('input');
    const email = input?.value?.trim();
    void this.router.navigate(['/contact'], email ? { queryParams: { email } } : undefined);
  }
}
