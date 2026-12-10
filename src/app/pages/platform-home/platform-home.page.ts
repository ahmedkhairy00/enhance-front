import { Component, ElementRef, HostListener, OnDestroy, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxReveal } from '../../shared/nx-reveal/nx-reveal';
import { NxSection } from '../../shared/nx-section/nx-section';
import { PLATFORM_PRICE, PLATFORM_SLIDES, PLATFORM_SLIDE_SECONDS } from './platform-home.content';

/**
 * The platform's own front page: the page a brokerage reads before it signs up. It is not a workspace site -
 * there is no property search, no listings and no viewings here, and the customer's own site is served at /s/<slug>.
 *
 * The page sells in this order and stops: a slider that says what the thing is in one line and offers one way in,
 * four things a brokerage gets, the desk itself at a size you can read, the price, the limits, and one more way in.
 *
 * Every sentence comes from the dictionary, so an Arabic page is Arabic rather than English with an Arabic
 * direction. The slides and the figure are the two things a person changes, and both sit in platform-home.content.ts.
 */
@Component({
  selector: 'app-platform-home',
  imports: [RouterLink, NxSection, NxEyebrow, NxButton, NxReveal],
  template: `
    <header class="top">
      <div class="top__inner">
        <a class="top__brand" routerLink="/">Enhance</a>
        <nav class="top__nav" [attr.aria-label]="t('platform.navLabel', 'Page')">
          <a class="top__link" href="#desk">{{ t('platform.nav.desk', 'The desk') }}</a>
          <a class="top__link" href="#pricing">{{ t('platform.nav.price', 'Price') }}</a>
          <a class="top__link" href="#limits">{{ t('platform.nav.limits', 'What it does not do') }}</a>
          <a class="top__link" routerLink="/contact">{{ t('platform.talkToUs', 'Talk to us') }}</a>
        </nav>
        <div class="top__end">
          <!-- Selected on the option, not on the select: the select's own value is set before its options exist,
               so binding it there left the picker reading English on an Arabic page. -->
          <select class="lang" (change)="switchLanguage($event)"
            [attr.aria-label]="t('platform.langLabel', 'Language')">
            @for (option of language.languages(); track option.code) {
              <option [value]="option.code" [selected]="option.code === language.current()">{{ option.nativeName }}</option>
            }
          </select>
          <a class="top__cta" routerLink="/signup">
            <span class="top__ctaFull"><nx-button size="md">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></span>
            <span class="top__ctaShort"><nx-button size="md">{{ t('platform.hero.ctaShort', 'Try free') }}</nx-button></span>
          </a>
        </div>
      </div>
    </header>

    <section class="hero" (pointerenter)="hold()" (pointerleave)="release()">
      <div class="hero__media" aria-hidden="true">
        @for (slide of slides; track slide.key; let i = $index) {
          <img class="hero__img" [class.is-active]="i === index()" [src]="slide.image" alt=""
            [attr.loading]="i === 0 ? 'eager' : 'lazy'" [attr.fetchpriority]="i === 0 ? 'high' : 'low'" />
        }
      </div>
      <div class="hero__scrim" aria-hidden="true"></div>

      <div class="container hero__inner">
        <nx-eyebrow [text]="t('platform.hero.eyebrow', 'FOR REAL ESTATE BROKERAGES')" />
        <!-- One slide at a time, keyed by the slide: the block is rebuilt on a change, so its arrival animation
             runs again and a screen reader reads the new headline rather than the old one. -->
        @for (slide of active(); track slide.key) {
          <div class="hero__words">
            <h1 class="type-display-xl hero__title">{{ t(slide.titleKey, '') }}</h1>
            <p class="type-body-lg hero__sub">{{ t(slide.bodyKey, '') }}</p>
            <div class="hero__actions">
              @if (slide.isAnchor) {
                <a [href]="slide.url"><nx-button size="lg">{{ t(slide.actionKey, '') }}</nx-button></a>
              } @else {
                <a [routerLink]="slide.url"><nx-button size="lg">{{ t(slide.actionKey, '') }}</nx-button></a>
              }
            </div>
          </div>
        }
      </div>

      <div class="container hero__bar">
        <div class="hero__dots">
          @for (slide of slides; track slide.key; let i = $index) {
            <button class="hero__dot" type="button" [class.is-active]="i === index()" (click)="show(i)"
              [attr.aria-label]="t('platform.hero.goTo', 'Slide') + ' ' + (i + 1)"
              [attr.aria-current]="i === index() ? 'true' : null"></button>
          }
        </div>
        <div class="hero__controls">
          <span class="hero__count" dir="ltr">{{ counter() }}</span>
          <button class="hero__arrow" type="button" (click)="step(-1)"
            [attr.aria-label]="t('common.previous', 'Previous')"><span aria-hidden="true">‹</span></button>
          <button class="hero__arrow" type="button" (click)="step(1)"
            [attr.aria-label]="t('common.next', 'Next')"><span aria-hidden="true">›</span></button>
        </div>
      </div>
    </section>

    <nx-section surface="light">
      <h2 class="type-h2" nxReveal>{{ t('platform.benefits.title', 'What a brokerage gets') }}</h2>
      <ul class="benefits">
        @for (item of benefits; track item.titleKey; let i = $index) {
          <li class="benefit" [nxReveal]="i * 70">
            <h3 class="benefit__title">{{ t(item.titleKey, '') }}</h3>
            <p class="benefit__body">{{ t(item.bodyKey, '') }}</p>
          </li>
        }
        <!-- The fifth point used to sit under the first column as a stray line. It is an item now, on its own
             row, because "Arabic, right to left" is the reason a brokerage here picks this over a foreign tool. -->
        <li class="benefit benefit--wide" [nxReveal]="280">
          <h3 class="benefit__title">{{ t('platform.benefits.languages.title', 'Five languages') }}</h3>
          <p class="benefit__body">{{ t('platform.benefits.languages.body', 'Arabic right to left, and English, French, Spanish and German.') }}</p>
        </li>
      </ul>
    </nx-section>

    <nx-section surface="raised" anchor="desk">
      <div class="desk__head" nxReveal>
        <h2 class="type-h2">{{ t('platform.desk.title', 'This is the desk.') }}</h2>
        <p class="desk__lede">{{ t('platform.desk.body', '') }}</p>
      </div>
      <div class="desk__panel" nxReveal>
        <p class="desk__panelTitle">{{ t('platform.leads', 'Enquiries') }}</p>
        <table class="desk__table">
          <thead>
            <tr>
              <th scope="col">{{ t('platform.desk.colName', 'Name') }}</th>
              <th scope="col">{{ t('platform.desk.colOwner', 'Owner') }}</th>
              <th scope="col">{{ t('platform.desk.colProperty', 'Property') }}</th>
              <th scope="col">{{ t('platform.desk.colStep', 'Next step') }}</th>
              <th scope="col">{{ t('platform.desk.colStatus', 'Status') }}</th>
              <th scope="col">{{ t('platform.desk.colDate', 'Date') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of enquiries; track row.email) {
              <tr>
                <td [attr.data-label]="t('platform.desk.colName', 'Name')">
                  <span class="cell__name">{{ row.name }}</span>
                  <span class="cell__mail">{{ row.email }}</span>
                </td>
                <td [attr.data-label]="t('platform.desk.colOwner', 'Owner')">
                  @if (row.owner) { {{ row.owner }} } @else { <span class="cell__muted">{{ t('platform.desk.unassigned', 'Unassigned') }}</span> }
                </td>
                <td [attr.data-label]="t('platform.desk.colProperty', 'Property')">{{ row.property }}</td>
                <td [attr.data-label]="t('platform.desk.colStep', 'Next step')">
                  <span class="cell__step">{{ row.step || '—' }}</span>
                </td>
                <td [attr.data-label]="t('platform.desk.colStatus', 'Status')">
                  <span class="chip" [class.chip--overdue]="row.status === 'overdue'"
                    [class.chip--quiet]="row.status === 'closed'">{{ t('lead.status.' + row.status, row.status) }}</span>
                </td>
                <td class="cell--date" [attr.data-label]="t('platform.desk.colDate', 'Date')">{{ row.date }}</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="desk__caption">{{ t('platform.desk.caption', '') }}</p>
      </div>
    </nx-section>

    <nx-section surface="light" anchor="pricing">
      <div class="price">
        <div class="price__lead" nxReveal>
          <h2 class="type-h2">{{ t('platform.price.title', 'Priced per workspace.') }}</h2>
          <p class="price__body">{{ t('platform.price.body', '') }}</p>
          <ul class="price__list">
            @for (line of includes; track line) { <li>{{ t(line, '') }}</li> }
          </ul>
        </div>
        <div class="price__card" nxReveal>
          <p class="price__from">{{ t('platform.price.from', 'From') }}</p>
          <p class="price__figure">{{ amountText() }}</p>
          <p class="price__period">{{ t('platform.price.period', 'a month') }}</p>
          <p class="price__scope">{{ scopeText() }}</p>
          <p class="price__annual">{{ annualText() }}</p>
          <div class="price__actions">
            <a routerLink="/signup"><nx-button size="lg">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></a>
            <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ t('platform.talkToUs', 'Talk to us') }}</nx-button></a>
          </div>
          <p class="price__note">{{ t('platform.price.note', '') }}</p>
          <p class="price__tax">{{ taxText() }}</p>
        </div>
      </div>
    </nx-section>

    <nx-section surface="dark" anchor="limits">
      <div class="limits">
        <div nxReveal>
          <h2 class="type-h2">{{ t('platform.limits.title', 'What it does not do') }}</h2>
          <p class="limits__body">{{ t('platform.limits.body', '') }}</p>
        </div>
        <ul class="limits__list">
          @for (line of limits; track line; let i = $index) {
            <li [nxReveal]="i * 60">{{ t(line, '') }}</li>
          }
        </ul>
      </div>
    </nx-section>

    <nx-section surface="raised">
      <div class="close" nxReveal>
        <div class="close__lead">
          <p class="close__eyebrow">{{ t('platform.close.eyebrow', 'START HERE') }}</p>
          <h2 class="type-display">{{ t('platform.close.title', 'Start with your own workspace') }}</h2>
          <p class="close__body">{{ t('platform.close.body', '') }}</p>
        </div>
        <div class="close__side">
          <p class="close__trial">{{ t('platform.trial', 'Start on a free trial, with no card. Your data stays when it ends.') }}</p>
          <a class="close__cta" routerLink="/signup"><nx-button size="lg" [block]="true">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></a>
          <a class="close__cta" routerLink="/contact"><nx-button size="lg" variant="outline" [block]="true">{{ t('platform.talkToUs', 'Talk to us') }}</nx-button></a>
        </div>
      </div>
    </nx-section>

    <footer class="foot">
      <p class="foot__brand">Enhance</p>
      <p class="foot__line">{{ t('platform.foot', 'A workspace for real estate brokerages.') }}</p>
    </footer>
  `,
  styleUrl: './platform-home.page.scss'
})
export class PlatformHomePage implements OnDestroy {
  readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly slides = PLATFORM_SLIDES;
  readonly index = signal(0);

