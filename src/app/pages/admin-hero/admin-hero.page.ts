import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { mediaUrl } from '../../core/media-url';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { ContentService } from '../../core/content.service';
import { composedHomeSections } from '../../core/composed-home';
import type { Section, ContentTeamMember } from '../../core/models';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBrand } from '../../shared/nx-brand/nx-brand';
import type { HeroType } from '../../shared/nx-hero/nx-hero';
import { focusFirstInvalid } from '../../core/focus';

interface HeroSlideDto { id: string | null; imageUrl: string; caption: string | null; sortOrder: number }
interface HeroTextDto { eyebrow: string | null; headline: string | null; subline: string | null; primaryLabel: string | null; secondaryLabel: string | null }
interface HeroDto {
  isConfigured: boolean; eyebrow: string; headline: string; subline: string;
  primary: { label: string; url: string }; secondary: { label: string; url: string } | null;
  videoUrl: string | null; intervalMs: number; isPublished: boolean; slides: HeroSlideDto[];
  type?: string | null;
  translations?: Record<string, HeroTextDto> | null;
}

interface LangDraft { code: string; name: string; nativeName: string; isRtl: boolean; eyebrow: string; headline: string; subline: string; primaryLabel: string; secondaryLabel: string }

/**
 * The hero, on its own screen: the words, the slides, an optional video and the same words in every other
 * language the workspace runs. Everything it saves goes to the hero section in the database, so the front page
 * changes without a deploy. A workspace that has never opened this screen keeps the hero the site ships with.
 */
