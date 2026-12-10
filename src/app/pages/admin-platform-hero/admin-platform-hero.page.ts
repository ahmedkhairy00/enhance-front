import { Component, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { PLATFORM_SLIDES, PLATFORM_SLIDE_SECONDS } from '../platform-home/platform-home.content';

interface SlideDraft {
  key: string; image: string; title: string; body: string; action: string; url: string;
}

interface LangDraft { code: string; nativeName: string; isRtl: boolean; title: string; body: string; action: string }

/**
 * The slider on the platform's own front page, on its own screen, shaped exactly like the workspace hero: the
 * slides, the words over them and one call to action each, in every language the site runs.
 *
 * It is not connected yet. The front page holds its slides in platform-home.content.ts, and this screen shows
 * what editing them will look like while the API route that carries them is written. Saving is off rather than
 * pretending: a button that appears to save and does not is worse than no button. When the route lands, this
 * screen reads and writes it and nothing else on the page changes.
 */
@Component({
  selector: 'app-admin-platform-hero',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton],
  template: `
    <div class="container page">
      <header class="top">
        <div>
          <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ t('platformHero.title', 'The front page slider') }}</h1>
          <p class="muted-on-dark">{{ t('platformHero.subtitle', 'The slides a brokerage sees before it signs up: the picture, the headline, one line and one way in.') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin/platform">{{ t('platformHero.back', 'Back to the console') }}</a>
          <a class="top__link" routerLink="/" target="_blank" rel="noopener">{{ t('platformHero.view', 'View the page') }}</a>
        </div>
      </header>

      <p class="notice" role="status">{{ t('platformHero.notConnected', 'This screen is not connected yet. The page is showing the slides below as they are written in the front end, and the button that saves them arrives with the API route after the deploy. Nothing here is lost: change a slide and the preview follows.') }}</p>

      <form [formGroup]="form">
        <section class="panel">
          <h2 class="type-h2">{{ t('heroAdmin.slides', 'Slides') }}</h2>
          <p class="muted-on-dark">{{ t('platformHero.slidesHint', 'The first slide is the one a visitor sees. Up to eight, and each one carries a single way in.') }}</p>
          <div class="grid">
            <nx-field id="platform-hero-interval" type="number" [label]="t('heroAdmin.interval', 'Seconds per slide')"
              [hint]="t('heroAdmin.intervalHint', 'Between 2 and 20.')" formControlName="intervalSeconds" />
          </div>

          <ul class="slides" formArrayName="slides">
            @for (slide of slides.controls; track slide; let i = $index) {
              <li class="slide" [formGroupName]="i">
                <img class="slide__thumb" [src]="slide.value.image" alt="" />
                <div class="slide__fields">
                  <nx-field [id]="'platform-slide-image-' + i" [label]="t('heroAdmin.slideImage', 'Image path or link')"
                    formControlName="image" />
                  <nx-field [id]="'platform-slide-title-' + i" [label]="t('heroAdmin.headline', 'Headline')"
                    formControlName="title" />
                  <nx-field [id]="'platform-slide-body-' + i" [label]="t('platformHero.line', 'The line under it')"
                    formControlName="body" />
                  <nx-field [id]="'platform-slide-action-' + i" [label]="t('heroAdmin.primaryLabel', 'Main button')"
                    formControlName="action" />
                  <nx-field [id]="'platform-slide-url-' + i" [label]="t('heroAdmin.primaryUrl', 'Main button link')"
                    [hint]="t('heroAdmin.urlHint', 'A path like /properties, or a full https link.')"
                    formControlName="url" />
                </div>
                <div class="slide__actions">
                  <button type="button" class="icon" [disabled]="i === 0" (click)="move(i, -1)"
                    [attr.aria-label]="t('heroAdmin.moveUp', 'Move up')">↑</button>
                  <button type="button" class="icon" [disabled]="i === slides.length - 1" (click)="move(i, 1)"
                    [attr.aria-label]="t('heroAdmin.moveDown', 'Move down')">↓</button>
                  <button type="button" class="icon" (click)="remove(i)"
                    [attr.aria-label]="t('heroAdmin.removeSlide', 'Remove this slide')">×</button>
                </div>
              </li>
            }
          </ul>

          <nx-button type="button" variant="outline" [disabled]="slides.length >= 8" (pressed)="add()">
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
                  <nx-field [id]="'platform-hero-' + draft.code + '-title'" [label]="t('heroAdmin.headline', 'Headline')"
                    [(value)]="draft.title" (valueChange)="patchLang(draft.code, 'title', $event)" />
                  <nx-field [id]="'platform-hero-' + draft.code + '-body'" [label]="t('platformHero.line', 'The line under it')"
                    [(value)]="draft.body" (valueChange)="patchLang(draft.code, 'body', $event)" />
                  <nx-field [id]="'platform-hero-' + draft.code + '-action'" [label]="t('heroAdmin.primaryLabel', 'Main button')"
                    [(value)]="draft.action" (valueChange)="patchLang(draft.code, 'action', $event)" />
                </div>
              </div>
            }
          </section>
        }

        <section class="panel">
          <h2 class="type-h2">{{ t('platformHero.preview', 'Preview') }}</h2>
          <div class="preview">
            <img class="preview__img" [src]="preview().image" alt="" />
            <div class="preview__words">
              <p class="preview__title">{{ preview().title }}</p>
              <p class="preview__body">{{ preview().body }}</p>
              <span class="preview__action">{{ preview().action }}</span>
            </div>
          </div>
          <div class="actions">
            <nx-button type="button" [disabled]="true">{{ t('platformHero.save', 'Save the slider') }}</nx-button>
            <p class="muted-on-dark">{{ t('platformHero.saveOff', 'Saving is off until the API route exists.') }}</p>
          </div>
        </section>
      </form>
    </div>
  `,
  styleUrl: './admin-platform-hero.page.scss'
})
export class AdminPlatformHeroPage {
  private readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);

  readonly drafts = signal<LangDraft[]>([]);
  readonly others = computed(() => this.drafts());

  /** The slide the preview shows: the first one, which is the one a visitor lands on. */
  readonly preview = signal<SlideDraft>({ key: '', image: '', title: '', body: '', action: '', url: '' });

  readonly form: FormGroup = this.fb.group({
    intervalSeconds: [PLATFORM_SLIDE_SECONDS, [Validators.required, Validators.min(2), Validators.max(20)]],
    slides: this.fb.array<FormGroup>([])
  });

  get slides(): FormArray { return this.form.get('slides') as FormArray; }

  constructor() {
    // The page's own slides stand in for what the API will return, so the screen is judged on real content.
    for (const slide of PLATFORM_SLIDES) {
      this.slides.push(this.group({
        key: slide.key,
        image: slide.image,
        title: this.t(slide.titleKey, ''),
        body: this.t(slide.bodyKey, ''),
        action: this.t(slide.actionKey, ''),
        url: slide.url
      }));
    }
    // The preview follows the form rather than a snapshot of it: a typed headline shows as it is typed.
    this.form.valueChanges.subscribe(() => this.syncPreview());
    this.syncPreview();

    const defaultCode = this.language.languages().find(l => l.isDefault)?.code ?? 'en';
    this.drafts.set(this.language.languages()
      .filter(l => l.code !== defaultCode)
      .map(l => ({ code: l.code, nativeName: l.nativeName, isRtl: l.isRtl, title: '', body: '', action: '' })));
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  private syncPreview(): void {
    const first = this.slides.at(0)?.getRawValue() as SlideDraft | undefined;
    if (first) this.preview.set(first);
  }

  add(): void {
    if (this.slides.length >= 8) return;
    this.slides.push(this.group({ key: `slide-${this.slides.length + 1}`, image: PLATFORM_SLIDES[0].image,
      title: '', body: '', action: '', url: '/signup' }));
  }

  remove(index: number): void {
    if (this.slides.length <= 1) return;
    this.slides.removeAt(index);
  }

  move(index: number, delta: number): void {
    const next = index + delta;
    if (next < 0 || next >= this.slides.length) return;
    const control = this.slides.at(index);
    this.slides.removeAt(index);
    this.slides.insert(next, control);
  }

  patchLang(code: string, field: 'title' | 'body' | 'action', value: string): void {
    this.drafts.update(list => list.map(item => item.code === code ? { ...item, [field]: value } : item));
  }

  private group(slide: SlideDraft): FormGroup {
    return this.fb.group({
      key: [slide.key],
      image: [slide.image],
      title: [slide.title],
      body: [slide.body],
      action: [slide.action],
      url: [slide.url]
    });
  }
}
