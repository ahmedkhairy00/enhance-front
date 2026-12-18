import { Component, ElementRef, HostListener, OnDestroy, PendingTasks, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Meta } from '@angular/platform-browser';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxPageSkeleton } from '../../shared/nx-page-skeleton/nx-page-skeleton';
import { NxSection } from '../../shared/nx-section/nx-section';
import { SeoService } from '../../core/seo.service';
import { currentOrigin } from '../../core/browser';
import { PlatformPageService } from '../../core/platform-page.service';
import { PublicPage } from '../../core/platform-page.models';
import { PAGE_SNAPSHOTS, PageSnapshot, describeAge, snapshotAgeHours } from '../../core/prerender-snapshot';
import { PLATFORM_SLIDES, PLATFORM_SLIDE_SECONDS } from './platform-home.content';

/** The order this page renders when nothing has been saved: the order it was designed in. */
const BUILT_IN_ORDER = ['hero', 'gate-gets', 'evidence', 'price', 'gate-nots', 'close'];

/**
 * How old a committed snapshot may be before a build says out loud that it is shipping an old page. A week is not a
 * fault: the page changes when somebody changes it, and a page that has not changed in a week is a page that has not
 * changed in a week. Past this the build still ships it, because the snapshot is still the operator's page and the
 * designed one is not, and says how old it is so the next person can decide whether to refresh it.
 */
const SNAPSHOT_STALE_HOURS = 24 * 7;

/**
 * The platform's own front page: the page a brokerage reads before it signs up. It is not a workspace site -
 * there is no property search, no listings and no viewings here, and the customer's own site is served at /s/<slug>.
 *
 * The page sells in this order and stops: a slider that says what the thing is in one line and offers one way in,
 * four things a brokerage gets, the desk itself at a size you can read, the price, the limits, and one more way in.
 *
 * Nothing on this page waits to be scrolled into view. It is the page a brokerage reads before it signs up and the
 * page he judges from a screenshot, and a section that arrives on scroll is a section missing from every capture of
 * it: a full-page screenshot resizes the viewport and photographs the 0.32s reveal half-done, and a section nobody
 * scrolls to never arrives at all. The reveal directive stays in the product for the screens where a block arriving
 * is an event; here the page paints, all of it, at once.
 *
 * Every sentence comes from the dictionary, so an Arabic page is Arabic rather than English with an Arabic
 * direction, and anything the operator has written in the console wins over the dictionary. The three built-in slides
 * in platform-home.content.ts are the designed default for a page nobody has written yet.
 */
