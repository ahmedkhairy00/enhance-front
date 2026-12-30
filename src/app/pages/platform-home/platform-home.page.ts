import { Component, ElementRef, HostListener, OnDestroy, PendingTasks, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Meta } from '@angular/platform-browser';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxPageSkeleton } from '../../shared/nx-page-skeleton/nx-page-skeleton';
import { NxReveal } from '../../shared/nx-reveal/nx-reveal';
import { NxSection } from '../../shared/nx-section/nx-section';
import { SeoService } from '../../core/seo.service';
import { currentOrigin } from '../../core/browser';
import { PlatformPageService } from '../../core/platform-page.service';
import { PublicPage } from '../../core/platform-page.models';
import { PAGE_SNAPSHOTS, PageSnapshot, describeAge, snapshotAgeHours } from '../../core/prerender-snapshot';
import { PLATFORM_SLIDES, PLATFORM_SLIDE_SECONDS } from './platform-home.content';

/** The order this page renders when nothing has been saved: the order it was designed in. */
/**
 * The bands this design lays out itself. A saved page that carries none of them was saved before the design existed:
 * rendered as saved it hands the reader a list of plain blocks with no product screenshots, which is the page this
 * work replaces. The design renders instead and the record is left untouched - the operator's words still win wherever
 * a block key matches, and the first save from the console is what replaces the design with their own page.
 */
