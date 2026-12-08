import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../nx-button/nx-button';
import { NxEyebrow } from '../nx-eyebrow/nx-eyebrow';

export interface HeroSlide {
  imageUrl: string;
  caption?: string | null;
}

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
          <video class="hero__video" [src]="videoUrl()!" autoplay muted loop playsinline></video>
        } @else {
          @for (slide of slides(); track slide.imageUrl; let i = $index) {
            <img class="hero__img" [class.is-active]="i === index()" [src]="slide.imageUrl" alt=""
              [attr.loading]="i === 0 ? 'eager' : 'lazy'" [attr.fetchpriority]="i === 0 ? 'high' : 'low'" />
          }
        }
      </div>
      <div class="hero__scrim" aria-hidden="true"></div>

      @if (sliderLabel()) {
        <p class="hero__pill">
          <span class="hero__pill-dot" aria-hidden="true"></span>
          <span class="hero__pill-text">{{ sliderLabel() }}</span>
          <span class="hero__pill-caret" aria-hidden="true">⌄</span>
        </p>
      }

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

      @if (slides().length > 1 && !videoUrl()) {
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

  readonly settings = signal<HeroSettings | null>(null);
  readonly index = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  private static readonly FallbackSlides: HeroSlide[] = [
    { imageUrl: 'assets/images/photos/hero-1.jpg' },
    { imageUrl: 'assets/images/photos/hero-2.jpg' },
    { imageUrl: 'assets/images/photos/hero-3.jpg' }
  ];

  readonly slides = computed<HeroSlide[]>(() => {
    const configured = this.settings()?.slides ?? [];
    const usable = configured.filter(s => !!s.imageUrl);
    return usable.length ? usable : NxHero.FallbackSlides;
  });

  private readonly configured = computed(() => (this.settings()?.isConfigured ?? false) ? this.settings() : null);

  readonly eyebrowText = computed(() => this.configured()?.eyebrow || this.t('hero.eyebrow', ''));
  readonly sublineText = computed(() => this.configured()?.subline || this.t('home.hero.subtitle', ''));
  readonly sliderLabel = computed(() => this.t('hero.sliderLabel', ''));
  readonly ctaPrimary = computed(() => this.configured()?.primary?.label || this.t('hero.primary', ''));
  readonly ctaPrimaryUrl = computed(() => this.configured()?.primary?.url || '/properties');
  readonly ctaSecondary = computed(() => this.configured()?.secondary?.label ?? this.t('hero.secondary', ''));
  readonly ctaSecondaryUrl = computed(() => this.configured()?.secondary?.url ?? '/#contact');
  readonly videoUrl = computed(() => this.settings()?.videoUrl || null);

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
    } catch {
      // The dictionary and the bundled slides above are the fallback; a settings outage must not empty the page.
    }
    this.start();
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  show(next: number): void {
    this.index.set(next);
    this.start();
  }

  /** Moves the slideshow by one, wrapping at either end, and restarts the timer so the click is not cut short. */
  step(direction: number): void {
    const total = this.slides().length;
    if (total < 2) return;
    this.index.update(i => (i + direction + total) % total);
    this.start();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  private start(): void {
    if (this.timer) clearInterval(this.timer);
    const total = this.slides().length;
    if (total < 2 || this.videoUrl()) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const interval = Math.min(Math.max(this.settings()?.intervalMs ?? 7000, 2000), 20000);
    this.timer = setInterval(() => this.index.update(i => (i + 1) % total), interval);
  }
}
