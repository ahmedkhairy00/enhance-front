import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBrand } from '../../shared/nx-brand/nx-brand';
import { focusFirstInvalid } from '../../core/focus';

interface HeroSlideDto { id: string | null; imageUrl: string; caption: string | null; sortOrder: number }
interface HeroTextDto { eyebrow: string | null; headline: string | null; subline: string | null; primaryLabel: string | null; secondaryLabel: string | null }
interface HeroDto {
  isConfigured: boolean; eyebrow: string; headline: string; subline: string;
  primary: { label: string; url: string }; secondary: { label: string; url: string } | null;
  videoUrl: string | null; intervalMs: number; isPublished: boolean; slides: HeroSlideDto[];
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
          <h2 class="type-h2">{{ t('heroAdmin.words', 'Words') }}</h2>
          <div class="grid">
            <nx-field id="hero-eyebrow" [label]="t('heroAdmin.eyebrow', 'Eyebrow')" formControlName="eyebrow" />
            <nx-field id="hero-headline" [label]="t('heroAdmin.headline', 'Headline')" [required]="true"
              [hint]="t('heroAdmin.headlineHint', 'Put | where the line breaks: the part after it is set in italic gold.')"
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
              [hint]="t('heroAdmin.videoHint', 'A full https link to an mp4. When it is set it plays instead of the slides.')"
              formControlName="videoUrl" [error]="errorFor('videoUrl')" />
          </div>

          <ul class="slides" formArrayName="slides">
            @for (slide of slides.controls; track slide; let i = $index) {
              <li class="slide" [formGroupName]="i">
                <img class="slide__thumb" [src]="src(slide.value.imageUrl)" alt="" />
                <div class="slide__fields">
                  <nx-field [id]="'hero-slide-url-' + i" [label]="t('heroAdmin.slideImage', 'Image path or link')" [required]="true"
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
  private readonly fb = inject(FormBuilder);
  private readonly formEl = viewChild<ElementRef<HTMLElement>>('heroForm');

  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly isConfigured = signal(false);
  readonly drafts = signal<LangDraft[]>([]);

  private readonly submitted = signal(false);

  /** Every language the workspace runs except the default one, which is edited in the fields above. */
  readonly others = computed(() => this.drafts());

  readonly form: FormGroup = this.fb.group({
    eyebrow: [''],
    headline: ['', [Validators.required]],
    subline: [''],
    primaryLabel: ['', [Validators.required]],
    primaryUrl: ['/properties', [Validators.required, urlValidator]],
    secondaryLabel: [''],
    secondaryUrl: ['/#contact', [urlValidator]],
    intervalSeconds: [7, [Validators.required, Validators.min(2), Validators.max(20)]],
    videoUrl: ['', [urlValidator]],
    isPublished: [true],
    slides: this.fb.array<FormGroup>([])
  });

  get slides(): FormArray { return this.form.get('slides') as FormArray; }

  async ngOnInit(): Promise<void> {
    const hero = await this.read();
    this.fill(hero);
    this.loaded.set(true);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** Thumbnails and the browser both need a path that resolves from the site root. */
  src(path: string | null | undefined): string {
    const value = (path ?? '').trim();
    if (!value) return '';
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
    this.slides.push(this.slideGroup({ imageUrl: '', caption: '' }));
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
        translations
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
      for (const slide of hero.slides ?? []) {
        this.slides.push(this.slideGroup({ imageUrl: slide.imageUrl ?? '', caption: slide.caption ?? '' }));
      }
    }
    if (!this.slides.length) {
      this.slides.push(this.slideGroup({ imageUrl: '/assets/images/hero-1.jpg', caption: '' }));
    }

    const defaultCode = this.language.languages().find(l => l.isDefault)?.code ?? 'en';
    this.drafts.set(this.language.languages()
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

  private slideGroup(slide: { imageUrl: string; caption: string }): FormGroup {
    return this.fb.group({
      imageUrl: [slide.imageUrl, [Validators.required]],
      caption: [slide.caption]
    });
  }
}

/** A button link: a path from the site root, or a full http(s) address. */
function urlValidator(control: { value: string | null }): Record<string, boolean> | null {
  const value = (control.value ?? '').trim();
  if (!value) return null;
  return value.startsWith('/') || /^https?:\/\/\S+$/i.test(value) ? null : { url: true };
}
