import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { LanguageService } from '../../core/language.service';
import { carriesDesignedBands } from '../../core/platform-page-bands';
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
    <div class="op-page">
      <header class="top">
        <div>
          <p class="eyebrow">{{ t('op.eyebrow', 'PLATFORM') }}</p>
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
                  <span class="pp__name">{{ label(block.key) }}</span>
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
                </div>
              </div>
            }

            <!-- Adding a block is its own call, not part of the page write: the server owns the id and the key, and it
                 refuses any block in sections that is not already on the page. The kinds come from the API, so a kind
                 added to the backend shows up here without a front-end change. -->
            <div class="pp__add">
              <label class="pp__addPick">
                <span>{{ t('pageEditor.addBlockKind', 'A block to add') }}</span>
                <select [value]="addKind()" (change)="addKind.set($any($event.target).value)">
                  @for (kind of kinds(); track kind) {
                    <option [value]="kind">{{ label(kind) }}</option>
                  }
                </select>
              </label>
              <button type="button" class="pp__addGo" (click)="addBlock()" [disabled]="adding() || !kinds().length">
                {{ adding() ? t('pageEditor.adding', 'Adding...') : t('pageEditor.addBlock', 'Add the block') }}
              </button>
              <p class="pp__addNote">
                {{ t('pageEditor.addBlockNote', 'It is added switched off and empty. Fill it in and save the page to put it on the live page.') }}
              </p>
            </div>
          </nav>

          <section class="pp__edit">
            @if (current(); as s) {
              <div class="pp__head">
                <h2 class="type-h2">{{ label(s.key) }}</h2>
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
                <p class="muted-on-dark">{{ itemsHint(s.key) }}</p>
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
                    <div class="pp__media">
                      <label class="pp__select">
                        <span>{{ t('pageEditor.itemMediaType', 'Picture or video') }}</span>
                        <select [value]="item.media.type ?? 'none'" (change)="setItemMediaType(s, item, $any($event.target).value)">
                          <option value="none">{{ t('pageEditor.mediaNone', 'None') }}</option>
                          <option value="image">{{ t('pageEditor.mediaImage', 'Picture') }}</option>
                          <option value="video">{{ t('pageEditor.mediaVideo', 'Video') }}</option>
                        </select>
                      </label>
                      <nx-field [id]="'pp-' + s.key + '-' + i + '-media-url'" [label]="item.media.type === 'video' ? t('pageEditor.videoUrl', 'Video address') : t('pageEditor.imageUrl', 'Picture address')"
                        [value]="item.media.url ?? ''" (valueChange)="setItemMediaUrl(s, item, $event)" />
                      <nx-field [id]="'pp-' + s.key + '-' + i + '-url'" [label]="itemLinkLabel(s.key)"
                        [hint]="itemLinkHint(s.key)"
                        [value]="item.url ?? ''" (valueChange)="setItemUrl(s, item, $event)" />
                      @if (item.media.type === 'video') {
                        <nx-field [id]="'pp-' + s.key + '-' + i + '-media-poster'" [label]="t('pageEditor.posterUrl', 'Poster frame address')"
                          [value]="item.media.posterUrl ?? ''" (valueChange)="setItemMediaPoster(s, item, $event)" />
                      }
                    </div>
                    @for (field of itemFields(s.key); track field) {
                      <nx-field [id]="'pp-' + s.key + '-' + i + '-' + lang() + '-' + field"
                        [type]="field === 'body' ? 'textarea' : 'text'"
                        [label]="itemFieldLabel(s.key, field) + ' - ' + languageName()"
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

        <!-- A page file replaces the whole page. It is the only way a page drafted elsewhere reaches his own product
             without being retyped, so it says which blocks it will remove before he presses, not after. -->
        <section class="pp__import">
          <h2 class="type-h3">{{ t('pageEditor.importTitle', 'Import a page') }}</h2>
          <p class="muted-on-dark">{{ t('pageEditor.importHint', 'A page file in the shape this console saves. The whole page is replaced: the blocks in the file take the page, and the blocks that are not in it are removed.') }}</p>
          <label class="pp__importPick">
            <input type="file" accept="application/json,.json" (change)="pickImport($event)" />
            <span>{{ t('pageEditor.importChoose', 'Choose a page file') }}</span>
          </label>
          @if (importError()) { <p class="pp__importBad" role="alert">{{ importError() }}</p> }
          @if (importPlan(); as plan) {
            <ul class="pp__importPlan">
              <li>{{ t('pageEditor.importBlocks', 'Blocks in the file') }}: <strong>{{ plan.total }}</strong></li>
              <li>{{ t('pageEditor.importCreated', 'Will be created') }}: <strong>{{ plan.created.length ? plan.created.join(', ') : '—' }}</strong></li>
              <li>{{ t('pageEditor.importRemoved', 'Will be removed') }}: <strong>{{ plan.removed.length ? plan.removed.join(', ') : t('pageEditor.importNothingRemoved', 'nothing') }}</strong></li>
            </ul>
            @if (plan.removed.length) {
              <p class="pp__importWarn" role="alert">{{ t('pageEditor.importRemoveWarn', 'Those blocks and everything typed into them go when the page is replaced.') }}</p>
            }
            <div class="pp__importActions">
              <nx-button variant="primary" [disabled]="importing()" (click)="confirmImport()">{{ t('pageEditor.importConfirm', 'Replace the page') }}</nx-button>
              <nx-button variant="ghost" (click)="cancelImport()">{{ t('pageEditor.importCancel', 'Cancel') }}</nx-button>
            </div>
          }
          @if (importResult()) { <p class="pp__importDone" role="status">{{ importResult() }}</p> }
        </section>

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
  /** The kinds the API offers, in the API's own order. Empty until the read answers. */
  readonly kinds = signal<string[]>([]);
  readonly addKind = signal('');
  readonly adding = signal(false);
  readonly saving = signal(false);
  readonly status = signal('');
  readonly failed = signal(false);
  readonly savedAt = signal('');
  /** The file that was picked, what it will do, and what the server said after it did it. */
  readonly importPlan = signal<{ total: number; created: string[]; removed: string[]; page: unknown } | null>(null);
  readonly importError = signal('');
  readonly importResult = signal('');
  readonly importing = signal(false);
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
      const kinds = page.kinds ?? [];
      this.kinds.set(kinds);
      if (!kinds.includes(this.addKind())) this.addKind.set(kinds[0] ?? '');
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
  hint(key: string): string { return this.language.t(`pageEditor.blockHint.${key}`, blockFor(key).hint); }
  fields(key: string): string[] { return blockFor(key).fields; }
  hasItems(key: string): boolean { return blockFor(key).items; }
  /** An item is a card or a quote: a title and a body, a label and a value on a stats block, and its own media. */
  itemFields(key: string): string[] { return blockFor(key).itemFields ?? ['title', 'body']; }
  /**
   * What the items are on this block. A slide is a slide, not a card, and the hint says how the hero reads them: two
   * or more step through themselves, one is a single picture.
   */
  itemsHint(key: string): string {
    return key === 'hero'
      ? this.t('pageEditor.heroItemsHint', 'Each item is one slide: its own words, the picture or video it carries, and the button on it. Two or more slides step through themselves; one slide is a single picture.')
      : this.t('pageEditor.itemsHint', 'Each item is its own title and body, and its own picture if it has one. Removing an item removes it from the page.');
  }
  itemFieldLabel(key: string, field: string): string {
    return blockFor(key).itemFieldLabels?.[field] ?? FIELD_LABELS[field] ?? field;
  }
  /** A slide's link is its button's destination; on any other block it is where a card goes. */
  itemLinkLabel(key: string): string {
    return blockFor(key).itemLink?.label ?? this.t('pageEditor.itemLink', 'Where this item links to');
  }
  itemLinkHint(key: string): string {
    return blockFor(key).itemLink?.hint ?? this.t('pageEditor.itemLinkHint', 'Optional. A visitor who picks this item goes here.');
  }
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

  /**
   * A picture on one item, which is how a slide and a full-bleed panel get theirs. The block's own picture is a
   * different field on a different object, so a panel with no picture of its own is not given the block's.
   */
  setItemMediaType(section: PageSection, item: PageItem, type: string): void {
    this.patch(section, () => {
      item.media = type === 'none'
        ? emptyMedia()
        : { type: type === 'video' ? 'video' : 'image', url: item.media.url, posterUrl: item.media.posterUrl };
    });
  }

  setItemUrl(section: PageSection, item: PageItem, url: string): void {
    this.patch(section, () => { item.url = url || null; });
  }

  setItemMediaUrl(section: PageSection, item: PageItem, url: string): void {
    this.patch(section, () => { item.media = { ...item.media, url: url || null }; });
  }

  setItemMediaPoster(section: PageSection, item: PageItem, url: string): void {
    this.patch(section, () => { item.media = { ...item.media, posterUrl: url || null }; });
  }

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

  /**
   * Adds one block and reads the page back. The block arrives switched off and empty, so the screen says that rather
   * than leaving him to wonder why the page did not change; the next save is what puts it on the public page.
   */
  async addBlock(): Promise<void> {
    const kind = this.addKind();
    if (!kind || this.adding()) return;
    this.adding.set(true);
    this.failed.set(false);
    try {
      const { page, added } = await this.service.addBlock(kind, this.selected());
      this.sections.set(page.sections ?? []);
      this.pageLanguages.set(page.languages ?? this.pageLanguages());
      this.kinds.set(page.kinds ?? this.kinds());
      if (added?.key) this.selected.set(added.key);
      this.status.set(this.language.t(
        'pageEditor.added',
        'Added, switched off and empty. Fill it in and save the page to put it on the live page.'
      ));
    } catch (error) {
      this.failed.set(true);
      this.status.set(error instanceof Error ? error.message : 'The block could not be added.');
    } finally {
      this.adding.set(false);
    }
  }

  /** Reads the file, refuses it in words a person can act on, then shows what it will do before it does it. */
  async pickImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.importPlan.set(null);
    this.importResult.set('');
    this.importError.set('');
    if (!file) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      this.importError.set(this.t('pageEditor.importNotJson', 'That file is not JSON, so it is not a page.'));
      input.value = '';
      return;
    }
    const problem = this.pageProblem(parsed);
    if (problem) {
      this.importError.set(problem);
      input.value = '';
      return;
    }
    const incoming = (parsed as { sections: { key: string }[] }).sections;
    const incomingKeys = incoming.map(section => section.key);
    const currentKeys = this.sections().map(section => section.key);
    this.importPlan.set({
      total: incoming.length,
      created: incomingKeys.filter(key => !currentKeys.includes(key)),
      removed: currentKeys.filter(key => !incomingKeys.includes(key)),
      page: parsed
    });
    input.value = '';
  }

  /** What is wrong with the file, said in the words of the shape rather than the words of a parser. */
  private pageProblem(value: unknown): string | null {
    const bad = (why: string): string => `${this.t('pageEditor.importBadFile', 'That file is not a page.')} ${why}`;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return bad(this.t('pageEditor.importNotObject', 'It is not an object.'));
    const page = value as { sections?: unknown };
    if (!Array.isArray(page.sections)) return bad(this.t('pageEditor.importNoSections', 'It has no sections.'));
    if (page.sections.length === 0) return bad(this.t('pageEditor.importEmpty', 'It has no blocks.'));
    const keys: string[] = [];
    for (const [index, section] of page.sections.entries()) {
      if (!section || typeof section !== 'object') return bad(`sections[${index}]`);
      const block = section as { key?: unknown; kind?: unknown; translations?: unknown; items?: unknown };
      if (typeof block.key !== 'string' || !block.key.trim()) return bad(`sections[${index}].key`);
      if (typeof block.kind !== 'string' || !block.kind.trim()) return bad(`sections[${index}].kind`);
      if (!block.translations || typeof block.translations !== 'object') return bad(`sections[${index}].translations`);
      if (block.items !== undefined && block.items !== null && !Array.isArray(block.items)) return bad(`sections[${index}].items`);
      keys.push(block.key);
    }
    const repeated = keys.find((key, index) => keys.indexOf(key) !== index);
    if (repeated) return bad(`sections: ${repeated}`);
    return null;
  }

  async confirmImport(): Promise<void> {
    const plan = this.importPlan();
    if (!plan || this.importing()) return;
    this.importing.set(true);
    this.importError.set('');
    try {
      const answer = await this.service.replace(plan.page);
      this.importPlan.set(null);
      await this.load();
      if (answer.updatedAt) this.savedAt.set(`Saved ${new Date(answer.updatedAt).toLocaleString()}`);
      const created = (answer.created ?? []).map(block => block.key);
      const removed = answer.removedKeys ?? [];
      this.importResult.set([
        this.t('pageEditor.importDone', 'The page was replaced.'),
        `${answer.sections ?? 0} ${this.t('pageEditor.importBlocksShort', 'blocks')}`,
        created.length ? `+${created.join(', ')}` : '',
        removed.length ? `−${removed.join(', ')}` : ''
      ].filter(Boolean).join(' · '));
    } catch (error) {
      this.importError.set(error instanceof Error ? error.message : this.t('pageEditor.importFailed', 'The import failed.'));
    } finally {
      this.importing.set(false);
    }
  }

  cancelImport(): void {
    this.importPlan.set(null);
    this.importError.set('');
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.fieldErrors.set(null);
    try {
      const page = await this.service.save(this.payload());
      // The route answers with the page it stored, so the screen shows what is really there rather than what was
      // sent. A route that answers with a count instead is read back, so the editor never keeps a stale list.
      this.sections.set(page?.sections?.length ? page.sections : await this.reload());
      this.savedAt.set(page.updatedAt ? `Saved ${new Date(page.updatedAt).toLocaleString()}` : '');
      this.failed.set(false);
      // What was written, and whether the reader will see it. A saved page that carries none of the design's own bands
      // is stored but not rendered - the front page keeps the designed page - so the banner must not say "live".
      this.status.set(carriesDesignedBands(this.sections())
        ? this.language.t('pageEditor.saved', 'Saved. The front page shows it.')
        : this.language.t('pageEditor.savedDesign', 'Saved. The front page still shows the designed page until this page carries the new blocks.'));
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

  /** The page as the API now holds it, for a save that answered without one. */
  private async reload(): Promise<PageSection[]> {
    try { return (await this.service.read()).sections; }
    catch { return this.sections(); }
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
        items: section.items.map(item => ({ ...(item.id ? { id: item.id } : {}), url: item.url ?? null, media: item.media, translations: item.translations }))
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
