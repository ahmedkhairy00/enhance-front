import { Component, ElementRef, HostListener, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../nx-button/nx-button';
import { NxEyebrow } from '../nx-eyebrow/nx-eyebrow';

export interface HeroSlide {
  imageUrl: string;
  caption?: string | null;
}

/** The three shapes a hero can take. The admin picks one; nothing about the data decides it any more. */
export type HeroType = 'slider' | 'video' | 'basic';

export interface HeroSettings {
  isConfigured: boolean;
  eyebrow: string;
  headline: string;
  subline: string;
  primary: { label: string; url: string };
  secondary?: { label: string; url: string } | null;
  videoUrl?: string | null;
  intervalMs: number;
  slides: HeroSlide[];
  /** Saved by the admin. Null on a workspace that has never chosen, which keeps the inference below. */
  type?: HeroType | string | null;
}

/**
 * The hero: one photograph behind the words, a scrim over it so the text stays readable, a line of copy that
 * breaks into three with the middle line set in italic gold, and the slide controls floating over the photo.
 *
 * Every sentence here comes from the dictionary or from the workspace's own hero settings in the current
 * language. Nothing is typed into this component, so an Arabic page cannot inherit an English sentence from the
 * composed default content, and a workspace that has never written its hero still reads in its own language.
 */
@Component({
  selector: 'nx-hero',
  imports: [RouterLink, NxButton, NxEyebrow],
  template: `
    <section class="hero">
      <div class="hero__media" aria-hidden="true">
        @if (videoUrl()) {
          <!-- The first slide stays behind the video, so a file that is slow or broken leaves the photograph in
               place instead of an empty band. The poster attribute covers the wait before the first frame. -->
          <img class="hero__img is-active" [src]="posterUrl()" alt="" loading="eager" fetchpriority="high" />
          <!-- [muted] as a property, not the muted attribute: an element built by the framework keeps the
               attribute but not the muted state, and an unmuted video is what the browser refuses to autoplay. -->
          <video class="hero__video" [src]="videoUrl()!" [muted]="true" [attr.poster]="posterUrl()"
            autoplay loop playsinline></video>
        } @else {
          @for (slide of shownSlides(); track slide.imageUrl; let i = $index) {
            <img class="hero__img" [class.is-active]="i === index()" [src]="slide.imageUrl" alt=""
              [attr.loading]="i === 0 ? 'eager' : 'lazy'" [attr.fetchpriority]="i === 0 ? 'high' : 'low'" />
          }
        }
      </div>
      <div class="hero__scrim" aria-hidden="true"></div>

      <!-- The visitor's own switch. It names the type that is rendering and changes it for this visit only:
           nothing is stored, so a reload goes back to the type the workspace saved. -->
      <div class="hero__switch">
        @if (switchable()) {
          <button class="hero__pill" type="button" [attr.aria-expanded]="menuOpen()" aria-haspopup="true"
            [attr.aria-label]="switchLabel()" (click)="toggleMenu()">
            <span class="hero__pill-dot" aria-hidden="true"></span>
            <span class="hero__pill-text">{{ typeName() }}</span>
            <!-- Drawn rather than typed: the ⌄ glyph sits on its own baseline and never lines up with the words. -->
            <span class="hero__pill-caret" aria-hidden="true">
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"
                stroke-linecap="round" stroke-linejoin="round"><path d="M2.75 4.5 6 7.75 9.25 4.5" /></svg>
            </span>
          </button>
          @if (menuOpen()) {
            <ul class="hero__menu" role="menu" [attr.aria-label]="switchLabel()">
              @for (option of availableTypes(); track option.value) {
                <li role="none">
                  <button class="hero__menu-item" type="button" role="menuitemradio"
                    [attr.aria-checked]="heroType() === option.value" (click)="choose(option.value)">
                    <span>{{ t(option.labelKey, option.label) }}</span>
                    <span class="hero__menu-mark" aria-hidden="true"></span>
                  </button>
                </li>
              }
            </ul>
          }
        } @else {
          <p class="hero__pill">
            <span class="hero__pill-dot" aria-hidden="true"></span>
            <span class="hero__pill-text">{{ typeName() }}</span>
          </p>
        }
      </div>

      <div class="container hero__inner">
        <nx-eyebrow [text]="eyebrowText()" />
        <h1 class="type-display-xl hero__title">
          @for (line of lines(); track $index) {
            <span class="hero__line" [class.hero__line--accent]="$index === 1">{{ line }}</span>
          }
        </h1>
        @if (sublineText()) {
          <p class="type-body-lg hero__subtitle">{{ sublineText() }}</p>
        }

        <div class="hero__actions">
          <a [routerLink]="ctaPrimaryUrl()"><nx-button size="lg">{{ ctaPrimary() }}</nx-button></a>
          @if (ctaSecondary()) {
            <a [routerLink]="ctaSecondaryUrl()"><nx-button variant="outline" size="lg">{{ ctaSecondary() }}</nx-button></a>
          }
        </div>
      </div>

      @if (heroType() === 'slider' && slides().length > 1) {
        <div class="hero__nav">
          <button class="hero__arrow" type="button" (click)="step(-1)" [attr.aria-label]="t('common.previous', '')">
            <span aria-hidden="true">‹</span>
          </button>
          <span class="hero__track" aria-hidden="true"></span>
          <button class="hero__arrow" type="button" (click)="step(1)" [attr.aria-label]="t('common.next', '')">
            <span aria-hidden="true">›</span>
          </button>
          <!-- Numbers and a slash carry no direction of their own, so in an Arabic page the counter reads
               backwards unless it is given one. -->
          <span class="hero__count" dir="ltr">{{ counter() }}</span>
        </div>
      }
    </section>
  `,
  styleUrl: './nx-hero.scss'
})
export class NxHero implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly settings = signal<HeroSettings | null>(null);
  readonly index = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;
  /** A visitor reading the hero, or tabbing through its controls, is not asking for it to move under them. */
  private hovering = false;
  private focusWithin = false;

  private static readonly FallbackSlides: HeroSlide[] = [
    { imageUrl: 'assets/images/photos/hero-1.jpg' },
    { imageUrl: 'assets/images/photos/hero-2.jpg' },
    { imageUrl: 'assets/images/photos/hero-3.jpg' }
  ];

  readonly slides = computed<HeroSlide[]>(() => {
    const configured = this.settings()?.slides ?? [];
    // A slide saved with only a caption still shows: it takes the bundled photograph rather than vanishing.
    const usable = configured
      .filter(s => !!s.imageUrl || !!s.caption)
      .map((s, index) => ({ ...s, imageUrl: s.imageUrl || NxHero.FallbackSlides[index % NxHero.FallbackSlides.length].imageUrl }));
    return usable.length ? usable : NxHero.FallbackSlides;
  });

  /** The visitor's own pick. Null until they touch the switch, and never written anywhere. */
  private readonly chosen = signal<HeroType | null>(null);

  /**
   * What the hero follows. The type the admin saved wins; with none saved the shape is inferred from the data
   * exactly as it always was, so a workspace that has never opened the screen renders the way it did before.
   */
  readonly explicitType = computed<HeroType | null>(() => {
    const value = String(this.settings()?.type ?? '').trim().toLowerCase();
    return value === 'slider' || value === 'video' || value === 'basic' ? value : null;
  });

  readonly heroType = computed<HeroType>(() => {
    // The visitor's pick for this visit wins over everything the workspace saved.
    const visitor = this.chosen();
    if (visitor) return visitor;
    const saved = this.explicitType();
    if (saved) return saved;
    if (this.settings()?.videoUrl) return 'video';
    return this.slides().length > 1 ? 'slider' : 'basic';
  });

  readonly menuOpen = signal(false);

  readonly typeOptions: { value: HeroType; labelKey: string; label: string }[] = [
    { value: 'slider', labelKey: 'hero.type.slider', label: 'Slider' },
    { value: 'video', labelKey: 'hero.type.video', label: 'Video' },
    { value: 'basic', labelKey: 'hero.type.basic', label: 'Basic' }
  ];

  /**
   * Only the types this workspace can actually render. A workspace with no video link has no video to play and
   * a single photograph has nothing to slide to, so offering those would be a switch that does nothing.
   */
  readonly availableTypes = computed(() => this.typeOptions.filter(option =>
    option.value === 'video' ? !!this.settings()?.videoUrl
      : option.value === 'slider' ? this.slides().length > 1
        : true));

  readonly switchable = computed(() => this.availableTypes().length > 1);

  /** The pill reads the type that is actually rendering, so it cannot say Slider while a video plays. */
  readonly typeName = computed(() => {
    const option = this.typeOptions.find(item => item.value === this.heroType());
    return option ? this.t(option.labelKey, option.label) : '';
  });

  readonly switchLabel = computed(() => this.t('hero.type.label', 'Hero type'));

  /** A basic hero shows one photograph, so only the first slide is rendered. */
  readonly shownSlides = computed<HeroSlide[]>(() =>
    this.heroType() === 'basic' ? this.slides().slice(0, 1) : this.slides());

  /** The first slide is the poster: it sits behind the video, and stays if the video is slow or broken. */
  readonly posterUrl = computed(() => this.slides()[0]?.imageUrl ?? NxHero.FallbackSlides[0].imageUrl);

  private readonly configured = computed(() => (this.settings()?.isConfigured ?? false) ? this.settings() : null);

  readonly eyebrowText = computed(() => this.configured()?.eyebrow || this.t('hero.eyebrow', ''));
  readonly sublineText = computed(() => this.configured()?.subline || this.t('home.hero.subtitle', ''));
  readonly ctaPrimary = computed(() => this.configured()?.primary?.label || this.t('hero.primary', ''));
  readonly ctaPrimaryUrl = computed(() => this.configured()?.primary?.url || '/properties');
  readonly ctaSecondary = computed(() => this.configured()?.secondary?.label ?? this.t('hero.secondary', ''));
  readonly ctaSecondaryUrl = computed(() => this.configured()?.secondary?.url ?? '/#contact');
  readonly videoUrl = computed(() => this.heroType() === 'video' ? (this.settings()?.videoUrl || null) : null);

  /** The headline breaks where the dictionary puts a | mark; the second line is the one set in italic gold. */
  readonly lines = computed(() => {
    const text = this.configured()?.headline || this.t('hero.headline', '');
    return text.split('|').map(part => part.trim()).filter(part => part.length > 0);
  });

  readonly counter = computed(() => {
    const total = this.slides().length;
    const current = Math.min(this.index() + 1, total);
    return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  });

  constructor() {
    // Read once, then again whenever the language changes: the copy lives per language on the server.
    effect(() => {
      const lang = this.language.current();
      void this.load(lang);
    });
  }

  private async load(lang: string): Promise<void> {
    try {
      const hero = await this.api.get<HeroSettings>('/api/content/hero', { lang }).toPromise();
      if (hero) this.settings.set(hero);
      // A visitor may have picked Video on a page whose workspace has since lost its video link.
      const chosen = this.chosen();
      if (chosen && !this.availableTypes().some(option => option.value === chosen)) this.chosen.set(null);
    } catch {
      // The dictionary and the bundled slides above are the fallback; a settings outage must not empty the page.
    }
    this.start();
  }

  @HostListener('pointerenter')
  pauseOnPointerOver(): void {
    this.hovering = true;
    this.start();
  }

  @HostListener('pointerleave')
  resumeOnPointerOut(): void {
    this.hovering = false;
    this.start();
  }

  /** Watched on the document, not on the host: a focus event from a control inside the hero reaches the
   *  document either way, and the target is what tells us the visitor is reading the hero. */
  @HostListener('document:focusin', ['$event'])
  pauseOnFocus(event: FocusEvent): void {
    if (!this.ownsFocus(event.target as Node | null)) return;
    this.focusWithin = true;
    this.start();
  }

  @HostListener('document:focusout', ['$event'])
  resumeOnFocusOut(event: FocusEvent): void {
    if (this.ownsFocus(event.relatedTarget as Node | null)) return;
    this.focusWithin = false;
    this.start();
  }

  @HostListener('document:visibilitychange')
  resumeWhenVisible(): void {
    this.start();
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  show(next: number): void {
    this.index.set(next);
    this.start();
  }

  toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  /** Switching re-renders the hero in place: the slideshow starts over from the first slide. */
  choose(type: HeroType): void {
    this.chosen.set(type);
    this.menuOpen.set(false);
    this.index.set(0);
    this.start();
  }

  @HostListener('document:pointerdown', ['$event'])
  closeMenuOnOutsideClick(event: PointerEvent): void {
    if (!this.menuOpen()) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.hero__switch')) this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    this.menuOpen.set(false);
  }

  /** Moves the slideshow by one, wrapping at either end, and restarts the timer so the click is not cut short. */
  step(direction: number): void {
    if (this.heroType() !== 'slider') return;
    const total = this.slides().length;
    if (total < 2) return;
    this.index.update(i => (i + direction + total) % total);
    this.start();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  private ownsFocus(node: Node | null): boolean {
    const host = this.host.nativeElement;
    return !!node && node !== host && host.contains(node);
  }

  private start(): void {
    if (this.timer) clearInterval(this.timer);
    const total = this.slides().length;
    // Only a slider advances on its own: a video plays itself and a basic hero has nothing to advance to.
    if (this.heroType() !== 'slider' || total < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // Paused: over the hero, focus inside it, or the tab is in the background. The timer is cleared above, so
    // the interval restarts from zero when the visitor lets go, and no slide moves while they are reading.
    if (this.hovering || this.focusWithin || document.hidden) return;
    const interval = Math.min(Math.max(this.settings()?.intervalMs ?? 7000, 2000), 20000);
    this.timer = setInterval(() => {
      // Checked again on every tick, so a focus or a hidden tab that arrived without an event still holds it still.
      if (this.hovering || this.focusWithin || document.hidden) return;
      if (this.ownsFocus(document.activeElement)) return;
      this.index.update(i => (i + 1) % total);
    }, interval);
  }
}
