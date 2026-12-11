import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { LanguageService } from '../../core/language.service';
import { PageSaveError, PlatformPageService } from '../../core/platform-page.service';
import {
  FIELD_LABELS, PAGE_BLOCKS, PageItem, PageMedia, PageSection, PageText, PageWrite, blockFor, emptyMedia
} from '../../core/platform-page.models';

/** The five languages the site runs, in the order the language picker shows them. */
const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' }
];

/**
 * The platform's own front page, on one screen: the nine blocks in the order a visitor reads them, every word in
 * every language, the picture or video each block carries, and the items inside it.
 *
 * It reads and writes /api/platform/page, the single writer for this page, so what the console shows and what a
 * visitor reads cannot come apart. A block that is switched off stays here with its words intact and simply does not
 * render; nothing is deleted by switching it off. The write is one transaction on the server, so a refused save
 * leaves the page exactly as it was, and the server names the box it refused so the message lands there.
 */
@Component({
  selector: 'app-admin-platform-page-editor',
  imports: [RouterLink, NxField, NxButton],
  template: `
    <div class="container page">
      <header class="top">
        <div>
          <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ t('pageEditor.title', 'The front page') }}</h1>
          <p class="muted-on-dark">{{ t('pageEditor.subtitle', 'Every block a visitor sees, in every language, in the order they read it. Nothing here is fixed in code.') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin/platform">{{ t('pageEditor.back', 'Back to the console') }}</a>
          <a class="top__link" routerLink="/" target="_blank" rel="noopener">{{ t('pageEditor.view', 'View the page') }}</a>
        </div>
      </header>

      @if (status()) {
        <p class="notice" [class.notice--bad]="failed()" role="status">{{ status() }}</p>
      }

      @if (loading()) {
        <p class="muted-on-dark">{{ t('pageEditor.loading', 'Reading the page...') }}</p>
      } @else {
        <div class="pp">
          <nav class="pp__list" [attr.aria-label]="t('pageEditor.blocks', 'Blocks')">
            @for (block of sections(); track block.key; let i = $index) {
              <div class="pp__row" [class.pp__row--on]="block.key === selected()">
                <button type="button" class="pp__pick" (click)="selected.set(block.key)">
                  <span class="pp__name">{{ labelFor(block) }}</span>
                  <span class="pp__key">{{ block.key }}</span>
                </button>
                <span class="pp__state" [class.pp__state--off]="!block.isVisible">
                  {{ block.isVisible ? t('pageEditor.shown', 'Shown') : t('pageEditor.hidden', 'Hidden') }}
                </span>
                <div class="pp__tools">
                  <button type="button" class="pp__tool" (click)="toggle(block)"
                    [attr.aria-pressed]="block.isVisible">{{ block.isVisible ? t('pageEditor.hide', 'Hide') : t('pageEditor.show', 'Show') }}</button>
                  <button type="button" class="pp__tool" (click)="move(i, -1)" [disabled]="i === 0"
                    [attr.aria-label]="t('pageEditor.up', 'Move up')">↑</button>
                  <button type="button" class="pp__tool" (click)="move(i, 1)" [disabled]="i === sections().length - 1"
                    [attr.aria-label]="t('pageEditor.down', 'Move down')">↓</button>
                  <button type="button" class="pp__tool pp__tool--danger" (click)="askRemove(block)"
                    [disabled]="block.canRemove === false"
                    [attr.title]="block.canRemove === false ? t('pageEditor.cannotRemove', 'The page cannot do without this block, so it cannot be removed.') : null"
                    [attr.aria-label]="t('pageEditor.remove', 'Remove this block')">{{ t('pageEditor.remove', 'Remove') }}</button>
                </div>
              </div>
            }

            <div class="pp__add">
              <h3 class="pp__addTitle">{{ t('pageEditor.addTitle', 'Add a block') }}</h3>
              @if (!kinds().length) {
                <p class="muted-on-dark">{{ t('pageEditor.addNone', 'This page takes no new blocks yet.') }}</p>
              } @else {
                <label class="pp__select">
                  <span>{{ t('pageEditor.addKind', 'Kind of block') }}</span>
                  <select [value]="addingKind()" (change)="addingKind.set($any($event.target).value)">
                    @for (kind of kinds(); track kind) { <option [value]="kind">{{ kindLabel(kind) }}</option> }
                  </select>
                </label>
                <label class="pp__select">
                  <span>{{ t('pageEditor.addAfter', 'Goes under') }}</span>
                  <select [value]="addingAfter()" (change)="addingAfter.set($any($event.target).value)">
                    <option value="">{{ t('pageEditor.addFirst', 'At the top of the page') }}</option>
                    @for (block of sections(); track block.key) { <option [value]="block.key">{{ labelFor(block) }}</option> }
                  </select>
                </label>
                <nx-button variant="outline" [disabled]="actionBusy()" (click)="addBlock()">{{ t('pageEditor.addAction', 'Add it') }}</nx-button>
                <p class="muted-on-dark">{{ t('pageEditor.addHint', 'The new block arrives empty and switched off, so the page does not change until you write it and switch it on.') }}</p>
              }
            </div>

            @if (removing(); as key) {
              <div class="pp__confirm" role="alertdialog" [attr.aria-label]="t('pageEditor.removeTitle', 'Remove this block?')">
                <p class="pp__confirmTitle">{{ t('pageEditor.removeAsk', 'Remove this block?') }} <strong>{{ label(key) }}</strong></p>
                <p class="muted-on-dark">{{ t('pageEditor.removeBody', 'Its words go with it. Switching a block off keeps them; removing does not.') }}</p>
                <div class="pp__confirmActions">
                  <nx-button variant="outline" (click)="removing.set(null)">{{ t('pageEditor.cancel', 'Cancel') }}</nx-button>
                  <nx-button [busy]="actionBusy()" (click)="confirmRemove()">{{ t('pageEditor.confirmRemove', 'Yes, remove it') }}</nx-button>
                </div>
              </div>
            }
          </nav>

          <section class="pp__edit">
            @if (current(); as s) {
              <div class="pp__head">
                <h2 class="type-h2">{{ labelFor(s) }}</h2>
                <p class="muted-on-dark">{{ hint(s.key) }}</p>
              </div>

              <div class="pp__langs" role="tablist">
                @for (l of languages(); track l.code) {
                  <button type="button" role="tab" class="pp__lang" [class.pp__lang--on]="lang() === l.code"
                    [attr.aria-selected]="lang() === l.code" (click)="lang.set(l.code)">{{ l.name }}</button>
                }
              </div>

              @for (field of fields(s.key); track field) {
                <nx-field [id]="'pp-' + s.key + '-' + lang() + '-' + field"
                  [type]="field === 'body' ? 'textarea' : 'text'"
                  [label]="fieldLabel(field) + ' - ' + languageName()"
                  [hint]="errorFor(s.key, field)"
                  [value]="text(s, field)"
                  (valueChange)="setText(s, field, $event)" />
              }

              <h3 class="type-h3">{{ t('pageEditor.media', 'Picture or video') }}</h3>
              <p class="muted-on-dark">{{ t('pageEditor.mediaHint', 'A video plays in place of the picture, and a video with no poster shows its first frame. Leave it empty and the block renders without one.') }}</p>
              <div class="pp__media">
                <label class="pp__select">
                  <span>{{ t('pageEditor.mediaType', 'Kind') }}</span>
                  <select [value]="s.media.type ?? 'none'" (change)="setMediaType(s, $any($event.target).value)">
                    <option value="none">{{ t('pageEditor.mediaNone', 'None') }}</option>
                    <option value="image">{{ t('pageEditor.mediaImage', 'Picture') }}</option>
                    <option value="video">{{ t('pageEditor.mediaVideo', 'Video') }}</option>
                  </select>
                </label>
                <nx-field [id]="'pp-' + s.key + '-media-url'" [label]="s.media.type === 'video' ? t('pageEditor.videoUrl', 'Video address') : t('pageEditor.imageUrl', 'Picture address')"
                  [hint]="errorFor(s.key, 'media')" [value]="s.media.url ?? ''" (valueChange)="setMediaUrl(s, $event)" />
                @if (s.media.type === 'video') {
                  <nx-field [id]="'pp-' + s.key + '-media-poster'" [label]="t('pageEditor.posterUrl', 'Poster frame address')"
                    [value]="s.media.posterUrl ?? ''" (valueChange)="setMediaPoster(s, $event)" />
                }
              </div>

              @if (hasItems(s.key)) {
                <h3 class="type-h3">{{ t('pageEditor.items', 'Items') }}</h3>
                <p class="muted-on-dark">{{ t('pageEditor.itemsHint', 'Each item is its own title and body, and its own picture if it has one. Removing an item removes it from the page.') }}</p>
                @for (item of s.items; track item; let i = $index) {
                  <div class="pp__item">
                    <div class="pp__item-head">
                      <span class="pp__item-num">{{ i + 1 }}</span>
                      <div class="pp__tools">
                        <button type="button" class="pp__tool" (click)="moveItem(s, i, -1)" [disabled]="i === 0"
                          [attr.aria-label]="t('pageEditor.up', 'Move up')">↑</button>
                        <button type="button" class="pp__tool" (click)="moveItem(s, i, 1)" [disabled]="i === s.items.length - 1"
                          [attr.aria-label]="t('pageEditor.down', 'Move down')">↓</button>
                        <button type="button" class="pp__tool pp__tool--remove" (click)="removeItem(s, i)">{{ t('pageEditor.remove', 'Remove') }}</button>
                      </div>
                    </div>
                    @for (field of itemFields(s.key); track field) {
                      <nx-field [id]="'pp-' + s.key + '-' + i + '-' + lang() + '-' + field"
                        [type]="field === 'body' ? 'textarea' : 'text'"
                        [label]="fieldLabel(field) + ' - ' + languageName()"
                        [hint]="errorForItem(s.key, i, field)"
                        [value]="itemText(item, field)"
                        (valueChange)="setItemText(item, field, $event)" />
                    }
                  </div>
                }
                <nx-button variant="ghost" (click)="addItem(s)">{{ t('pageEditor.addItem', 'Add an item') }}</nx-button>
              }
            }
          </section>
        </div>

        <div class="pp__save">
          <nx-button variant="primary" [disabled]="saving()" (click)="save()">{{ t('pageEditor.save', 'Save the page') }}</nx-button>
          <span class="muted-on-dark">{{ savedAt() }}</span>
        </div>
      }
    </div>
  `,
  styleUrl: './admin-platform-page-editor.page.scss'
})
export class AdminPlatformPageEditorPage {
  private readonly service = inject(PlatformPageService);
  readonly language = inject(LanguageService);