@Component({
  selector: 'app-admin-hero',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton, NxBrand],
  template: `
    <div class="container page">
      <header class="top">
        <div>
          <div class="top__brand">
            <nx-brand [size]="26" />
            <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          </div>
          <h1 class="type-h1">{{ t('heroAdmin.title', 'The hero') }}</h1>
          <p class="muted-on-dark">{{ t('heroAdmin.subtitle', 'What the front page shows above the fold: the words, the slides and the video.') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin">{{ t('heroAdmin.back', 'Back to admin') }}</a>
          <a class="top__link" routerLink="/" target="_blank" rel="noopener">{{ t('heroAdmin.view', 'View the site') }}</a>
        </div>
      </header>

      @if (loaded() && !isConfigured()) {
        <p class="notice notice--info">{{ t('heroAdmin.builtin', 'Nothing is saved yet, so the site is showing its built-in hero. Saving here takes it over.') }}</p>
      }

      <form #heroForm [formGroup]="form" (ngSubmit)="save()">
        <section class="panel">
          <h2 class="type-h2">{{ t('heroAdmin.typeTitle', 'What the hero shows') }}</h2>
          <p class="muted-on-dark">{{ t('heroAdmin.typeHint', 'The front page follows the type you pick here, whatever else is filled in below.') }}</p>
          @if (loaded() && !isExplicit()) {
            <p class="notice notice--info">
              {{ t('heroAdmin.typeUnset', 'No type is saved yet, so the hero follows the data on its own. Right now that means:') }}
              <strong>{{ typeName(effectiveType()) }}</strong>
            </p>
          }
          <fieldset class="types" [attr.aria-label]="t('heroAdmin.typeTitle', 'What the hero shows')">
            @for (option of types; track option.value) {
              <label class="type">
                <input class="type__input" type="radio" formControlName="type" [value]="option.value"
                  [attr.value]="option.value" />
                <span class="type__body">
                  <span class="type__name">{{ t(option.labelKey, option.label) }}</span>
                  <span class="type__hint">{{ t(option.hintKey, option.hint) }}</span>
                </span>
              </label>
            }
          </fieldset>
          @if (ignored().length) {
            <div class="ignored">
              <p class="ignored__title">{{ t('heroAdmin.ignoredTitle', 'Not used by this type') }}</p>
              <ul class="ignored__list">
                @for (line of ignored(); track line) { <li>{{ line }}</li> }
              </ul>
            </div>
          }
        </section>
        <section class="panel">
          <h2 class="type-h2">{{ t('heroAdmin.words', 'Words') }}</h2>
          <div class="grid">
            <nx-field id="hero-eyebrow" [label]="t('heroAdmin.eyebrow', 'Eyebrow')" formControlName="eyebrow" />
            <nx-field id="hero-headline" [label]="t('heroAdmin.headline', 'Headline')" [required]="true"
              [hint]="t('heroAdmin.headlineHint', '')"
              formControlName="headline" [error]="errorFor('headline')" />
            <div class="grid__wide">
              <nx-field id="hero-subline" type="textarea" [rows]="3" [label]="t('heroAdmin.subline', 'Subline')"
                formControlName="subline" />
            </div>
            <nx-field id="hero-primary-label" [label]="t('heroAdmin.primaryLabel', 'Main button')" [required]="true"
              formControlName="primaryLabel" [error]="errorFor('primaryLabel')" />
            <nx-field id="hero-primary-url" [label]="t('heroAdmin.primaryUrl', 'Main button link')" [required]="true"
              [hint]="t('heroAdmin.urlHint', 'A path like /properties, or a full https link.')"
              formControlName="primaryUrl" [error]="errorFor('primaryUrl')" />
            <nx-field id="hero-secondary-label" [label]="t('heroAdmin.secondaryLabel', 'Second button')" formControlName="secondaryLabel" />
            <nx-field id="hero-secondary-url" [label]="t('heroAdmin.secondaryUrl', 'Second button link')"
              formControlName="secondaryUrl" [error]="errorFor('secondaryUrl')" />
          </div>
        </section>

        <section class="panel">
          <h2 class="type-h2">{{ t('heroAdmin.slides', 'Slides') }}</h2>
          <p class="muted-on-dark">{{ t('heroAdmin.slidesHint', 'The first slide is the one a visitor sees. Up to eight.') }}</p>
          <div class="grid">
            <nx-field id="hero-interval" type="number" [label]="t('heroAdmin.interval', 'Seconds per slide')"
              [hint]="t('heroAdmin.intervalHint', 'Between 2 and 20.')" formControlName="intervalSeconds" [error]="errorFor('intervalSeconds')" />
            <nx-field id="hero-video" [label]="t('heroAdmin.video', 'Video (optional)')"
              [hint]="t('heroAdmin.videoHint', 'A full https link to an mp4. It plays when the type is Video.')"
              formControlName="videoUrl" [error]="errorFor('videoUrl')" />
          </div>

          <ul class="slides" formArrayName="slides">
            @for (slide of slides.controls; track slide; let i = $index) {
              <li class="slide" [formGroupName]="i">
                <img class="slide__thumb" [src]="src(slide.value.imageUrl || defaultPhoto(i))" alt="" />
                <div class="slide__fields">
                  <nx-field [id]="'hero-slide-url-' + i" [label]="t('heroAdmin.slideImage', 'Image path or link')"
                    [hint]="t('heroAdmin.slideImageHint', 'Leave it empty to use the bundled photograph.')"
                    formControlName="imageUrl" [error]="slideError(i, 'imageUrl')" />
                  <nx-field [id]="'hero-slide-caption-' + i" [label]="t('heroAdmin.slideCaption', 'Caption (read out by screen readers)')"
                    formControlName="caption" />
                </div>
                <div class="slide__actions">
                  <button type="button" class="icon" [disabled]="i === 0" (click)="move(i, -1)"
                    [attr.aria-label]="t('heroAdmin.moveUp', 'Move up')">↑</button>
                  <button type="button" class="icon" [disabled]="i === slides.length - 1" (click)="move(i, 1)"
                    [attr.aria-label]="t('heroAdmin.moveDown', 'Move down')">↓</button>
                  <button type="button" class="icon" (click)="removeSlide(i)"
                    [attr.aria-label]="t('heroAdmin.removeSlide', 'Remove this slide')">×</button>
                </div>
              </li>
            }
          </ul>

          <nx-button type="button" variant="outline" [disabled]="slides.length >= 8" (pressed)="addSlide()">
            {{ t('heroAdmin.addSlide', 'Add a slide') }}
          </nx-button>
        </section>

        @if (others().length) {
          <section class="panel">
            <h2 class="type-h2">{{ t('heroAdmin.languages', 'Other languages') }}</h2>
            <p class="muted-on-dark">{{ t('heroAdmin.languagesHint', 'Leave a field empty and that language shows the text above.') }}</p>
            @for (draft of others(); track draft.code) {
              <div class="lang" [attr.dir]="draft.isRtl ? 'rtl' : 'ltr'">
                <h3 class="lang__name">{{ draft.nativeName }} <span>{{ draft.code }}</span></h3>
                <div class="grid">
                  <nx-field [id]="'hero-' + draft.code + '-eyebrow'" [label]="t('heroAdmin.eyebrow', 'Eyebrow')"
                    [(value)]="draft.eyebrow" (valueChange)="patchLang(draft.code, 'eyebrow', $event)" />
                  <nx-field [id]="'hero-' + draft.code + '-headline'" [label]="t('heroAdmin.headline', 'Headline')"
                    [(value)]="draft.headline" (valueChange)="patchLang(draft.code, 'headline', $event)" />
                  <div class="grid__wide">
                    <nx-field [id]="'hero-' + draft.code + '-subline'" type="textarea" [rows]="2"
                      [label]="t('heroAdmin.subline', 'Subline')"
                      [(value)]="draft.subline" (valueChange)="patchLang(draft.code, 'subline', $event)" />
                  </div>
                  <nx-field [id]="'hero-' + draft.code + '-primary'" [label]="t('heroAdmin.primaryLabel', 'Main button')"
                    [(value)]="draft.primaryLabel" (valueChange)="patchLang(draft.code, 'primaryLabel', $event)" />
                  <nx-field [id]="'hero-' + draft.code + '-secondary'" [label]="t('heroAdmin.secondaryLabel', 'Second button')"
                    [(value)]="draft.secondaryLabel" (valueChange)="patchLang(draft.code, 'secondaryLabel', $event)" />
                </div>
              </div>
            }
          </section>
        }

        <div class="actions">
          <label class="toggle">
            <input type="checkbox" formControlName="isPublished" />
            <span>{{ t('heroAdmin.published', 'Show the hero on the site') }}</span>
          </label>
          <nx-button type="submit" [busy]="saving()">{{ t('heroAdmin.save', 'Save the hero') }}</nx-button>
          @if (message()) { <p class="notice" role="status">{{ message() }}</p> }
        </div>
      </form>
    </div>
  `,
  styleUrl: './admin-hero.page.scss'
})
export class AdminHeroPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly content = inject(ContentService);
  private readonly fb = inject(FormBuilder);
  private readonly formEl = viewChild<ElementRef<HTMLElement>>('heroForm');

  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly isConfigured = signal(false);
  readonly drafts = signal<LangDraft[]>([]);
  /** Staff accounts, so the seeded page includes the advisors section only when there are advisors. */
  private readonly teamMembers = signal<ContentTeamMember[]>([]);

  private readonly submitted = signal(false);

  /** The shape of the form as it is now, so the note about ignored fields follows what the admin types. */
  private readonly shape = signal<{ type: string; videoUrl: string; slides: number }>({ type: '', videoUrl: '', slides: 0 });

  /** The three shapes a hero can take. Picking one is the whole point: nothing is left to guess. */
  readonly types: { value: HeroType; labelKey: string; label: string; hintKey: string; hint: string }[] = [
    { value: 'slider', labelKey: 'heroAdmin.typeSlider', label: 'Slider',
      hintKey: 'heroAdmin.typeSliderHint', hint: 'Every slide in turn, with arrows, a counter and an automatic advance.' },
    { value: 'video', labelKey: 'heroAdmin.typeVideo', label: 'Video',
      hintKey: 'heroAdmin.typeVideoHint', hint: 'One looping video with the words over it.' },
    { value: 'basic', labelKey: 'heroAdmin.typeBasic', label: 'Basic',
      hintKey: 'heroAdmin.typeBasicHint', hint: 'One photograph and the words.' }
  ];

  readonly isExplicit = computed(() => this.types.some(option => option.value === this.shape().type));

  /** The type the site is following right now: the saved one, or the inference the hero does when none is saved. */
  readonly effectiveType = computed<HeroType>(() => {
    const shape = this.shape();
    const chosen = this.types.find(option => option.value === shape.type);
    if (chosen) return chosen.value;
    if (shape.videoUrl) return 'video';
    return shape.slides > 1 ? 'slider' : 'basic';
  });

  /** What the saved type makes the hero leave out, in plain words, so no field is quietly ignored. */
  readonly ignored = computed<string[]>(() => {
    const shape = this.shape();
    const lines: string[] = [];
    switch (this.effectiveType()) {
      case 'slider':
        if (shape.videoUrl) lines.push(this.t('heroAdmin.ignoreVideo', 'The video link is ignored, because this hero shows slides.'));
        break;
      case 'video':
        if (!shape.videoUrl) lines.push(this.t('heroAdmin.ignoreNoVideo', 'No video link is set, so the hero shows the first slide on its own.'));
        if (shape.slides > 1) lines.push(this.t('heroAdmin.ignoreSlidesVideo', 'Slides after the first are ignored. The first one stays behind the video as a background.'));
        lines.push(this.t('heroAdmin.ignoreInterval', 'Seconds per slide is ignored, because this hero does not advance on its own.'));
        break;
      default:
        if (shape.videoUrl) lines.push(this.t('heroAdmin.ignoreVideoBasic', 'The video link is ignored, because a basic hero shows one photograph.'));
        if (shape.slides > 1) lines.push(this.t('heroAdmin.ignoreSlidesBasic', 'Slides after the first are ignored, because a basic hero shows one photograph.'));
        lines.push(this.t('heroAdmin.ignoreInterval', 'Seconds per slide is ignored, because this hero does not advance on its own.'));
        break;
    }
    return lines;
  });

  /** Every language the workspace runs except the default one, which is edited in the fields above. */
  readonly others = computed(() => this.drafts());

  readonly form: FormGroup = this.fb.group({
    type: [''],
    eyebrow: [''],
    headline: ['', [Validators.required]],
    subline: [''],
    primaryLabel: ['', [Validators.required]],
    primaryUrl: ['/properties', [Validators.required, urlValidator]],
    secondaryLabel: [''],
    secondaryUrl: ['/#contact', [urlValidator]],
    intervalSeconds: [7, [Validators.required, Validators.min(2), Validators.max(20)]],
    videoUrl: ['', [urlValidator, mediaFileValidator]],
    isPublished: [true],
    slides: this.fb.array<FormGroup>([])
  });

  get slides(): FormArray { return this.form.get('slides') as FormArray; }

  constructor() {
    // The note about ignored fields has to describe the form as it stands, including slides added or removed.
    this.form.valueChanges.subscribe(() => this.syncShape());
  }

  /** The name of a type in the current language. */
  typeName(type: HeroType): string {
    const option = this.types.find(item => item.value === type);
    return option ? this.t(option.labelKey, option.label) : type;
  }

  private syncShape(): void {
    const value = this.form.getRawValue();
    this.shape.set({
      type: String(value.type ?? ''),
      videoUrl: String(value.videoUrl ?? '').trim(),
      slides: this.slides.length
    });
  }

  async ngOnInit(): Promise<void> {
    const hero = await this.read();
    this.fill(hero);
    this.loaded.set(true);
    // The composed page is built from the brand settings and the staff list, so both are read before a save
    // can seed them. A failure leaves the section out rather than failing the save.
    if (!this.content.site()) await this.content.load().catch(() => undefined);
    try {
      const team = await this.api.get<ContentTeamMember[]>('/api/content/team', { lang: this.language.current() }).toPromise();
      this.teamMembers.set(team ?? []);
    } catch {
      this.teamMembers.set([]);
    }
  }

  /**
   * The composed home page, sent with every hero save. The API writes these sections only when the target page
   * has none, so the first save on a brand-new workspace keeps the page the visitor was already seeing, and any
   * later save leaves an existing page alone - nothing is duplicated and nothing the tenant deleted comes back.
   * The hero itself is not in the list: this same request is what writes the hero section.
   */
  private seedSections(): Section[] {
    return composedHomeSections({
      t: (key, fallback) => this.t(key, fallback),
      setting: (key, fallback = '') => this.content.settings(key, fallback),
      hasTeam: this.teamMembers().length > 0
    }).filter(section => section.kind !== 'hero');
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** Thumbnails and the browser both need a path that resolves from the site root. */
  src(path: string | null | undefined): string {
    const value = (path ?? '').trim();
    if (!value) return '';
    const stored = mediaUrl(value);
    if (stored && stored !== value) return stored;
    if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value;
    return `/${value}`;
  }

  errorFor(control: string): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    if (field.hasError('required')) return this.t('form.required', 'This is needed.');
    if (field.hasError('min') || field.hasError('max')) return this.t('heroAdmin.intervalError', 'Between 2 and 20 seconds.');
    if (field.hasError('url')) return this.t('heroAdmin.urlError', 'Use a path starting with / or a full https link.');
    if (field.hasError('mediaFile')) return this.t('heroAdmin.videoFileError', 'That is a page address, not a video file. Paste the direct link that ends in .mp4.');
    return this.t('form.required', 'This is needed.');
  }

  slideError(index: number, control: string): string | null {
    if (!this.submitted()) return null;
    const field = this.slides.at(index)?.get(control);
    if (!field || field.valid) return null;
    return this.t('heroAdmin.slideImageError', 'Every slide needs an image.');
  }

  addSlide(): void {
    if (this.slides.length >= 8) return;
    this.slides.push(this.slideGroup({ imageUrl: this.defaultPhoto(this.slides.length), caption: '' }));
  }

  removeSlide(index: number): void {
    this.slides.removeAt(index);
  }

  move(index: number, delta: number): void {
    const next = index + delta;
    if (next < 0 || next >= this.slides.length) return;
    const control = this.slides.at(index);
    this.slides.removeAt(index);
    this.slides.insert(next, control);
  }

  patchLang(code: string, field: keyof LangDraft, value: string): void {
    this.drafts.update(list => list.map(item => item.code === code ? { ...item, [field]: value } : item));
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.message.set('');
    if (this.form.invalid || this.slides.controls.some(s => s.invalid)) {
      focusFirstInvalid(this.formEl()?.nativeElement);
      return;
    }

    const value = this.form.getRawValue();
    const translations: Record<string, HeroTextDto> = {};
    for (const draft of this.drafts()) {
      const text: HeroTextDto = {
        eyebrow: draft.eyebrow.trim(),
        headline: draft.headline.trim(),
        subline: draft.subline.trim(),
        primaryLabel: draft.primaryLabel.trim(),
        secondaryLabel: draft.secondaryLabel.trim()
      };
      if (Object.values(text).some(part => !!part)) translations[draft.code] = text;
    }

    this.saving.set(true);
    try {
      await this.api.put('/api/admin/content/hero', {
        type: String(value.type ?? '').trim() || null,
        eyebrow: String(value.eyebrow ?? '').trim(),
        headline: String(value.headline).trim(),
        subline: String(value.subline ?? '').trim(),
        primaryLabel: String(value.primaryLabel).trim(),
        primaryUrl: String(value.primaryUrl).trim(),
        secondaryLabel: String(value.secondaryLabel ?? '').trim() || null,
        secondaryUrl: String(value.secondaryLabel ?? '').trim() ? String(value.secondaryUrl ?? '').trim() : null,
        videoUrl: String(value.videoUrl ?? '').trim() || null,
        intervalMs: Math.round(Number(value.intervalSeconds) * 1000),
        isPublished: !!value.isPublished,
        slides: (value.slides as { imageUrl: string; caption: string }[]).map(slide => ({
          imageUrl: slide.imageUrl.trim(),
          caption: slide.caption?.trim() || null
        })),
        translations,
        seedSections: this.seedSections()
      }).toPromise();
      this.isConfigured.set(true);
      this.submitted.set(false);
      this.message.set(this.t('heroAdmin.saved', 'Saved. The front page shows this the next time it loads.'));
    } catch {
      this.message.set(this.t('heroAdmin.failed', 'That did not save. Check the fields and try again.'));
    } finally {
      this.saving.set(false);
    }
  }

  private async read(): Promise<HeroDto | null> {
    try {
      return await this.api.get<HeroDto>('/api/admin/content/hero').toPromise() ?? null;
    } catch {
      return null;
    }
  }

  private fill(hero: HeroDto | null): void {
    if (hero) {
      this.isConfigured.set(hero.isConfigured);
      this.form.patchValue({
        type: hero.type ?? '',
        eyebrow: hero.eyebrow ?? '',
        headline: hero.headline ?? '',
        subline: hero.subline ?? '',
        primaryLabel: hero.primary?.label ?? '',
        primaryUrl: hero.primary?.url ?? '/properties',
        secondaryLabel: hero.secondary?.label ?? '',
        secondaryUrl: hero.secondary?.url ?? '/#contact',
        intervalSeconds: Math.round((hero.intervalMs ?? 7000) / 1000),
        videoUrl: hero.videoUrl ?? '',
        isPublished: hero.isPublished ?? true
      });
      this.slides.clear();
      (hero.slides ?? []).forEach((slide, index) => {
        this.slides.push(this.slideGroup({ imageUrl: slide.imageUrl || this.defaultPhoto(index), caption: slide.caption ?? '' }));
      });
    }
    if (!this.slides.length) {
      this.slides.push(this.slideGroup({ imageUrl: this.defaultPhoto(0), caption: '' }));
    }
    this.syncShape();

    const defaultCode = this.language.languages().find(l => l.isDefault)?.code ?? 'en';    this.drafts.set(this.language.languages()
      .filter(l => l.code !== defaultCode)
      .map(l => {
        const text = hero?.translations?.[l.code];
        return {
          code: l.code, name: l.name, nativeName: l.nativeName, isRtl: l.isRtl,
          eyebrow: text?.eyebrow ?? '',
          headline: text?.headline ?? '',
          subline: text?.subline ?? '',
          primaryLabel: text?.primaryLabel ?? '',
          secondaryLabel: text?.secondaryLabel ?? ''
        };
      }));
  }

  /** The photograph the site already ships, so a slide with only a caption still has a picture. */
  defaultPhoto(index: number): string { return `/assets/images/photos/hero-${(index % 3) + 1}.jpg`; }

  private slideGroup(slide: { imageUrl: string; caption: string }): FormGroup {
    return this.fb.group({
      // A slide may be a caption over the bundled photograph, so an empty image is not an error.
      imageUrl: [slide.imageUrl],
      caption: [slide.caption]
    });
  }
}

/** A video has to be the file itself: a link to a page that plays it cannot be used in a <video> tag. */
function mediaFileValidator(control: { value: string | null }): Record<string, boolean> | null {
  const value = (control.value ?? '').trim();
  if (!value) return null;
  return /\.(mp4|webm|m4v)(\?|#|$)/i.test(value) ? null : { mediaFile: true };
}

/** A button link: a path from the site root, or a full http(s) address. */
function urlValidator(control: { value: string | null }): Record<string, boolean> | null {
  const value = (control.value ?? '').trim();
  if (!value) return null;
  return value.startsWith('/') || /^https?:\/\/\S+$/i.test(value) ? null : { url: true };
}
