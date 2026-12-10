import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { PLATFORM_SLIDES } from '../platform-home/platform-home.content';

interface SlideDraft {
  key: string; image: string; video: string; poster: string; title: string; body: string; action: string; url: string;
}

/** The words one slide carries in one language. Empty fields fall back to the slide's own language on the page. */
interface SlideText { title: string; body: string; action: string }

interface LanguageDraft { code: string; nativeName: string; isRtl: boolean }

/**
 * The slider on the platform's own front page, on its own screen: the slides, the words over them and one call to
 * action each, in every language the site runs.
 *
 * It reads and writes the platform page itself (/api/platform/page), taking the block whose key is "hero" and
 * sending the whole page back with that block's items replaced, so this screen and the public page cannot disagree.
 * The slider's own endpoints were retired when the page took over as the one writer for every block on it; this
 * screen is the slider's editor until the full page screen replaces it, and it is deliberately kept small.
 * A slide carries either a photograph or a video, and the page renders whichever is set. A page with no slides yet
 * starts the screen from the three built-in ones, so the first save has something to save rather than an empty form.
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
          <p class="muted-on-dark">{{ t('platformHero.subtitle', 'The slides a brokerage sees before it signs up: the picture or the video, the headline, one line and one way in.') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin/platform">{{ t('platformHero.back', 'Back to the console') }}</a>
          <a class="top__link" routerLink="/" target="_blank" rel="noopener">{{ t('platformHero.view', 'View the page') }}</a>
        </div>
      </header>

      @if (status()) {
        <p class="notice" [class.notice--bad]="failed()" role="status">{{ status() }}</p>
      }

      <form [formGroup]="form">
        <section class="panel">
          <h2 class="type-h2">{{ t('heroAdmin.slides', 'Slides') }}</h2>
          <p class="muted-on-dark">{{ t('platformHero.slidesHint', 'The first slide is the one a visitor sees. Up to eight, and each one carries a single way in.') }}</p>
          <ul class="slides" formArrayName="slides">
            @for (slide of slides.controls; track slide; let i = $index) {
              <li class="slide" [formGroupName]="i">
                @if (slide.value.video) {
                  <video class="slide__thumb" [src]="slide.value.video" [attr.poster]="slide.value.poster || null"
                    muted loop playsinline autoplay></video>
                } @else {
                  <img class="slide__thumb" [src]="slide.value.image" alt="" />
                }
                <div class="slide__fields">
                  <nx-field [id]="'platform-slide-image-' + i" [label]="t('platformHero.image', 'Image: a path, a link, or one from the library')"
                    formControlName="image" />
                  <nx-field [id]="'platform-slide-video-' + i" [label]="t('platformHero.video', 'Video link (mp4), instead of the image')"
                    [hint]="t('platformHero.videoHint', 'Leave it empty to show the image. A video plays muted and looping, with no controls.')"
                    formControlName="video" />
                  <nx-field [id]="'platform-slide-poster-' + i" [label]="t('platformHero.poster', 'Poster image for the video')"
                    [hint]="t('platformHero.posterHint', 'Shown while the video loads, and where a browser will not play it.')"
                    formControlName="poster" />
                  <nx-field [id]="'platform-slide-title-' + i" [label]="t('heroAdmin.headline', 'Headline')"
                    formControlName="title" />
                  <nx-field [id]="'platform-slide-body-' + i" [label]="t('platformHero.line', 'The line under it')"
                    formControlName="body" />
                  <nx-field [id]="'platform-slide-action-' + i" [label]="t('heroAdmin.primaryLabel', 'Main button')"
                    formControlName="action" />
                  <nx-field [id]="'platform-slide-url-' + i" [label]="t('heroAdmin.primaryUrl', 'Main button link')"
                    [hint]="t('heroAdmin.urlHint', 'A path like /properties, or a full https link.')"
                    formControlName="url" />

                  @if (languages().length) {
                    <details class="slide__langs">
                      <summary>{{ t('platformHero.otherLanguages', 'This slide in other languages') }}</summary>
                      <p class="muted-on-dark">{{ t('heroAdmin.languagesHint', 'Leave a field empty and that language shows the text above.') }}</p>
                      @for (language of languages(); track language.code) {
                        <div class="lang" [attr.dir]="language.isRtl ? 'rtl' : 'ltr'">
                          <h3 class="lang__name">{{ language.nativeName }} <span>{{ language.code }}</span></h3>
                          <div class="grid">
                            <nx-field [id]="'platform-slide-' + i + '-' + language.code + '-title'" [label]="t('heroAdmin.headline', 'Headline')"
                              [value]="text(i, language.code).title" (valueChange)="setText(i, language.code, 'title', $event)" />
                            <nx-field [id]="'platform-slide-' + i + '-' + language.code + '-body'" [label]="t('platformHero.line', 'The line under it')"
                              [value]="text(i, language.code).body" (valueChange)="setText(i, language.code, 'body', $event)" />
                            <nx-field [id]="'platform-slide-' + i + '-' + language.code + '-action'" [label]="t('heroAdmin.primaryLabel', 'Main button')"
                              [value]="text(i, language.code).action" (valueChange)="setText(i, language.code, 'action', $event)" />
                          </div>
                        </div>
                      }
                    </details>
                  }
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

        <section class="panel">
          <h2 class="type-h2">{{ t('platformHero.preview', 'Preview') }}</h2>
          <div class="preview">
            @if (preview().video) {
              <video class="preview__img" [src]="preview().video" [attr.poster]="preview().poster || null"
                muted loop playsinline autoplay></video>
            } @else {
              <img class="preview__img" [src]="preview().image" alt="" />
            }
            <div class="preview__words">
              <p class="preview__title">{{ preview().title }}</p>
              <p class="preview__body">{{ preview().body }}</p>
              <span class="preview__action">{{ preview().action }}</span>
            </div>
          </div>
          <div class="actions">
            <nx-button type="button" [busy]="saving()" [disabled]="saving() || !loaded()" (pressed)="save()">
              {{ t('platformHero.save', 'Save the slider') }}
            </nx-button>
            <p class="muted-on-dark">{{ t('platformHero.saveHint', 'Saved to the platform page itself, so the page a visitor reads is the one you just wrote.') }}</p>
          </div>
        </section>
      </form>
    </div>
  `,
  styleUrl: './admin-platform-hero.page.scss'
})
export class AdminPlatformHeroPage implements OnInit {
  private readonly language = inject(LanguageService);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly saving = signal(false);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly status = signal('');

  /** The languages a slide can carry words in, which is every active language but the page's own. */
  readonly languages = signal<LanguageDraft[]>([]);

  /** The words each slide carries in each language, kept outside the form: they are per slide, not per page. */
  private readonly texts = signal<Record<string, SlideText[]>>({});

  readonly preview = signal<SlideDraft>({ key: '', image: '', video: '', poster: '', title: '', body: '', action: '', url: '' });

  readonly form: FormGroup = this.fb.group({
    slides: this.fb.array<FormGroup>([])
  });

  get slides(): FormArray { return this.form.get('slides') as FormArray; }

  constructor() {
    this.form.valueChanges.subscribe(() => this.syncPreview());
  }

  async ngOnInit(): Promise<void> {
    const saved = await this.read();
    if (!saved) {
      // Nothing has ever been saved, so the screen starts from the three the page ships with. The first save is
      // what puts them into the page.
      for (const slide of PLATFORM_SLIDES) {
        this.slides.push(this.group({
          key: slide.key, image: slide.image, video: '', poster: '',
          title: this.t(slide.titleKey, ''), body: this.t(slide.bodyKey, ''),
          action: this.t(slide.actionKey, ''), url: slide.url
        }));
      }
    }
    this.syncPreview();
    this.loaded.set(true);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** The words one slide carries in one language, empty when nothing has been written for it yet. */
  text(index: number, code: string): SlideText {
    return this.texts()[code]?.[index] ?? { title: '', body: '', action: '' };
  }

  setText(index: number, code: string, field: keyof SlideText, value: string): void {
    this.texts.update(all => {
      const list = [...(all[code] ?? [])];
      while (list.length <= index) list.push({ title: '', body: '', action: '' });
      list[index] = { ...list[index], [field]: value };
      return { ...all, [code]: list };
    });
  }

  add(): void {
    if (this.slides.length >= 8) return;
    this.slides.push(this.group({ key: `slide-${this.slides.length + 1}`, image: PLATFORM_SLIDES[0].image,
      video: '', poster: '', title: '', body: '', action: '', url: '/signup' }));
  }

  remove(index: number): void {
    if (this.slides.length <= 1) return;
    this.slides.removeAt(index);
    this.texts.update(all => Object.fromEntries(Object.entries(all).map(([code, list]) =>
      [code, list.filter((_, i) => i !== index)])));
  }

  move(index: number, delta: number): void {
    const next = index + delta;
    if (next < 0 || next >= this.slides.length) return;
    const control = this.slides.at(index);
    this.slides.removeAt(index);
    this.slides.insert(next, control);
    // The translations follow their slide, or a moved slide would be read in the wrong language's words.
    this.texts.update(all => Object.fromEntries(Object.entries(all).map(([code, list]) => {
      const copy = [...list];
      while (copy.length < this.slides.length) copy.push({ title: '', body: '', action: '' });
      const [moved] = copy.splice(index, 1);
      copy.splice(next, 0, moved ?? { title: '', body: '', action: '' });
      return [code, copy];
    })));
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.failed.set(false);
    this.status.set('');
    const value = this.form.getRawValue() as { slides: SlideDraft[] };
    try {
      // The page is one document and the hero is one block on it, so the save sends the whole page back: the hero
      // block carries this screen's slides, and every other block is echoed exactly as it was read.
      const page = await firstValueFrom(this.api.get<PlatformPageDto>('/api/platform/page').pipe(timeout(8000)));
      const own = page.defaultLanguage ?? this.language.current();
      const sections = page.sections.map(section => section.key === 'hero'
        ? { ...this.echo(section), items: value.slides.map((slide, index) => this.item(slide, index, own)) }
        : this.echo(section));

      await firstValueFrom(this.api.put('/api/platform/page', { sections }).pipe(timeout(10000)));
      this.status.set(this.t('platformHero.saved', 'Saved. The front page shows this the next time it loads.'));
    } catch (error) {
      this.failed.set(true);
      this.status.set(this.t('platformHero.failed', 'That did not save. Check the fields and try again.'));
      console.warn('platform page save failed', error);
    } finally {
      this.saving.set(false);
    }
  }

  /** One slide as the page write takes it: its media, its one link, and its words in every language. */
  private item(slide: SlideDraft, index: number, own: string): PageItemWrite {
    const video = (slide.video ?? '').trim();
    const image = (slide.image ?? '').trim();
    const poster = (slide.poster ?? '').trim();
    const translations: Record<string, PageItemText> = {
      [own]: {
        title: (slide.title ?? '').trim() || null,
        body: (slide.body ?? '').trim() || null,
        label: (slide.action ?? '').trim() || null
      }
    };
    for (const language of this.languages()) {
      const text = this.text(index, language.code);
      translations[language.code] = {
        title: (text.title ?? '').trim() || null,
        body: (text.body ?? '').trim() || null,
        label: (text.action ?? '').trim() || null
      };
    }

    return {
      // A slide that came from the page keeps its id; one this screen added has none yet, and the page creates it.
      id: /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(slide.key) ? slide.key : null,
      url: (slide.url ?? '').trim() || null,
      media: { type: video ? 'video' : image ? 'image' : null, url: video || image || null, posterUrl: poster || null },
      translations
    };
  }

  /** A block this screen does not edit, sent back as it was read so the page write leaves it exactly as it was. */
  private echo(section: PlatformPageSectionDto): PageSectionWrite {
    return {
      id: section.id,
      key: section.key,
      kind: section.kind,
      isVisible: section.isVisible,
      media: section.media,
      translations: section.translations,
      items: section.items.map(item => ({
        id: item.id, url: item.url ?? null, media: item.media, translations: item.translations ?? {}
      }))
    };
  }

  private syncPreview(): void {
    const first = this.slides.at(0)?.getRawValue() as SlideDraft | undefined;
    if (first) this.preview.set(first);
  }

  private group(slide: SlideDraft): FormGroup {
    return this.fb.group({
      key: [slide.key],
      image: [slide.image],
      video: [slide.video],
      poster: [slide.poster],
      title: [slide.title],
      body: [slide.body],
      action: [slide.action],
      url: [slide.url]
    });
  }

  /** Reads the page and takes its hero block. False means no slides are on it yet, which is not an error. */
  private async read(): Promise<boolean> {
    try {
      const page = await firstValueFrom(
        this.api.get<PlatformPageDto>('/api/platform/page').pipe(timeout(8000))
      );
      const own = page.defaultLanguage ?? this.language.current();
      this.languages.set((page.languages ?? [])
        .filter(code => code !== own)
        .map(code => {
          const known = this.language.languages().find(language => language.code === code);
          return { code, nativeName: known?.nativeName ?? code.toUpperCase(), isRtl: known?.isRtl ?? false };
        }));

      const hero = page.sections?.find(section => section.key === 'hero');
      if (!hero || !hero.items?.length) return false;

      this.slides.clear();
      const texts: Record<string, SlideText[]> = {};
      for (const item of hero.items) {
        const media = item.media;
        const ownText = item.translations?.[own];
        this.slides.push(this.group({
          key: item.id,
          image: media?.type === 'image' ? media.url ?? '' : '',
          video: media?.type === 'video' ? media.url ?? '' : '',
          poster: media?.posterUrl ?? '',
          title: ownText?.title ?? '', body: ownText?.body ?? '', action: ownText?.label ?? '',
          url: item.url ?? ''
        }));
        for (const language of this.languages()) {
          const text = item.translations?.[language.code];
          (texts[language.code] ??= []).push({
            title: text?.title ?? '', body: text?.body ?? '', action: text?.label ?? ''
          });
        }
      }
      this.texts.set(texts);
      return true;
    } catch (error) {
      this.failed.set(true);
      this.status.set(this.t('platformHero.readFailed', 'The saved slider could not be read. The page keeps showing what it has; check your access and try again.'));
      console.warn('platform page read failed', error);
      return false;
    }
  }
}