  /** The slide on screen. Handed back as a one-item list so the template can key it and rebuild its block. */
  readonly active = computed(() => [this.slides[this.index()] ?? this.slides[0]]);

  private timer: ReturnType<typeof setInterval> | null = null;
  /** A visitor reading the hero, or tabbing through it, is not asking for it to move under them. */
  private hovering = false;
  private focusWithin = false;

  readonly benefits = [
    { titleKey: 'platform.benefits.site.title', bodyKey: 'platform.benefits.site.body' },
    { titleKey: 'platform.benefits.leads.title', bodyKey: 'platform.benefits.leads.body' },
    { titleKey: 'platform.benefits.viewings.title', bodyKey: 'platform.benefits.viewings.body' },
    { titleKey: 'platform.benefits.contracts.title', bodyKey: 'platform.benefits.contracts.body' }
  ];

  readonly includes = [
    'platform.price.includes.site',
    'platform.price.includes.desk',
    'platform.price.includes.support'
  ];

  readonly limits = [
    'platform.limits.holds',
    'platform.limits.offers',
    'platform.limits.money',
    'platform.limits.rentals',
    'platform.limits.portals'
  ];

  /**
   * The enquiries the desk shows. They are rows rather than a photograph of rows: a picture of a table cannot keep
   * its own row heights, cannot be read on a phone, and cannot put "overdue" anywhere but where it was painted.
   * The column headings and the status words are translated; the names, the properties and the dates are data.
   */
  readonly enquiries = [
    { name: 'Hana Samir', email: 'hana.samir@example.com', owner: '', property: 'Cedar Line Townhouse', step: '', status: 'new', date: '12/7' },
    { name: 'Youssef Ibrahim', email: 'youssef.i@example.com', owner: '', property: 'Saltwind Bay Chalet', step: '', status: 'qualified', date: '12/6' },
    { name: 'Dina Mostafa', email: 'dina.mostafa@example.com', owner: 'Sara Mansour', property: 'North Fern Duplex', step: 'Answer the mortgage question', status: 'closed', date: '12/5' },
    { name: 'Tarek Nabil', email: 'tarek.nabil@example.com', owner: 'Sara Mansour', property: 'Marigold Walk Apartment', step: 'Confirm the viewing', status: 'new', date: '11/29' },
    { name: 'Omar Fathy', email: 'omar.fathy@example.com', owner: 'Sara Mansour', property: 'Amber Grove Villa', step: 'Send the floor plans', status: 'new', date: '11/24' },
    { name: 'Mariam Adel', email: 'mariam.adel@example.com', owner: 'Sara Mansour', property: 'Nile View Penthouse', step: 'Call back about the asking price', status: 'overdue', date: '11/22' }
  ];

