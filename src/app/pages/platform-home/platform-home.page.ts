import { Component, ElementRef, HostListener, OnDestroy, PendingTasks, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxReveal } from '../../shared/nx-reveal/nx-reveal';
import { NxSection } from '../../shared/nx-section/nx-section';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { currentOrigin } from '../../core/browser';
import { PlatformPageService } from '../../core/platform-page.service';
import { PublicPage } from '../../core/platform-page.models';
import { PLATFORM_SLIDES, PLATFORM_SLIDE_SECONDS } from './platform-home.content';

/** The order this page renders when nothing has been saved: the order it was designed in. */
const BUILT_IN_ORDER = ['hero', 'gate-gets', 'evidence', 'price', 'gate-nots', 'close'];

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

    @for (key of order(); track key) {
      @switch (key) {
        @case ('hero') {
    <section class="hero" (pointerenter)="hold()" (pointerleave)="release()">
      <div class="hero__media" aria-hidden="true">
        @for (slide of slides(); track slide.key; let i = $index) {
          <!-- The operator can put a video where the photograph was. It plays muted and looping with no controls,
               because it is the page's background rather than something a visitor is meant to operate. -->
          @if (slide.video) {
            <video class="hero__img" [class.is-active]="i === index()" [src]="slide.video" [attr.poster]="slide.poster"
              autoplay muted loop playsinline [attr.preload]="i === 0 ? 'auto' : 'metadata'"></video>
          } @else {
            <img class="hero__img" [class.is-active]="i === index()" [src]="slide.image" alt=""
              [attr.loading]="i === 0 ? 'eager' : 'lazy'" [attr.fetchpriority]="i === 0 ? 'high' : 'low'" />
          }
        }
      </div>
      <div class="hero__scrim" aria-hidden="true"></div>

      <div class="container hero__inner">
        <nx-eyebrow [text]="t('platform.hero.eyebrow', 'FOR REAL ESTATE BROKERAGES')" />
        <!-- One slide at a time, keyed by the slide: the block is rebuilt on a change, so its arrival animation
             runs again and a screen reader reads the new headline rather than the old one. -->
        @for (slide of active(); track slide.key) {
          <div class="hero__words">
            <h1 class="type-display-xl hero__title">{{ slide.title }}</h1>
            <p class="type-body-lg hero__sub">{{ slide.body }}</p>
            <div class="hero__actions">
              @if (slide.isAnchor) {
                <a [href]="slide.url"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
              } @else {
                <a [routerLink]="slide.url"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
              }
            </div>
          </div>
        }
      </div>

      <div class="container hero__bar">
        <div class="hero__dots">
          @for (slide of slides(); track slide.key; let i = $index) {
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
        }
        @case ('gate-gets') {
    <nx-section surface="light">
      <h2 class="type-h2" nxReveal>{{ text('gate-gets', 'title', 'platform.benefits.title', 'What a brokerage gets') }}</h2>
      <ul class="benefits">
        @for (item of benefitsRows(); track $index; let i = $index) {
          <li class="benefit" [class.benefit--wide]="!rows('gate-gets') && i === benefitsRows().length - 1" [nxReveal]="i * 70">
            @if (item.title) { <h3 class="benefit__title">{{ item.title }}</h3> }
            @if (item.body) { <p class="benefit__body">{{ item.body }}</p> }
          </li>
        }
      </ul>
    </nx-section>

    <!-- The desk used to be a table of invented enquiries: names, properties and dates nobody had entered, on the
         page that sells the product. Under the rule that nothing here is invented, it is a block the operator fills
         with a screenshot or a video of their own desk, and it stays off the page until they do. -->
        }
        @case ('evidence') {
    @if (evidenceMedia(); as media) {
      <nx-section surface="raised" anchor="desk">
        <div class="desk__head" nxReveal>
          <h2 class="type-h2">{{ text('evidence', 'title', 'platform.desk.title', 'This is the desk.') }}</h2>
          <p class="desk__lede">{{ text('evidence', 'body', 'platform.desk.body', '') }}</p>
        </div>
        <div class="desk__panel" nxReveal>
          @if (media.video) {
            <video class="desk__media" [src]="media.video" [attr.poster]="media.poster || null"
              muted loop playsinline autoplay></video>
          } @else {
            <img class="desk__media" [src]="media.image" [alt]="t('platform.desk.caption', '')" />
          }
        </div>
      </nx-section>
    }

    <!-- The pricing block stays, but only when it carries an offer the operator has actually made. A heading that
         says "what a workspace costs" over nothing is worse than no block at all, so it is off the page until there
         is a price to stand behind. -->
        }
        @case ('price') {
    @if (priceShown()) {
    <nx-section surface="light" anchor="pricing">
      <div class="price">
        <div class="price__lead" nxReveal>
          <h2 class="type-h2">{{ text('price', 'title', 'platform.price.title', 'Priced per workspace.') }}</h2>
          <p class="price__body">{{ text('price', 'body', 'platform.price.body', '') }}</p>
          <ul class="price__list">
            @for (line of includes; track line) { <li>{{ t(line, '') }}</li> }
          </ul>
        </div>
        <div class="price__card" nxReveal>
          <p class="price__cardTitle">{{ t('platform.price.cardTitle', 'What a workspace costs') }}</p>
          <ul class="price__facts">
            @for (line of priceFacts; track line) { <li>{{ t(line, '') }}</li> }
          </ul>
          <div class="price__actions">
            <a routerLink="/signup"><nx-button size="lg">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></a>
            <a routerLink="/contact"><nx-button size="lg" variant="outline">{{ t('platform.talkToUs', 'Talk to us') }}</nx-button></a>
          </div>
          <p class="price__note">{{ t('platform.price.note', '') }}</p>
        </div>
      </div>
    </nx-section>

    }

        }
        @case ('gate-nots') {
    <nx-section surface="dark" anchor="limits">
      <div class="limits">
        <div nxReveal>
          <h2 class="type-h2">{{ text('gate-nots', 'title', 'platform.limits.title', 'What it does not do') }}</h2>
          <p class="limits__body">{{ text('gate-nots', 'body', 'platform.limits.body', '') }}</p>
        </div>
        <ul class="limits__list">
          @for (line of limitsRows(); track $index; let i = $index) {
            <li [nxReveal]="i * 60">{{ line.body || line.title }}</li>
          }
        </ul>
      </div>
    </nx-section>

        }
        @case ('close') {
    <nx-section surface="raised">
      <div class="close" nxReveal>
        <div class="close__lead">
          <p class="close__eyebrow">{{ text('close', 'eyebrow', 'platform.close.eyebrow', 'START HERE') }}</p>
          <h2 class="type-display">{{ text('close', 'title', 'platform.close.title', 'Start with your own workspace') }}</h2>
          <p class="close__body">{{ text('close', 'body', 'platform.close.body', '') }}</p>
        </div>
        <div class="close__side">
          <p class="close__trial">{{ t('platform.trial', 'Start on a free trial, with no card. Your data stays when it ends.') }}</p>
          <a class="close__cta" routerLink="/signup"><nx-button size="lg" [block]="true">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></a>
          <a class="close__cta" routerLink="/contact"><nx-button size="lg" variant="outline" [block]="true">{{ t('platform.talkToUs', 'Talk to us') }}</nx-button></a>
        </div>
      </div>
    </nx-section>
        }
        @default {
          <!-- A block the console has that this page has no layout for yet: the words it carries are shown plainly
               rather than dropped, so nothing an operator writes is invisible to a visitor. -->
          <nx-section surface="raised" [attr.anchor]="key">
            <div class="close" nxReveal>
              <div class="close__lead">
                @if (text(key, 'eyebrow', '', '')) { <p class="close__eyebrow">{{ text(key, 'eyebrow', '', '') }}</p> }
                @if (text(key, 'title', '', '')) { <h2 class="type-h2">{{ text(key, 'title', '', '') }}</h2> }
                @if (text(key, 'body', '', '')) { <p class="close__body">{{ text(key, 'body', '', '') }}</p> }
              </div>
            </div>
            @if (rows(key); as items) {
              <ul class="limits__list">
                @for (item of items; track $index) {
                  <li>
                    @if (item.title) { <strong>{{ item.title }}</strong> }
                    @if (item.body) { {{ item.body }} }
                    @if (item.label) { <span>{{ item.label }}: {{ item.value }}</span> }
                  </li>
                }
              </ul>
            }
          </nx-section>
        }
      }
    }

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

  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly pendingTasks = inject(PendingTasks);

  /** What the operator saved, when they have saved anything. Null means the page is showing its own slider. */
  private readonly saved = signal<{ intervalSeconds: number; slides: PlatformHeroSlideDto[] } | null>(null);

  /**
   * The slides on the page: the operator's, when the API carries them, and the built-in three when it does not.
   * A workspace - or a platform - that has never saved a slide must still have a front page, so the fallback is the
   * whole slider rather than an empty hero.
   */
  readonly slides = computed<Slide[]>(() => {
    const fromPage = this.page()?.sections?.find(section => section.key === 'hero')?.items ?? [];
    if (fromPage.length) {
      return fromPage.map((item, i) => ({
        key: item.id ?? `page-slide-${i}`,
        image: item.media?.type === 'video' ? '' : (item.media?.url ?? ''),
        video: item.media?.type === 'video' ? item.media?.url ?? null : null,
        poster: item.media?.posterUrl ?? null,
        title: item.text?.['title'] ?? '',
        body: item.text?.['body'] ?? '',
        actionLabel: item.text?.['actionLabel'] ?? '',
        url: item.text?.['actionUrl'] ?? '/signup',
        isAnchor: (item.text?.['actionUrl'] ?? '').startsWith('#')
      }));
    }
    const saved = this.saved();
    if (saved?.slides?.length) {
      return saved.slides.map(slide => {
        const video = slide.videoUrl ?? (/\.(mp4|webm)(\?|$)/i.test(slide.imageUrl) ? slide.imageUrl : null);
        return {
          key: slide.id,
          image: video ? '' : slide.imageUrl,
          video,
          poster: slide.posterUrl ?? null,
          title: slide.title,
          body: slide.body ?? '',
          actionLabel: slide.actionLabel ?? '',
          url: slide.url ?? '',
          isAnchor: (slide.url ?? '').startsWith('#')
        };
      });
    }
    return PLATFORM_SLIDES.map(slide => ({
      key: slide.key,
      image: slide.image,
      video: slide.video ?? null,
      poster: slide.poster ?? null,
      title: this.t(slide.titleKey, ''),
      body: this.t(slide.bodyKey, ''),
      actionLabel: this.t(slide.actionKey, ''),
      url: slide.url,
      isAnchor: slide.isAnchor
    }));
  });

  readonly index = signal(0);

  /** The slide on screen. Handed back as a one-item list so the template can key it and rebuild its block. */
  readonly active = computed(() => {
    const list = this.slides();
    return [list[this.index()] ?? list[0]];
  });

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

  /** What a buyer needs to know before asking for a number. No figure: there is no approved price. */
  readonly priceFacts = [
    'platform.price.fact.size',
    'platform.price.fact.users',
    'platform.price.fact.trial'
  ];

  readonly limits = [
    'platform.limits.holds',
    'platform.limits.offers',
    'platform.limits.money',
    'platform.limits.rentals',
    'platform.limits.portals'
  ];

  /**
   * The desk block's media, when the operator has given it one. Null today, because nothing has been filled in yet:
   * the block is off the page rather than showing invented enquiries.
   */
  readonly deskMedia = signal<{ image: string; video: string | null; poster: string | null } | null>(null);

  private readonly pages = inject(PlatformPageService);

  /**
   * The page as the operator saved it. Null means nothing has been read - no API, or none saved yet - and every
   * block then falls back to the words this file carries, so the page is whole either way.
   */
  readonly page = signal<PublicPage | null>(null);

  /** The blocks this page renders, in the order the operator put them. The built-in order when nothing is saved. */
  readonly order = computed<string[]>(() => {
    const sections = this.page()?.sections ?? [];
    return sections.length ? sections.map(section => section.key) : [...BUILT_IN_ORDER];
  });

  /** One block's words: the operator's when that field carries any, this file's otherwise. */
  text(key: string, field: string, i18nKey: string, fallback: string): string {
    const words = this.page()?.sections?.find(section => section.key === key)?.text?.[field];
    return words && words.trim() ? words : this.t(i18nKey, fallback);
  }

  /** A block's items as rows, or null when the operator has not saved any. */
  rows(key: string): { title: string; body: string; label: string; value: string }[] | null {
    const items = this.page()?.sections?.find(section => section.key === key)?.items;
    if (!items?.length) return null;
    return items.map(item => ({
      title: item.text?.['title'] ?? '', body: item.text?.['body'] ?? '',
      label: item.text?.['label'] ?? '', value: item.text?.['value'] ?? ''
    }));
  }

  /** The picture or video a block carries, if any. */
  blockMedia(key: string): { image: string; video: string | null; poster: string | null } | null {
    const media = this.page()?.sections?.find(section => section.key === key)?.media;
    if (!media?.url) return null;
    return media.type === 'video'
      ? { image: '', video: media.url, poster: media.posterUrl ?? null }
      : { image: media.url, video: null, poster: media.posterUrl ?? null };
  }

  /** The blocks the page renders with their own layout; anything else gets the plain block below. */
  readonly designed = ['hero', 'gate-gets', 'evidence', 'price', 'gate-nots', 'close'];

  /** What a brokerage gets: the operator's items, or the four this file carries plus the languages line. */
  readonly benefitsRows = computed(() => this.rows('gate-gets') ?? [
    ...this.benefits.map(item => ({ title: this.t(item.titleKey, ''), body: this.t(item.bodyKey, ''), label: '', value: '' })),
    {
      title: this.t('platform.benefits.languages.title', 'Five languages'),
      body: this.t('platform.benefits.languages.body', 'Arabic right to left, and English, French, Spanish and German.'),
      label: '', value: ''
    }
  ]);

  /** The limits, as the operator wrote them or as this file has them. */
  readonly limitsRows = computed(() => (this.rows('gate-nots') ?? this.limits.map(line => ({
    title: '', body: this.t(line, ''), label: '', value: ''
  }))));

  /** The offer the pricing block can stand behind. Null until the operator gives one, and the block is hidden. */
  readonly offer = signal<{ label: string; detail: string } | null>(null);

  /** The desk block: the operator's picture or video, or whatever the page's own signal carries. */
  readonly evidenceMedia = computed(() => this.blockMedia('evidence') ?? this.deskMedia());

  /**
   * The price block is on the page only when it carries something a buyer can act on: a saved offer, or words the
   * operator typed in the console. A heading over nothing is worse than no block, so it stays off until then.
   */
  readonly priceShown = computed(() =>
    !!this.offer() || !!this.text('price', 'title', '', '') || !!this.text('price', 'body', '', ''));

  readonly counter = computed(() => {
    const total = this.slides().length;
    const current = Math.min(this.index() + 1, total);
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  constructor() {
    this.start();
    void this.loadPage();
    void this.loadSavedHero();
    this.applySeo();
  }

  /**
   * The page the operator saved. This is what makes the console worth having: what they write there is what a
   * visitor reads here, in the visitor's language, in their order, with their pictures. A read that fails leaves
   * the page exactly as this file writes it, so the page is never empty and a build never fails on it.
   */
  private async loadPage(): Promise<void> {
    const done = this.pendingTasks.add();
    try {
      const page = await this.pages.readPublic(this.language.current());
      if (page?.sections?.length) this.page.set(page);
    } catch {
      // The built-in page stands.
    } finally {
      done();
    }
  }

  /**
   * The operator's own slider, read from the API. A page that has never been given slides answers isConfigured false
   * and keeps the built-in three, so this call failing or being empty changes nothing a visitor sees.
   */
  private async loadSavedHero(): Promise<void> {
    // Registered as pending work so the build-time render waits for the operator's slides instead of writing the
    // built-in ones into the HTML and swapping them a moment later. In a browser this changes nothing.
    const done = this.pendingTasks.add();
    try {
      const hero = await firstValueFrom(
        this.api.get<PlatformHeroDto>('/api/content/platform/hero', { lang: this.language.current() }).pipe(timeout(6000))
      );
      if (!hero?.isConfigured || !hero.slides?.length) return;
      this.saved.set({ intervalSeconds: hero.intervalSeconds || PLATFORM_SLIDE_SECONDS, slides: hero.slides });
      this.index.set(0);
      this.start();
    } catch {
      // The built-in slider stands.
    } finally {
      done();
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /**
   * What a search engine reads about this page. The words are the page's own, in the visitor's language, and the
   * structured data describes the product as the page describes it: no price, because the page carries none, and no
   * claim that is not on the page.
   */
  private applySeo(): void {
    const origin = currentOrigin();
    const description = this.t('platform.meta.description', '');
    this.seo.apply({
      title: this.t('platform.meta.title', 'Enhance'),
      description,
      path: '/',
      origin,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'Organization', name: 'Enhance', url: origin, description },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Enhance', url: origin,
          // The languages the page runs. An API that answered without a catalogue must not take the page down with
          // it, so the five the site ships stand in rather than reading a list that is not there.
          inLanguage: (this.language.languages() ?? []).map(language => language.code).length
            ? (this.language.languages() ?? []).map(language => language.code)
            : ['en', 'ar', 'es', 'de', 'fr'] }
      ]
    });
  }

  async switchLanguage(event: Event): Promise<void> {
    const code = (event.target as HTMLSelectElement).value;
    await this.language.use(code);
    // The operator's slides carry their words per language, so they are read again in the language just picked.
    if (this.saved()) await this.loadSavedHero();
    this.applySeo();
    // The words changed under the same slide, so the count is still right; nothing else on the page is stored.
  }

  show(next: number): void {
    this.index.set(next);
    this.start();
  }

  /** Moves by one, wrapping at either end, and restarts the clock so the click is not cut short. */
  step(direction: number): void {
    const total = this.slides().length;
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

  private owns(node: Node | null): boolean {
    const element = this.host.nativeElement;
    return !!node && node !== element && element.contains(node);
  }

  private start(): void {
    // Prerendering has no window, no document and nothing to animate; the markup is written as it stands.
    if (typeof window === 'undefined') return;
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
    }, Math.max(2, this.saved()?.intervalSeconds ?? PLATFORM_SLIDE_SECONDS) * 1000);
  }
}

/** One slide as the API returns it, in the language the page asked for. */
interface PlatformHeroSlideDto {
  id: string;
  sortOrder: number;
  imageUrl: string;
  title: string;
  body: string | null;
  actionLabel: string | null;
  url: string | null;
  videoUrl?: string | null;
  posterUrl?: string | null;
}

interface PlatformHeroDto {
  isConfigured: boolean;
  intervalSeconds: number;
  slides: PlatformHeroSlideDto[];
}

/** A slide as the page renders it: words resolved, and either a photograph or a video. */
interface Slide {
  key: string;
  image: string;
  video: string | null;
  poster: string | null;
  title: string;
  body: string;
  actionLabel: string;
  url: string;
  isAnchor: boolean;
}