/** The words one item carries in one language. */
interface PageItemText { title?: string | null; body?: string | null; label?: string | null; value?: string | null }

/** The words one block carries in one language. */
interface PageSectionText {
  eyebrow?: string | null; title?: string | null; subtitle?: string | null;
  body?: string | null; actionLabel?: string | null; actionUrl?: string | null;
}

/** One picture or one video, and the frame a video shows before it plays. */
interface PlatformPageMedia { type: string | null; url: string | null; posterUrl: string | null }

/** One item of a block as the console reads it. */
interface PlatformPageItemDto {
  id: string;
  sortOrder: number;
  url?: string | null;
  media: PlatformPageMedia;
  translations?: Record<string, PageItemText>;
}

/** One block of the page as the console reads it. */
interface PlatformPageSectionDto {
  id: string;
  key: string;
  kind: string;
  sortOrder: number;
  isVisible: boolean;
  media: PlatformPageMedia;
  translations?: Record<string, PageSectionText>;
  items: PlatformPageItemDto[];
}

/** The page as the console reads it: every block, the languages it runs, and when it last changed. */
interface PlatformPageDto {
  slug: string;
  updatedAt?: string;
  sections: PlatformPageSectionDto[];
  languages?: string[];
  defaultLanguage?: string;
}

/** One item as the page write takes it. */
interface PageItemWrite {
  id: string | null;
  url: string | null;
  media: PlatformPageMedia;
  translations: Record<string, PageItemText>;
}

/** One block as the page write takes it. */
interface PageSectionWrite {
  id: string;
  key: string;
  kind: string;
  isVisible: boolean;
  media: PlatformPageMedia;
  translations?: Record<string, PageSectionText>;
  items: PageItemWrite[];
}