  /** The figure and the team size, formatted the reader's way and read from one place: PLATFORM_PRICE. */
  private readonly numbers = computed(() => {
    const code = this.language.current();
    // Latin digits in Arabic too: the price is the one number on the page and it must not be ambiguous.
    const tag = code === 'ar' ? 'ar-EG-u-nu-latn' : code;
    return new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });
  });

  private readonly currency = computed(() => this.t(PLATFORM_PRICE.currencyKey, 'EGP'));

  readonly amountText = computed(() => this.money(PLATFORM_PRICE.amount));

  readonly scopeText = computed(() => this.fill(
    this.t('platform.price.scope', 'One workspace: {users} users, {units} units.'),
    { users: this.numbers().format(PLATFORM_PRICE.users), units: this.numbers().format(PLATFORM_PRICE.units) }));

  readonly annualText = computed(() => this.fill(
    this.t('platform.price.annual', 'Or {annual} a year: {months} months for twelve.'),
    { annual: this.money(PLATFORM_PRICE.annual), months: this.numbers().format(PLATFORM_PRICE.annualMonths) }));

  /** Said either way, and said plainly: a buyer comparing two tools needs to know what the figure covers. */
  readonly taxText = computed(() => PLATFORM_PRICE.vatIncluded
    ? this.t('platform.price.vatIncluded', 'Prices are in EGP and include VAT.')
    : this.t('platform.price.vatExcluded', 'Prices are in EGP and exclude VAT.'));

  readonly counter = computed(() => {
    const total = this.slides.length;
    const current = Math.min(this.index() + 1, total);
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  constructor() {
    this.start();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async switchLanguage(event: Event): Promise<void> {
    const code = (event.target as HTMLSelectElement).value;
    await this.language.use(code);
    // The words changed under the same slide, so the count is still right; nothing else on the page is stored.
  }

  show(next: number): void {
    this.index.set(next);
    this.start();
  }

  /** Moves by one, wrapping at either end, and restarts the clock so the click is not cut short. */
  step(direction: number): void {
    const total = this.slides.length;
    if (total < 2) return;
    this.index.update(i => (i + direction + total) % total);
    this.start();
  }

  hold(): void {
    this.hovering = true;
    this.start();
  }

  release(): void {
    this.hovering = false;
    this.start();
  }

  /** Watched on the document: a focus event from a control inside the hero reaches it either way. */
  @HostListener('document:focusin', ['$event'])
  onFocusIn(event: FocusEvent): void {
    if (!this.owns(event.target as Node | null)) return;
    this.focusWithin = true;
    this.start();
  }

  @HostListener('document:focusout', ['$event'])
  onFocusOut(event: FocusEvent): void {
    if (this.owns(event.relatedTarget as Node | null)) return;
    this.focusWithin = false;
    this.start();
  }

  @HostListener('document:visibilitychange')
  onVisibility(): void { this.start(); }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** A figure with its currency word, formatted the reader's way. */
  private money(value: number): string {
    return `${this.numbers().format(value)} ${this.currency()}`;
  }

  /** One value into a sentence, so a translated line keeps its own word order. */
  private fill(template: string, values: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
  }

  private owns(node: Node | null): boolean {
    const element = this.host.nativeElement;
    return !!node && node !== element && element.contains(node);
  }

  private start(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const total = this.slides.length;
    if (total < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (this.hovering || this.focusWithin || document.hidden) return;
    this.timer = setInterval(() => {
      // Checked again on every tick, so a focus or a hidden tab that arrived without an event still holds it still.
      if (this.hovering || this.focusWithin || document.hidden) return;
      if (this.owns(document.activeElement)) return;
      this.index.update(i => (i + 1) % total);
    }, Math.max(2, PLATFORM_SLIDE_SECONDS) * 1000);
  }
}