@Component({
  selector: 'app-platform-home',
  imports: [RouterLink, NxSection, NxEyebrow, NxButton, NxPageSkeleton],
  template: `
    @if (!ready()) {
      <nx-page-skeleton />
    } @else {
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
        @switch (layoutOf(key)) {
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
          <nx-eyebrow [text]="heroEyebrow()" />
          <!-- One slide at a time, keyed by the slide: the block is rebuilt on a change, so its arrival animation
               runs again and a screen reader reads the new headline rather than the old one. -->
          <!-- On a slider the slide is the unit: the hero block's own title and body are the fallback for a hero with
               no slides, and the console says so, so a title typed there while slides exist is not lost - it is simply
               not what a slider shows. -->
          @for (slide of active(); track slide.key) {
            <div class="hero__words">
              <h1 class="type-display-xl hero__title">{{ slide.title }}</h1>
              <p class="type-body-lg hero__sub">{{ slide.body }}</p>
              <div class="hero__actions">
                @if (slide.isAnchor) {
                  <a [href]="slide.url"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
                } @else {
                  <a [routerLink]="slide.url"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
                }            </div>
            </div>
          }
        </div>

        <!-- One slide has nothing to step through, so the bar carries no dots, no counter and no arrows: every one of
             them would be a control for something that cannot move. -->
        @if (slides().length > 1) {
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
        }
      </section>
      <!-- One note for the page, under the only picture on it that is licensed photography rather than our own screen. -->
      @if (heroHasPicture()) {
        <p class="showcase__note">{{ t('platform.illustration', "Illustration: licensed architecture photography, not our clients' buildings.") }}</p>
      }
          }
          @case ('gate-gets') {
      <nx-section surface="light">
        <h2 class="type-h2">{{ text('gate-gets', 'title', 'platform.benefits.title', 'What a brokerage gets') }}</h2>
        <!-- The list arrives as one block. Item by item, a reader arriving at the section watched the rows fill in
             one after another, and a capture of the page caught half of them still invisible and read as a broken
             layout. The motion stays on the block, where it says the section has arrived. -->
        <ul class="benefits">
          @for (item of benefitsRows(); track $index; let i = $index) {
            <li class="benefit" [class.benefit--wide]="!rows('gate-gets') && i === benefitsRows().length - 1">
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
          <div class="desk__head">
            <h2 class="type-h2">{{ text('evidence', 'title', 'platform.desk.title', 'This is the desk.') }}</h2>
            <p class="desk__lede">{{ text('evidence', 'body', 'platform.desk.body', '') }}</p>
          </div>
          <div class="desk__panel">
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
        <!-- When the operator has filled this block, everything on it is theirs: the heading, the line under it, one
             item per thing the price covers, and the button. The built-in layout below is only for a page that carries
             the block without any words in it yet. -->
        @if (priceHasWords()) {
          <div class="price">
            <div class="price__lead">
              @if (text('price', 'title', '', '')) { <h2 class="type-h2">{{ text('price', 'title', '', '') }}</h2> }
              @if (text('price', 'body', '', '')) { <p class="price__body">{{ text('price', 'body', '', '') }}</p> }
              @if (priceItems().length) {
                <ul class="price__list">
                  @for (line of priceItems(); track $index) {
                    <li>
                      @if (line.title) { <strong>{{ line.title }}</strong> }
                      @if (line.body) { <span class="price__lineBody">{{ line.body }}</span> }
                    </li>
                  }
                </ul>
              }
            </div>
            <div class="price__card">
              @if (text('price', 'subtitle', '', '')) { <p class="price__cardTitle">{{ text('price', 'subtitle', '', '') }}</p> }
              <div class="price__actions">
                <a [routerLink]="text('price', 'actionUrl', '', '/signup')">
                  <nx-button size="lg">{{ text('price', 'actionLabel', '', 'Start a free trial') }}</nx-button>
                </a>
              </div>
            </div>
          </div>
        } @else {
        <div class="price">
          <div class="price__lead">
            <h2 class="type-h2">{{ text('price', 'title', 'platform.price.title', 'Priced per workspace.') }}</h2>
            <p class="price__body">{{ text('price', 'body', 'platform.price.body', '') }}</p>
            <ul class="price__list">
              @for (line of includes; track line) { <li>{{ t(line, '') }}</li> }
            </ul>
          </div>
          <div class="price__card">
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
        }
      </nx-section>

      }

          }
          @case ('gate-nots') {
      <nx-section surface="dark" anchor="limits">
        <div class="limits">
          <div>
            <h2 class="type-h2">{{ text('gate-nots', 'title', 'platform.limits.title', 'What it does not do') }}</h2>
            <p class="limits__body">{{ text('gate-nots', 'body', 'platform.limits.body', '') }}</p>
          </div>
          <ul class="limits__list">
            @for (line of limitsRows(); track $index) {
              <li>{{ line.body || line.title }}</li>
            }
          </ul>
        </div>
      </nx-section>

          }
          @case ('close') {
      <nx-section surface="raised">
        <div class="close">
          <div class="close__lead">
            <p class="close__eyebrow">{{ text('close', 'eyebrow', 'platform.close.eyebrow', 'START HERE') }}</p>
            <h2 class="type-display">{{ text('close', 'title', 'platform.close.title', 'Start with your own workspace') }}</h2>
            <p class="close__body">{{ text('close', 'body', 'platform.close.body', '') }}</p>
          </div>
          <div class="close__side">
            <!-- The block's own action, when the operator gave it one: one way in, in their words, to their address.
                 The trial line and the two template buttons are only what a close block with no words of its own
                 falls back to, so nothing here overrides what the console saved. -->
            @if (text('close', 'actionLabel', '', '')) {
              @if (text('close', 'subtitle', '', '')) { <p class="close__trial">{{ text('close', 'subtitle', '', '') }}</p> }
              <a class="close__cta" [routerLink]="text('close', 'actionUrl', '', '/contact')"><nx-button size="lg">{{ text('close', 'actionLabel', '', '') }}</nx-button></a>
            } @else {
              <p class="close__trial">{{ t('platform.trial', 'Start on a free trial, with no card. Your data stays when it ends.') }}</p>
              <a class="close__cta" routerLink="/signup"><nx-button size="lg" [block]="true">{{ t('platform.hero.cta', 'Start a free trial') }}</nx-button></a>
              <a class="close__cta" routerLink="/contact"><nx-button size="lg" variant="outline" [block]="true">{{ t('platform.talkToUs', 'Talk to us') }}</nx-button></a>
            }
          </div>
        </div>
      </nx-section>
          }
          @case ('gallery') {
      <!-- Full-bleed panels: the picture is the block, the words sit on it, and the screen edge is the frame rather
           than a container. This is the shape the references use and the one the middle was missing. -->
      @if (panelsOf(key); as panels) {
        <div class="showcase">
          @for (panel of panels; track $index; let i = $index) {
            <figure class="showcase__panel" [class.showcase__panel--tall]="i % 2 === 1"
                    [class.showcase__panel--empty]="!mediaOf(key, i)">
              @if (mediaOf(key, i); as media) {
                <img class="showcase__img" [src]="media.image" [alt]="panel.title" loading="lazy" />
              }
              <!-- No picture is a deliberate state, not a gap: a panel about the product carries the operator's own
                   screenshot or it carries nothing. A licensed photograph of somebody's living room standing in for
                   the desk would be the one thing this page must not do. -->
              <div class="showcase__scrim" aria-hidden="true"></div>
              <figcaption class="showcase__words">
                @if (panel.title) { <p class="showcase__title">{{ panel.title }}</p> }
                @if (panel.body) { <p class="showcase__line">{{ panel.body }}</p> }
              </figcaption>
            </figure>
          }
        </div>
      }
          }
          @case ('projects') {
      <!-- A statement, then the screen that proves it. Stacked rather than held: a picture that stays while the words
           scroll past needs more room than these blocks have, and it leaves a band of nothing when the words are short. -->
      @if (stackedOf(key); as blocks) {
      <nx-section surface="raised" [attr.anchor]="key">
        @for (block of blocks; track $index; let i = $index) {
          <div class="stacked" [class.stacked--follow]="i > 0 && (block.title || block.body)">
            @if (block.title) { <h2 class="type-h2 stacked__title">{{ block.title }}</h2> }
            @if (block.body) { <p class="stacked__body">{{ block.body }}</p> }
            @if (block.media; as media) {
              <figure class="stacked__panel">
                <img class="stacked__img" [src]="media.image" [alt]="block.title" loading="lazy" />
              </figure>
            }
          </div>
        }
      </nx-section>
      }
          }
          @default {
            <!-- A block the console has that this page has no layout for yet: the words it carries are shown plainly
                 rather than dropped, so nothing an operator writes is invisible to a visitor. -->
            <nx-section surface="raised" [attr.anchor]="key">
              <div class="close">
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
    }
  `,
  styleUrl: './platform-home.page.scss'
})
export class PlatformHomePage implements OnDestroy {
  readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Whether this page may draw itself yet. The build that writes the served HTML has no reader, so it renders in the
   * default language; a visitor was served that finished page and watched it turn into their own. The page keeps its
   * shape, and no words, until the browser has the reader's dictionary in hand: the initialiser has loaded it before
   * the first render here, so the flip is one frame and never shows another language.
   */
  readonly ready = signal(false);

