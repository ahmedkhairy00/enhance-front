import { Component, Input, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
 * The hero: one photograph behind the words, a scrim over it so the text stays readable, and the search field
 * sitting on its bottom edge. What it shows comes from the hero settings in the database; when those have never
 * been written, or the call fails, the page still renders a complete hero from the bundled defaults, so a fresh
 * workspace never shows an empty band at the top of its own site.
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

      <div class="container hero__inner">
        <nx-eyebrow [text]="eyebrowText()" />
        <h1 class="type-display-xl hero__title">
          @for (line of lines(); track $index) {
            <span class="hero__line" [class.hero__line--accent]="$index === 1">{{ line }}</span>
          }
        </h1>
        <p class="type-body-lg hero__subtitle">{{ sublineText() }}</p>

        <div class="hero__actions">
          <a [routerLink]="ctaPrimaryUrl()"><nx-button size="lg">{{ ctaPrimary() }}</nx-button></a>
          @if (ctaSecondary()) {
            <a [routerLink]="ctaSecondaryUrl()"><nx-button variant="outline" size="lg">{{ ctaSecondary() }}</nx-button></a>
          }
        </div>

        <form class="hero__search" (submit)="search($event)">
          <label class="type-caption hero__search-label" for="hero-q">
            {{ t('hero.searchLabel', 'Search the catalogue') }}
          </label>
          <div class="hero__search-row">
            <input #q id="hero-q" class="hero__search-input" type="search" name="q"
              [placeholder]="t('hero.searchPlaceholder', 'City, district or building name')" />
            <nx-button type="submit" size="lg">{{ t('hero.search', 'Search') }}</nx-button>
          </div>
        </form>
      </div>

      @if (slides().length > 1 && !videoUrl()) {
        <div class="hero__slides">
          @for (slide of slides(); track slide.imageUrl; let i = $index) {
            <button type="button" class="hero__dot" [class.is-active]="i === index()"
              [attr.aria-label]="t('hero.slide', 'Slide') + ' ' + (i + 1)"
              [attr.aria-current]="i === index() ? 'true' : null" (click)="show(i)"></button>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './nx-hero.scss'
})
export class NxHero implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  /** Copy from the page section, used until the settings arrive and if the call fails. */
  @Input() eyebrow = '';
  @Input() headline = '';
  @Input() subline = '';
  @Input() primaryLabel = '';
  @Input() primaryUrl = '/properties';
  @Input() secondaryLabel = '';
  @Input() secondaryUrl = '/#contact';

  readonly settings = signal<HeroSettings | null>(null);
  readonly index = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  private static readonly FallbackSlides: HeroSlide[] = [
    { imageUrl: 'assets/images/hero-1.jpg' },
    { imageUrl: 'assets/images/hero-2.jpg' },
    { imageUrl: 'assets/images/hero-3.jpg' }
  ];

  readonly slides = computed<HeroSlide[]>(() => {
    const configured = this.settings()?.slides ?? [];
    const usable = configured.filter(s => !!s.imageUrl);
    return usable.length ? usable : NxHero.FallbackSlides;
  });

  private readonly configured = computed(() => (this.settings()?.isConfigured ?? false) ? this.settings() : null);

  readonly eyebrowText = computed(() => this.configured()?.eyebrow || this.eyebrow || this.t('hero.eyebrow', 'Luxury real estate'));
  readonly sublineText = computed(() => this.configured()?.subline || this.subline || '');
  readonly ctaPrimary = computed(() => this.configured()?.primary?.label || this.primaryLabel || this.t('hero.primary', 'Browse properties'));
  readonly ctaPrimaryUrl = computed(() => this.configured()?.primary?.url || this.primaryUrl);
  readonly ctaSecondary = computed(() => this.configured()?.secondary?.label ?? (this.secondaryLabel || this.t('hero.secondary', 'Talk to an advisor')));
  readonly ctaSecondaryUrl = computed(() => this.configured()?.secondary?.url ?? (this.secondaryUrl || '/#contact'));
  readonly videoUrl = computed(() => this.settings()?.videoUrl || null);

  /** A headline with | marks where its lines break; the second line is the one set in italic gold. */
  readonly lines = computed(() => {
    const text = this.configured()?.headline || this.headline || this.t('hero.headline', 'Homes worth the move');
    return text.split('|').map(part => part.trim()).filter(part => part.length > 0);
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
      // The bundled hero above is the fallback; a settings outage must not empty the top of the page.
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

  search(event: Event): void {
    event.preventDefault();
    const input = (event.target as HTMLFormElement).querySelector('input');
    const term = input?.value?.trim();
    void this.router.navigate(['/properties'], term ? { queryParams: { q: term } } : undefined);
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