  /**
   * The languages this workspace actually runs, from the console read. Offering a tab for a language the write
   * refuses would be a screen that cannot save, so the tabs come from the API and the shipped five are only the
   * fallback for a read that did not carry them.
   */
  readonly languages = computed(() => {
    const codes = this.pageLanguages();
    return codes.length
      ? codes.map(code => ({ code, name: LANGUAGES.find(l => l.code === code)?.name ?? code }))
      : LANGUAGES;
  });

  private readonly pageLanguages = signal<string[]>([]);
  readonly sections = signal<PageSection[]>([]);
  readonly selected = signal('hero');
  readonly lang = signal('en');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly status = signal('');
  readonly failed = signal(false);
  readonly savedAt = signal('');
  /** The kinds the server says a block can be, in its own order. Empty until the page is read. */
  readonly kinds = signal<string[]>([]);
  readonly addingKind = signal('');
  readonly addingAfter = signal('');
  readonly removing = signal<string | null>(null);
  readonly actionBusy = signal(false);
  /** The box the server refused, by the path it sent back, so the message lands on that field. */
  private readonly fieldErrors = signal<{ path: string; message: string } | null>(null);

  readonly current = computed(() => this.sections().find(section => section.key === this.selected()) ?? null);

  constructor() { void this.load(); }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await this.service.read();
      this.sections.set(page.sections ?? []);
      this.pageLanguages.set(page.languages ?? []);
      this.kinds.set(page.kinds ?? []);
      if (!this.addingKind() && page.kinds?.length) this.addingKind.set(page.kinds[0]);
      const preferred = page.defaultLanguage;
      if (preferred && (page.languages ?? []).includes(preferred)) this.lang.set(preferred);
      this.savedAt.set(page.updatedAt ? `Saved ${new Date(page.updatedAt).toLocaleString()}` : '');
      this.status.set('');
      this.failed.set(false);
    } catch (error) {
      this.failed.set(true);
      this.status.set(error instanceof Error ? error.message : 'The page could not be read.');
    } finally {
      this.loading.set(false);
    }
  }

  label(key: string): string { return this.language.t(`pageEditor.block.${key}`, blockFor(key).label); }
  /**
   * A block's name in the list and above its fields. A block the page shipped with has its own words; one added from
   * the console has a key the dictionary has never seen, so it is named by its kind rather than by that key.
   */
  labelFor(section: PageSection): string {
    const known = this.language.t(`pageEditor.block.${section.key}`, '');
    if (known) return known;
    const fallback = blockFor(section.key).label;
    return fallback === section.key ? this.kindLabel(section.kind) : fallback;
  }
  /** A kind as the picker names it: the words the dictionary carries for it, and the kind itself when it has none. */
  kindLabel(kind: string): string { return this.language.t(`pageEditor.kind.${kind}`, kind); }

  /**
   * Adding a block: the kind comes from the server's own list, the place from the blocks already on the page, and the
   * answer names the key the server chose, so the new block is selected and ready to write. It arrives empty and
   * switched off, which is why nothing on the public page changes yet.
   */
  async addBlock(): Promise<void> {
    if (!this.addingKind()) return;
    this.actionBusy.set(true);
    this.failed.set(false);
    try {
      const result = await this.service.addBlock(this.addingKind(), this.addingAfter() || null);
      const page = await this.service.read();
      this.sections.set(page.sections ?? []);
      if (result.added?.key) this.selected.set(result.added.key);
      this.addingAfter.set('');
      this.status.set(this.t('pageEditor.added', 'The block was added, empty and switched off. Write it, then switch it on.'));
    } catch (error) {
      this.failed.set(true);
      this.status.set(error instanceof Error ? error.message : this.t('pageEditor.addFailed', 'The block could not be added.'));
    } finally {
      this.actionBusy.set(false);
    }
  }

  /** A block the page cannot do without has no remove control, so asking is only reachable where removing is allowed. */
  askRemove(block: PageSection): void {
    if (block.canRemove === false) return;
    this.removing.set(block.key);
  }

  async confirmRemove(): Promise<void> {
    const key = this.removing();
    if (!key) return;
    this.actionBusy.set(true);
    this.failed.set(false);
    try {
      await this.service.removeBlock(key);
      const page = await this.service.read();
      this.sections.set(page.sections ?? []);
      if (this.selected() === key) this.selected.set(page.sections?.[0]?.key ?? 'hero');
      this.removing.set(null);
      this.status.set(this.t('pageEditor.removed', 'The block was removed from the page.'));
    } catch (error) {
      this.failed.set(true);
      this.status.set(error instanceof Error ? error.message : this.t('pageEditor.removeFailed', 'The block could not be removed.'));
    } finally {
      this.actionBusy.set(false);
    }
  }
  hint(key: string): string { return this.language.t(`pageEditor.blockHint.${key}`, blockFor(key).hint); }
  fields(key: string): string[] { return blockFor(key).fields; }
  hasItems(key: string): boolean { return blockFor(key).items; }
  /** An item is a card or a quote: a title and a body, a label and a value on a stats block, and its own media. */
  itemFields(key: string): string[] { return blockFor(key).itemFields ?? ['title', 'body']; }
  fieldLabel(field: string): string { return this.language.t(`pageEditor.field.${field}`, FIELD_LABELS[field] ?? field); }
  languageName(): string { return this.languages().find(l => l.code === this.lang())?.name ?? this.lang(); }
  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  text(section: PageSection, field: string): string { return section.translations[this.lang()]?.[field] ?? ''; }

  setText(section: PageSection, field: string, value: string): void {
    this.patch(section, translations => {
      translations[this.lang()] = { ...(translations[this.lang()] ?? {}), [field]: value };
    });
  }

  itemText(item: PageItem, field: string): string { return item.translations[this.lang()]?.[field] ?? ''; }

  setItemText(item: PageItem, field: string, value: string): void {
    item.translations = { ...item.translations, [this.lang()]: { ...(item.translations[this.lang()] ?? {}), [field]: value } };
    this.touch();
  }

  setMediaType(section: PageSection, type: string): void {
    const media: PageMedia = type === 'none'
      ? emptyMedia()
      : { type: type === 'video' ? 'video' : 'image', url: section.media.url, posterUrl: section.media.posterUrl };
    this.patch(section, () => { section.media = media; });
  }

  setMediaUrl(section: PageSection, url: string): void { this.patch(section, () => { section.media = { ...section.media, url: url || null }; }); }
  setMediaPoster(section: PageSection, url: string): void { this.patch(section, () => { section.media = { ...section.media, posterUrl: url || null }; }); }

  toggle(section: PageSection): void { this.patch(section, () => { section.isVisible = !section.isVisible; }); }

  move(index: number, delta: number): void {
    const list = [...this.sections()];
    const to = index + delta;
    if (to < 0 || to >= list.length) return;
    [list[index], list[to]] = [list[to], list[index]];
    this.sections.set(list);
  }

  addItem(section: PageSection): void {
    this.patch(section, () => {
      section.items = [...section.items, { media: emptyMedia(), translations: { [this.lang()]: { title: '', body: '' } } }];
    });
  }

  removeItem(section: PageSection, index: number): void {
    this.patch(section, () => { section.items = section.items.filter((_, i) => i !== index); });
  }

  moveItem(section: PageSection, index: number, delta: number): void {
    const to = index + delta;
    if (to < 0 || to >= section.items.length) return;
    this.patch(section, () => {
      const items = [...section.items];
      [items[index], items[to]] = [items[to], items[index]];
      section.items = items;
    });
  }

  /** The message for one box, when the server refused exactly that box. */
  errorFor(key: string, field: string): string {
    const error = this.fieldErrors();
    if (!error) return '';
    const sectionIndex = this.sections().findIndex(section => section.key === key);
    const matchesSection = error.path === `sections[${sectionIndex}]`;
    const matchesField = error.path.endsWith(`.${field}`) && (error.path.includes(`translations.${this.lang()}`) || !error.path.includes('translations.'));
    return matchesField && error.path.includes(`sections[${sectionIndex}]`) ? error.message : matchesSection ? error.message : '';
  }

  errorForItem(key: string, index: number, field: string): string {
    const error = this.fieldErrors();
    if (!error) return '';
    const sectionIndex = this.sections().findIndex(section => section.key === key);
    return error.path === `sections[${sectionIndex}].items[${index}].translations.${this.lang()}.${field}` ? error.message : '';
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.fieldErrors.set(null);
    try {
      const page = await this.service.save(this.payload());
      this.sections.set(page.sections ?? this.sections());
      this.savedAt.set(page.updatedAt ? `Saved ${new Date(page.updatedAt).toLocaleString()}` : '');
      this.failed.set(false);
      this.status.set(this.language.t('pageEditor.saved', 'Saved. The page is live.'));
    } catch (error) {
      const refusal = error instanceof PageSaveError ? error : null;
      this.failed.set(true);
      this.fieldErrors.set(refusal?.fieldPath ? { path: refusal.fieldPath, message: refusal.message } : null);
      this.status.set(refusal?.fieldPath
        ? `${refusal.message} (${refusal.fieldPath})`
        : (error instanceof Error ? error.message : 'The save failed.'));
    } finally {
      this.saving.set(false);
    }
  }

  /** The whole page, in the order on screen. Position is the order; the server takes it from the array. */
  private payload(): PageWrite {
    return {
      slug: 'platform',
      sections: this.sections().map(section => ({
        id: section.id,
        key: section.key,
        kind: section.kind,
        isVisible: section.isVisible,
        media: section.media,
        translations: section.translations,
        items: section.items.map(item => ({ ...(item.id ? { id: item.id } : {}), media: item.media, translations: item.translations }))
      }))
    };
  }

  private patch(section: PageSection, change: (translations: Record<string, PageText>) => void): void {
    change(section.translations);
    this.touch();
  }

  /** Signal inputs hold the same objects, so a change inside one needs the list replaced to reach the screen. */
  private touch(): void { this.sections.set([...this.sections()]); }
}