  private readonly seo = inject(SeoService);
  private readonly meta = inject(Meta);
  private readonly pendingTasks = inject(PendingTasks);

  /**
   * The page the API served when `npm run snapshot:page` last ran, by language. Provided by the build's own config
   * and by nothing else, so in a browser this is null - a visitor reads the live page, never a committed file - and
   * the build reads it instead of the API, which on 17 December it could not reach at all.
   */
  private readonly snapshots = inject(PAGE_SNAPSHOTS, { optional: true });

  /**
   * Whether anything is waiting to read this render. The build has no reader, so there it draws the whole page and
   * the served HTML carries the content a crawler indexes; a browser has one, so it keeps the page back until the
   * reader's own dictionary is in hand and never paints another language first. Written as a question rather than a
   * bare `typeof window` test so the next person to read the constructor sees which case they are in.
   */
  private hasReader(): boolean {
    return typeof window !== 'undefined';
  }

  /**
   * The slides on the page: the operator's, when the API carries them, and the built-in three when it does not.
   * A workspace - or a platform - that has never saved a slide must still have a front page, so the fallback is the
   * whole slider rather than an empty hero.
   */
  /**
   * A stacked block's statements: each item's words, and the screen that item carries when it has one. A block whose
   * words are on the block rather than on an item still reads, so nothing an operator writes is invisible.
   */
  stackedOf(key: string): { title: string; body: string; media: { image: string; video: string | null; poster: string | null } | null }[] {
    const section = this.page()?.sections?.find(s => s.key === key);
    const items = section?.items ?? [];
    const fromItems = items.map((item, i) => ({
      title: item.text?.['title'] ?? '', body: item.text?.['body'] ?? '', media: this.mediaOf(key, i)
    }));
    if (fromItems.length) return fromItems;
    const title = section?.text?.['title'] ?? '';
    const body = section?.text?.['body'] ?? '';
    return title || body ? [{ title, body, media: this.blockMedia(key) }] : [];
  }