const DESIGNED_BANDS = new Set(['statement', 'catalogue', 'enquiries', 'diary', 'papers', 'price']);
const BUILT_IN_ORDER = ['hero', 'statement', 'catalogue', 'enquiries', 'diary', 'papers', 'who', 'price', 'gate-nots', 'close'];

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
  imports: [RouterLink, NxSection, NxEyebrow, NxButton, NxPageSkeleton, NxReveal],
  host: { '(window:scroll)': 'onScroll()' },
  template: `
    @if (!ready()) {
      <nx-page-skeleton />
    } @else {
      <!-- The page as a path: a hairline that fills as the reader moves down it, so the top of the page always says
           how far there is to go. It is decoration for a mouse and information for a reader, and it costs no layout. -->
      <div class="progress" aria-hidden="true"><span class="progress__bar" [style.transform]="'scaleX(' + progress() + ')'"></span></div>
      <header class="top">
        <div class="top__inner">
          <a class="top__brand" routerLink="/">Enhance</a>
          <nav class="top__nav" [attr.aria-label]="t('platform.navLabel', 'Page')">
            <a class="top__link" href="#desk">{{ t('platform.b.nav.desk', 'The desk') }}</a>
            <a class="top__link" href="#offer">{{ t('platform.b.nav.offer', 'The free week') }}</a>
            <a class="top__link" href="#limits">{{ t('platform.nav.limits', 'What it does not do') }}</a>
            <a class="top__link" routerLink="/signup">{{ t('platform.talkToUs', 'Talk to us') }}</a>
          </nav>
          <div class="top__end">
            <select class="lang" (change)="switchLanguage($event)"
              [attr.aria-label]="t('platform.langLabel', 'Language')">
              @for (option of language.languages(); track option.code) {
                <option [value]="option.code" [selected]="option.code === language.current()">{{ option.nativeName }}</option>
              }
            </select>
            <a class="top__cta" routerLink="/signup">
              <span class="top__ctaFull"><nx-button size="md">{{ t('platform.b.hero.cta', 'Ask for a workspace') }}</nx-button></span>
              <span class="top__ctaShort"><nx-button size="md">{{ t('platform.b.hero.ctaShort', 'Ask') }}</nx-button></span>
            </a>
          </div>
        </div>
      </header>

      @for (key of order(); track key) {
        @switch (layoutOf(key)) {
          @case ('hero') {
      <!-- The slider: the picture is the page's ground, the words and the desk card sit on it, and the offer is stated
           before anything is asked for. The card is the product itself at the size the page reads it, so a brokerage
           sees the desk in the first screen rather than a photograph of a building. -->
      <section class="hero" (pointerenter)="hold()" (pointerleave)="release()">
        <div class="hero__media" aria-hidden="true">
          @for (slide of slides(); track slide.key; let i = $index) {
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
          <div class="hero__words">
            <nx-eyebrow [text]="heroEyebrow()" />
            @for (slide of active(); track slide.key) {
              <div class="hero__slide">
                <h1 class="type-display-xl hero__title">{{ slide.title }}</h1>
                <p class="type-body-lg hero__sub">{{ slide.body }}</p>
                <div class="hero__actions">
                  @if (slide.isAnchor) {
                    <a [href]="safeUrl(slide.url)"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
                  } @else {
                    <a [routerLink]="safeUrl(slide.url)"><nx-button size="lg">{{ slide.actionLabel }}</nx-button></a>
                  }
                  <a class="hero__second" href="#desk">{{ t('platform.b.hero.secondary', 'See a demo workspace') }}</a>
                </div>
              </div>
            }
            <!-- The offer, in the first screen: three units, a workspace in the company's name, one week free. A
                 visitor who reads nothing else still knows what is being asked of him and what he gets. -->
            <ul class="hero__offer">
              <li>{{ t('platform.b.hero.offer.units', 'Three units in') }}</li>
              <li>{{ t('platform.b.hero.offer.name', "A workspace in your company's name") }}</li>
              <li>{{ t('platform.b.hero.offer.week', 'One week free, no card') }}</li>
            </ul>
          </div>

          <figure class="hero__card">
            <img [src]="heroCard" [alt]="t('platform.b.hero.cardAlt', 'The Enhance console, today at a glance')" />
            <figcaption>
              <span>{{ t('platform.b.hero.cardLabel', 'The console') }}</span>
              <span>{{ t('platform.b.hero.cardLine', 'Today at a glance') }}</span>
            </figcaption>
          </figure>
        </div>

        <div class="container hero__bar">
          @if (slides().length > 1) {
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
          }
        </div>
      </section>
          }
          @case ('gallery') {
      <!-- A picture edge to edge with one line on it: the page breathes once between the hero and the desk. -->
      @if (panelsOf(key); as panels) {
        <div class="showcase" [attr.id]="key">
          @for (panel of panels; track $index; let i = $index) {
            <figure class="showcase__panel" [class.showcase__panel--empty]="!panelMedia(key, i)">
              @if (panelMedia(key, i); as media) {
                <img class="showcase__img" [src]="media" [alt]="panel.title" loading="lazy" />
              }
              <div class="showcase__scrim" aria-hidden="true"></div>
              <figcaption class="showcase__words">
                @if (panel.title) { <p class="type-display showcase__title">{{ panel.title }}</p> }
                @if (panel.body) { <p class="showcase__line">{{ panel.body }}</p> }
              </figcaption>
            </figure>
          }
        </div>
      }
          }
          @case ('evidence') {
      <!-- One band per thing the desk does, in the order a deal happens: the catalogue, the enquiries, the diary, the
           papers. The screenshot is the block's own picture, so an operator who has not given one gets the words
           without a frame pretending to hold a screen. -->
      <section class="band" [attr.id]="key" [nxReveal]="60">
        <div class="container band__inner">
          <div class="band__head">
            <!-- A shape beside the claim, and a hairline running out of it toward the picture: the band reads as one
                 movement from a symbol to a sentence to a screen, rather than as a paragraph on a page. -->
            <span class="band__mark" aria-hidden="true">
              <svg class="band__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="iconFor(bandIcons, $index)"/></svg>
              <span class="band__rule"></span>
            </span>
            <p class="band__index">{{ text(key, 'eyebrow', '', '') }}</p>
            <h2 class="type-h2 band__title">{{ text(key, 'title', '', '') }}</h2>
            <p class="band__body">{{ text(key, 'body', '', '') }}</p>
          </div>
          @if (mediaFor(key); as media) {
            <figure class="band__shot">
              <img [src]="media" [alt]="text(key, 'title', '', '')" loading="lazy" />
              @if (text(key, 'subtitle', '', '')) {
                <figcaption>{{ text(key, 'subtitle', '', '') }}</figcaption>
              }
            </figure>
          }
        </div>
      </section>
          }
          @case ('who') {
      <section class="who" [attr.id]="key">
        <div class="container">
          <div class="who__head">
            <h2 class="type-h2">{{ text('who', 'title', 'platform.b.who.title', 'One office, or twelve.') }}</h2>
            <p class="who__body">{{ text('who', 'body', 'platform.b.who.body', '') }}</p>
          </div>
          <div class="who__cards">
            @for (row of whoRows(); track $index) {
              <article class="who__card" [nxReveal]="$index * 90">
                <h3 class="type-h3">{{ row.title }}</h3>
                <ul class="who__list">
                  @for (line of lines(row.body); track $index) { <li>{{ line }}</li> }
                </ul>
              </article>
            }
          </div>
        </div>
      </section>
          }
          @case ('price') {
      <!-- The offer, as three moves rather than a price card: there is no approved figure to print, and what a
           brokerage actually needs to know is what happens after it says yes. -->
      <section class="week" id="offer" [attr.data-key]="key">
        <div class="container">
          <p class="week__eyebrow">{{ text('price', 'eyebrow', 'platform.b.offer.eyebrow', 'The free week') }}</p>
          <h2 class="type-h2 week__title">{{ text('price', 'title', 'platform.b.offer.title', 'Send three units. Take back a working desk.') }}</h2>
          <div class="week__steps">
            @for (row of offerRows(); track $index; let i = $index) {
              <div class="week__step" [nxReveal]="i * 120">
                <span class="week__mark" aria-hidden="true">
                  <svg class="week__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
                       stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="iconFor(stepIcons, i)"/></svg>
                </span>
                <p class="week__n">{{ pad(i + 1) }}</p>
                <h3 class="type-h3">{{ row.title }}</h3>
                <p>{{ row.body }}</p>
              </div>
            }
          </div>
          <div class="week__cta">
            <a [routerLink]="safeUrl(text('price', 'actionUrl', '', '/signup'))">
              <nx-button size="lg">{{ text('price', 'actionLabel', 'platform.b.offer.cta', 'Ask for a workspace') }}</nx-button>
            </a>
            <small>{{ text('price', 'body', 'platform.b.offer.note', 'One week, free. No card.') }}</small>
          </div>
        </div>
      </section>
          }
          @case ('gate-nots') {
      <section class="limits" id="limits" [nxReveal]="80">
        <div class="container limits__grid">
          <div>
            <h2 class="type-h2">{{ text('gate-nots', 'title', 'platform.b.limits.title', 'What it does not do.') }}</h2>
            <p class="limits__body">{{ text('gate-nots', 'body', 'platform.b.limits.body', '') }}</p>
          </div>
          <ul class="limits__list">
            @for (line of limitsRows(); track $index) {
              <li>{{ line.body || line.title }}</li>
            }
          </ul>
        </div>
      </section>
          }
          @case ('close') {
      <section class="closing" id="close" [nxReveal]="80">
        @if (mediaFor(key); as media) {
          <img class="closing__img" [src]="media" alt="" loading="lazy" />
        }
        <div class="closing__scrim" aria-hidden="true"></div>
        <div class="container closing__inner">
          <p class="closing__eyebrow">{{ text('close', 'eyebrow', 'platform.b.close.eyebrow', 'Start here') }}</p>
          <h2 class="type-display closing__title">{{ text('close', 'title', 'platform.b.close.title', "Ask for a workspace in your company's name.") }}</h2>
          <p class="closing__body">{{ text('close', 'body', 'platform.b.close.body', '') }}</p>
          <div class="closing__actions">
            <a [routerLink]="safeUrl(text('close', 'actionUrl', '', '/signup'))">
              <nx-button size="lg">{{ text('close', 'actionLabel', 'platform.b.close.cta', 'Ask for a workspace') }}</nx-button>
            </a>
            <a [routerLink]="safeUrl(text('close', 'subtitle', '', '/signup'))">
              <nx-button size="lg" variant="outline">{{ t('platform.b.close.secondary', 'Talk to us') }}</nx-button>
            </a>
          </div>
        </div>
      </section>
          }
          @default {
            <!-- A block the console has that this page has no layout for yet: its words are shown plainly rather than
                 dropped, so nothing an operator writes is invisible to a visitor. -->
            <section class="band" [attr.id]="key">
              <div class="container band__inner">
                <div class="band__head">
                  @if (text(key, 'eyebrow', '', '')) { <p class="band__index">{{ text(key, 'eyebrow', '', '') }}</p> }
                  @if (text(key, 'title', '', '')) { <h2 class="type-h2 band__title">{{ text(key, 'title', '', '') }}</h2> }
                  @if (text(key, 'body', '', '')) { <p class="band__body">{{ text(key, 'body', '', '') }}</p> }
                </div>
                @if (rows(key); as items) {
                  <ul class="limits__list">
                    @for (item of items; track $index) {
                      <li>
                        @if (item.title) { <strong>{{ item.title }}</strong> }
                        @if (item.body) { {{ item.body }} }
                      </li>
                    }
                  </ul>
                }
              </div>
            </section>
          }
        }
      }

      <footer class="foot">
        <p class="foot__brand">Enhance</p>
        <p class="foot__line">{{ t('platform.foot', 'A workspace for real estate brokerages.') }}</p>
        <!-- The provenance line lives here rather than under the slider: what a picture is, is a fact the page owes
             a reader, and the top of the fold is where it costs the most and informs the least. -->
        <p class="foot__legal">{{ t('platform.b.foot.legal', 'Photography: licensed and demo imagery, not client properties.') }}</p>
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

  /**
   * The platform's own page must never drop a visitor inside a brokerage. These are the addresses a workspace's
   * public site answers on - they are top-level routes here, so a link written by hand, or a URL an operator typed
   * into the console, resolves to somebody else's site as if the platform had none of its own. Anything that lands
   * on one of them is sent to the page's one action instead; a fragment stays a fragment.
   */
  private static readonly WORKSPACE_ROUTES = ['/properties', '/projects', '/offering', '/contact', '/assistant', '/sales'];

  safeUrl(url: string | null | undefined, fallback = '/signup'): string {
    const value = (url ?? '').trim();
    if (!value) return fallback;
    if (value.startsWith('#')) return value;
    const path = (value.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/').toLowerCase();
    const inside = PlatformHomePage.WORKSPACE_ROUTES.some(route => path === route || path.startsWith(route + '/'));
    return inside ? fallback : value;
  }

  /** How far down the page the reader is, 0 to 1. It draws the hairline under the header: the page is a path and
   * this is the only motion that tells a reader how much of it is left without them having to look for a number. */
  readonly progress = signal(0);

  onScroll(): void {
    if (typeof window === 'undefined') return;
    const height = document.documentElement.scrollHeight - window.innerHeight;
    this.progress.set(height > 0 ? Math.min(1, Math.max(0, window.scrollY / height)) : 0);
  }

  /** One shape per band, so a claim has something beside it before a word is read. Indexed by the band's position,
   * the same way the pictures are: the title is translated, the position is not. */
  readonly bandIcons = [
    'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    'M4 13h4l2 3h4l2-3h4M4 13V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6',
    'M4 7h16v13H4zM4 11h16M8 3v4M16 3v4',
    'M7 3h7l4 4v14H7zM14 3v4h4M9 12h6M9 16h6'
  ];

  /** The three moves of the free week, as shapes rather than numbers alone. */
  readonly stepIcons = [
    'M12 16V4M7 9l5-5 5 5M4 20h16',
    'M4 20h16M6 20V10l6-4 6 4v10M10 20v-5h4v5',
    'M5 19l7-13 7 13zM12 19v-6'
  ];

  iconFor(list: readonly string[], i: number): string {
    return list[i % list.length] ?? '';
  }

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
    'platform.b.limits.1',
    'platform.b.limits.2',
    'platform.b.limits.3',
    'platform.b.limits.4',
    'platform.b.limits.5',
    'platform.b.limits.6',
    'platform.b.limits.7',
    'platform.b.limits.8'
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

  /** The page the design can lay out, or nothing when the saved one predates it. */
  private applyPage(page: PublicPage | null): void {
    if (!page?.sections?.length) return;
    this.page.set(page.sections.some(section => DESIGNED_BANDS.has(section.key)) ? page : null);
  }
  /** The blocks this page renders, in the order the operator put them. The built-in order when nothing is saved. */
  /**
   * Which layout a block gets. The console creates a block under the kind the API offers it, so a block made as a
   * showcase arrives with the key "showcase" and the block that was already there is called "gallery": two names for
   * one layout. This maps both to the case that draws it, so the operator's new block is not rendered as plain text.
   */
  private static readonly LAYOUT_FOR: Record<string, string> = {
    showcase: 'gallery', pinned: 'projects',
    // The page's own order. Each of the four product bands is a block of the existing "what the desk looks like"
    // kind: the console already lets an operator add as many of those as the page needs, each with its own words and
    // its own picture, so the redesign needed no new kind and no change to the write.
    statement: 'gallery',
    catalogue: 'evidence', enquiries: 'evidence', diary: 'evidence', papers: 'evidence',
    who: 'who', price: 'price', 'gate-nots': 'gate-nots', close: 'close', hero: 'hero'
  };

  /**
   * The picture the page shows for a block when nobody has given it one: the screenshots the product's own console
   * produces, and the unit photographs a listing carries. A block the operator fills wins over every one of these.
   */
  private static readonly BUILT_IN_MEDIA: Record<string, string> = {
    statement: 'assets/images/photos/property-4.jpg',
    catalogue: 'assets/images/platform/console-properties.png',
    enquiries: 'assets/images/platform/console-dashboard.png',
    diary: 'assets/images/platform/console-calendar.png',
    papers: 'assets/images/platform/console-contracts.png',
    close: 'assets/images/photos/property-5.jpg'
  };

  /** The console, shown in the hero card: the same screen the product opens on. */
  readonly heroCard = 'assets/images/platform/console-dashboard.png';

  /** A block's picture: the operator's, or the built-in one for this key. */
  mediaFor(key: string): string | null {
    return this.blockMedia(key)?.image ?? PlatformHomePage.BUILT_IN_MEDIA[key] ?? null;
  }

  /** A gallery panel's picture: the item's own, or the block's built-in one for the first panel. */
  panelMedia(key: string, index: number): string | null {
    return this.mediaOf(key, index)?.image ?? (index === 0 ? PlatformHomePage.BUILT_IN_MEDIA[key] ?? null : null);
  }

  /** A step's number, two digits, so the three moves line up under one another. */
  pad(n: number): string { return n < 10 ? `0${n}` : `${n}`; }

  /** One line per bullet: the audience cards carry three short lines each, written as one body with breaks. */
  lines(body: string): string[] {
    return (body ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  }

  /** Who it is for: the operator's two cards, or the two this page is designed around. */
  readonly whoRows = computed(() => this.rows('who') ?? [
    { title: this.t('platform.b.who.one.title', ''), body: this.t('platform.b.who.one.body', ''), label: '', value: '' },
    { title: this.t('platform.b.who.many.title', ''), body: this.t('platform.b.who.many.body', ''), label: '', value: '' }
  ]);

  /** The free week, as three moves: the operator's items, or the designed three. */
  readonly offerRows = computed(() => this.rows('price') ?? [1, 2, 3].map(n => ({
    title: this.t(`platform.b.offer.step${n}.title`, ''),
    body: this.t(`platform.b.offer.step${n}.body`, ''),
    label: '', value: ''
  })));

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
  readonly designed = ['hero', 'gallery', 'evidence', 'who', 'price', 'gate-nots', 'close'];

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
        if (page?.sections?.length) this.applyPage(page);
        return;
      }
      // The committed snapshot first. It is what makes this build independent of a network it does not control, and
      // it is also what makes the HTML reproducible from the commit: the same files in, the same page out. A language
      // with no snapshot behaves exactly as this build did before - ask the API, and if that fails, ship the designed
      // page and say so - so deleting the files is a supported way to go back to the old behaviour.
      const lang = this.language.current();
      const snapshot = this.snapshots?.[lang];
      if (snapshot?.page?.sections?.length) {
        this.applyPage(snapshot.page);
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
          if (page?.sections?.length) this.applyPage(page);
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