  /**
   * Whether the slide on screen carries a picture or a video, which is what the page's one illustration note speaks
   * to. Asking whether any slide had a picture put the note under an empty band whenever the open slide was the
   * imageless one.
   */
  readonly heroHasPicture = computed(() => {
    const slide = this.slides()[this.index()];
    return !!slide && (!!slide.image || !!slide.video);
  });

  /** The small line above the title: the operator's own when he wrote one, the designed one when he did not. */
  readonly heroEyebrow = computed(() => {
    const hero = this.page()?.sections?.find(section => section.key === 'hero');
    return (hero?.text?.['eyebrow'] ?? '').trim() || this.t('platform.hero.eyebrow', 'FOR REAL ESTATE BROKERAGES');
  });

  readonly slides = computed<Slide[]>(() => {
    const hero = this.page()?.sections?.find(section => section.key === 'hero');
    const fromPage = hero?.items ?? [];
    if (fromPage.length) {
      return fromPage.map((item, i) => ({
        key: item.id ?? `page-slide-${i}`,
        // A slide's picture is stored on the item as `imageUrl`; `media` is the block's own field and is empty on an
        // item. Reading only media here left every stored slide without a picture, and a slide with no picture still
        // counted as one, so the page showed the illustration note under an empty band.
        image: item.media?.type === 'video' ? '' : (item.media?.url ?? item.imageUrl ?? ''),
        video: item.media?.type === 'video' ? item.media?.url ?? null : null,
        poster: item.media?.posterUrl ?? null,
        title: item.text?.['title'] ?? '',
        body: item.text?.['body'] ?? '',
        // A slide carries its button in `label` and its link on the item itself. `actionLabel` and `actionUrl` are the
        // block's own fields, not the item's: reading them here left the button with no text and sent every slide to
        // /signup instead of the address the operator gave it.
        actionLabel: (item.text?.['label'] ?? '').trim() || this.t('platform.hero.cta', 'Start a free trial'),
        url: (item.url ?? '').trim() || '/signup',
        isAnchor: (item.url ?? '').trim().startsWith('#')
      }));
    }
    // A hero the operator has written but not filled with slides is one slide of his own words. The three built-in
    // slides are the designed default for a page nobody has written yet; they must never stand in front of what he
    // typed, because the console shows him his own words and the page has to agree with the console.
    const typed = hero?.text ?? {};
    const title = (typed['title'] ?? '').trim();
    const body = (typed['body'] ?? '').trim();
    if (title || body) {
      const media = hero?.media ?? null;
      const video = media?.type === 'video' ? media.url ?? null : null;
      const actionUrl = (typed['actionUrl'] ?? '').trim();
      return [{
        key: 'operator-hero',
        image: video ? '' : media?.url || PLATFORM_SLIDES[0].image,
        video,
        poster: media?.posterUrl ?? null,
        title,
        body,
        actionLabel: (typed['actionLabel'] ?? '').trim() || this.t('platform.hero.cta', 'Start a free trial'),
        url: actionUrl || '/signup',
        isAnchor: actionUrl.startsWith('#')
      }];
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

  /**
   * The carousel opens on a slide that has a picture. A slide the operator saved without one still exists, but
   * nothing makes it the first thing a visitor sees.
   */
  private readonly openOnPicture = effect(() => {
    const slides = this.slides();
    if (!slides.length) return;
    const current = slides[this.index()];
    if (current && (current.image || current.video)) return;
    const firstWithPicture = slides.findIndex(slide => slide.image || slide.video);
    if (firstWithPicture >= 0 && firstWithPicture !== this.index()) this.index.set(firstWithPicture);
  });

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
  /**
   * Which layout a block gets. The console creates a block under the kind the API offers it, so a block made as a
   * showcase arrives with the key "showcase" and the block that was already there is called "gallery": two names for
   * one layout. This maps both to the case that draws it, so the operator's new block is not rendered as plain text.
   */
  private static readonly LAYOUT_FOR: Record<string, string> = { showcase: 'gallery', pinned: 'projects' };

  layoutOf(key: string): string {
    const kind = this.page()?.sections?.find(section => section.key === key)?.kind ?? '';
    return PlatformHomePage.LAYOUT_FOR[key] ?? PlatformHomePage.LAYOUT_FOR[kind] ?? key;
  }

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

  /**
   * The panels a gallery block draws. A block the operator added arrives with no items - only the words he typed -
   * and it still has to be a full-bleed panel on the page rather than a gap where his block is.
   */
  panelsOf(key: string): { title: string; body: string; label: string; value: string }[] | null {
    const rows = this.rows(key);
    if (rows?.length) return rows;
    const words = this.page()?.sections?.find(section => section.key === key)?.text;
    const title = (words?.['title'] ?? '').trim();
    const body = (words?.['body'] ?? '').trim();
    return title || body ? [{ title, body, label: '', value: '' }] : rows;
  }

  /** Whether any panel in a block carries a picture, which is the only case the illustration note speaks to. */
  anyPicture(key: string): boolean {
    const section = this.page()?.sections?.find(s => s.key === key);
    return !!section?.media?.url || !!section?.items?.some(item => !!item.media?.url);
  }

  /** The picture an item carries, if it carries one. */
  mediaOf(key: string, index: number): { image: string; video: string | null; poster: string | null } | null {
    const item = this.page()?.sections?.find(section => section.key === key)?.items?.[index];
    const media = item?.media;
    if (!media?.url) return null;
    return media.type === 'video'
      ? { image: '', video: media.url, poster: media.posterUrl ?? null }
      : { image: media.url, video: null, poster: media.posterUrl ?? null };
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
  /** The price block's own lines, when the operator has written them. */
  readonly priceItems = computed(() => this.rows('price') ?? []);

  /**
   * Any word the operator typed on the price block, including the card's own title and the button's label. While
   * there are none, the built-in layout stands in; the moment there are, the block renders his words and none of the
   * built-in copy, whether or not he wrote items as well.
   */
  readonly priceHasWords = computed(() =>
    !!this.text('price', 'title', '', '') || !!this.text('price', 'body', '', '') ||
    !!this.text('price', 'subtitle', '', '') || !!this.text('price', 'actionLabel', '', '') ||
    this.priceItems().length > 0);

  readonly priceShown = computed(() => !!this.offer() || this.priceHasWords());

  readonly counter = computed(() => {
    const total = this.slides().length;
    const current = Math.min(this.index() + 1, total);
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  constructor() {
    // In the browser the page waits for the frame after the first render, so the reader's dictionary is in hand
    // before any of its words are painted. The build has no reader, and there the page is drawn: the HTML it writes
    // is what a crawler indexes, and for two days it carried nothing but the loading line because this hook never
    // runs outside a browser. See hasReader() for why the two cases differ.
    afterNextRender(() => this.ready.set(true));
    if (!this.hasReader()) this.ready.set(true);
    this.start();
    void this.loadPage();
    this.applySeo();
  }

  /**
   * The page the operator saved. This is what makes the console worth having: what they write there is what a
   * visitor reads here, in the visitor's language, in their order, with their pictures. A read that fails leaves
   * the page exactly as this file writes it, so the page is never empty and a build never fails on it.
   */
  private async loadPage(): Promise<void> {
    // The page is whole before this read starts. In a browser the built-in page paints at once and the saved page
    // replaces it in place when the API answers, so nothing a reader sees waits on this read: it is given two
    // seconds and let go, and the designed page stands if the answer comes later.
    //
    // The build is not that: whatever it writes is the page a crawler keeps and the page a first paint shows, so a
    // read abandoned after two seconds writes the designed defaults as though they were the operator's page. That is
    // what shipped on 16 December - the live HTML carried five built-in limits while the same page in a browser
    // carried the operator's eight - because the production API took longer than two seconds from the build machine.
    //
    // While prerendering the read is therefore retried, three times with a growing pause and a generous timeout on
    // each, because a build machine's first call to a cold API can take longer than any single attempt allows. If all
    // three fail the build continues rather than stopping the release, and says in the log - in those words - that
    // the page shipped with the designed defaults. A build that stops is a deploy nobody gets; a build that ships
    // the default page and says so is one somebody can fix. The distinction has to be visible in the log, not left
    // to be discovered by diffing character counts.
    //
    // That retry is the fallback now, not the plan. On 17 December the build machine could not reach the API at all -
    // three attempts of thirty seconds, classified transport-failure in /prerender-status.json - while the API
    // answered everybody else, so retrying harder was never going to help. The page is therefore read from the
    // committed snapshot first (npm run snapshot:page), and the API is asked only for a language that has no
    // snapshot. Whichever of the two produced the page, the document this build writes says which, and how old a
    // snapshot was when it was used.
    const prerendering = !this.hasReader();
    const done = this.pendingTasks.add();
    let released = false;
    const release = (): void => { if (!released) { released = true; done(); } };
    const within = <T>(ms: number, onLate: () => T): Promise<T> =>
      new Promise<T>((resolve, reject) => setTimeout(() => { try { resolve(onLate()); } catch (error) { reject(error); } }, ms));
    const pause = (ms: number): Promise<void> => new Promise<void>(resolve => setTimeout(resolve, ms));
    const ATTEMPTS = 3;
    const ATTEMPT_MS = 30_000;
    try {
      if (!prerendering) {
        const page = await Promise.race([this.pages.readPublic(this.language.current()), within(2_000, () => null)]);
        if (page?.sections?.length) this.page.set(page);
        return;
      }
      // The committed snapshot first. It is what makes this build independent of a network it does not control, and
      // it is also what makes the HTML reproducible from the commit: the same files in, the same page out. A language
      // with no snapshot behaves exactly as this build did before - ask the API, and if that fails, ship the designed
      // page and say so - so deleting the files is a supported way to go back to the old behaviour.
      const lang = this.language.current();
      const snapshot = this.snapshots?.[lang];
      if (snapshot?.page?.sections?.length) {
        this.page.set(snapshot.page);
        this.reportSnapshot(lang, snapshot);
        return;
      }
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        try {
          const page = await Promise.race([
            this.pages.readPublic(this.language.current()),
            within(ATTEMPT_MS, () => { throw new Error(`no answer within ${ATTEMPT_MS / 1000} seconds`); })
          ]);
          // An answer that carries no sections is still an answer: the platform has saved nothing yet, and the
          // designed page is the correct page.
          if (page?.sections?.length) this.page.set(page);
          this.reportLiveRead(lang, page?.sections?.length ?? 0);
          return;
        } catch (error) {
          lastError = error;
          if (attempt < ATTEMPTS) await pause(attempt * 2_000);
        }
      }
      const url = this.pages.publicPageUrl(this.language.current());
      // What leaves this process for the public file is a category, not the transport's own words: an upstream error
      // can carry the full request URL and whatever else it chose to include, and none of that belongs in a document
      // anyone can fetch. The exact error stays in the build log below, which only we can read.
      const kind = ((): string => {
        const status = (lastError as { status?: number })?.status;
        const message = String((lastError as Error)?.message ?? lastError);
        if (/no answer within/i.test(message)) return 'timeout';
        if (status === 0) return 'transport-failure';
        if (typeof status === 'number' && status > 0) return 'non-200';
        return 'unknown';
      })();
      const reason = {
        status: 'degraded',
        route: 'platform page',
        attempts: ATTEMPTS,
        attemptMs: ATTEMPT_MS,
        kind,
        at: new Date().toISOString()
      };
      // The build log is where a degraded build says so in full, and nobody on this side can read Vercel's log. So
      // the category goes into the document the build wrote, as a meta tag: invisible to a reader, one curl away for
      // us, and impossible to separate from the HTML it describes.
      this.meta.addTag({ name: 'prerender-status', content: JSON.stringify(reason) });
      console.error(
        `platform-home: THE PAGE SHIPPED WITH THE DESIGNED DEFAULTS. ${url} `
        + `could not be read in ${ATTEMPTS} attempts, classified ${kind} (full error: ${(lastError as Error)?.message ?? lastError}), `
        + `and there is no committed snapshot for ${lang} to stand in for it. `
        + 'The HTML this build wrote carries the built-in page, not the page the operator saved, so the served page '
        + 'and the page a browser shows are different pages. The build continued on purpose so the release is not '
        + 'stopped by a page read; treat this build as degraded and run npm run snapshot:page, which removes the '
        + 'dependency on this build reaching the API at all.'
      );
    } finally {
      release();
    }
  }

  /**
   * Says, in the build log and in the document it wrote, that the page came from the committed snapshot and how old
   * that snapshot is. The age is the whole point: a snapshot with no date is a trap, and a build that cannot say
   * whether the crawler is reading yesterday's page is a build nobody can trust to be current.
   */
  private reportSnapshot(lang: string, snapshot: PageSnapshot): void {
    const ageHours = snapshotAgeHours(snapshot);
    const status = {
      status: 'snapshot',
      route: 'platform page',
      lang,
      source: 'snapshot',
      sections: snapshot.page.sections.length,
      snapshotFetchedAt: snapshot.fetchedAt,
      snapshotAgeHours: ageHours,
      snapshotSource: snapshot.source,
      stale: ageHours === null || ageHours > SNAPSHOT_STALE_HOURS,
      at: new Date().toISOString()
    };
    this.meta.addTag({ name: 'prerender-status', content: JSON.stringify(status) });
    console.log(
      `platform-home: the page came from the committed snapshot for ${lang}, fetched ${describeAge(ageHours)} ago `
      + `(${snapshot.fetchedAt}, ${snapshot.page.sections.length} sections, read from ${snapshot.source}). `
      + 'This build did not ask the API for it. Run npm run snapshot:page to refresh it.'
    );
    if (status.stale) {
      console.warn(
        `platform-home: that snapshot is ${describeAge(ageHours)} old. The page it carries is the operator's, not the `
        + 'designed one, so shipping it is right - but if the page has been edited since, the crawler and the first '
        + 'paint are reading the older words until somebody runs npm run snapshot:page.'
      );
    }
  }

  /**
   * The other half of the same diagnostic: this build did reach the API, so the HTML carries the page it read now
   * rather than a committed copy. Written down for the same reason - the served document should say which of the two
   * produced it, not leave the answer to be guessed from character counts.
   */
  private reportLiveRead(lang: string, sections: number): void {
    const status = {
      status: 'ok', route: 'platform page', lang, source: 'api', sections, at: new Date().toISOString()
    };
    this.meta.addTag({ name: 'prerender-status', content: JSON.stringify(status) });
    console.log(`platform-home: the page was read from the API during this build (${lang}, ${sections} sections).`);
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
    // The page carries its words per language, so it is read again in the language just picked.
    await this.loadPage();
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
    }, Math.max(2, PLATFORM_SLIDE_SECONDS) * 1000);
  }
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
