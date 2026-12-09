import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { Language } from '../../core/models';
import { PUBLIC_STRING_GROUPS } from '../../core/public-strings';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';

interface TranslationRow { id: string; languageCode: string; namespace: string; entityKey: string; field: string; value: string }

/**
 * The wording the site uses around its content: buttons, labels, empty states, form fields. It ships in five
 * language files, which meant a change of one word needed a release. Here each string can be rewritten per
 * language and the site reads the workspace's version over the shipped one.
 */
@Component({
  selector: 'app-admin-strings',
  imports: [NxField, NxButton],
  template: `
    <div class="page">
      <header class="head">
        <p class="eyebrow">{{ t('strings.eyebrow', 'SITE') }}</p>
        <h1 class="type-h1">{{ t('strings.title', 'Interface text') }}</h1>
        <p class="head__sub">{{ t('strings.sub', 'Every label, button and message the site shows around its content. An empty field keeps the shipped wording.') }}</p>
      </header>

      <div class="langs" role="group" [attr.aria-label]="t('strings.language', 'Language')">
        @for (option of languages(); track option.code) {
          <button class="lang" type="button" [class.is-on]="code() === option.code" (click)="pick(option.code)">
            {{ option.nativeName || option.name }}
          </button>
        }
      </div>

      <nx-field id="strings-search" [label]="t('strings.search', 'Find a string')"
        [hint]="t('strings.searchHint', 'Type a word from the shipped wording, or part of a key.')"
        [value]="search()" (valueChange)="search.set($event)" />

      <p class="count">{{ shownCount() }} {{ t('strings.count', 'strings') }} · {{ overriddenCount() }} {{ t('strings.replaced', 'replaced in this language') }} · {{ changedCount() }} {{ t('strings.changed', 'unsaved') }}</p>

      @for (group of filtered(); track group.key) {
        <section class="panel">
          <h2 class="type-h3">{{ group.key }}</h2>
          <ul class="rows">
            @for (key of group.keys; track key) {
              <li class="row">
                <div class="row__meta">
                  <code class="row__key">{{ key }}</code>
                  <p class="row__default">{{ defaults()[key] || '—' }}</p>
                </div>
                <nx-field [id]="'string-' + key" [label]="t('strings.value', 'Shown as')"
                  [value]="drafts()[key] ?? ''" (valueChange)="setDraft(key, $event)" />
              </li>
            }
          </ul>
        </section>
      }

      <div class="actions">
        <nx-button [busy]="saving()" (pressed)="save()">{{ t('strings.save', 'Save this language') }}</nx-button>
        @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
      </div>
    </div>
  `,
  styleUrl: './admin-strings.page.scss'
})
export class AdminStringsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);

  readonly code = signal('ar');
  readonly defaults = signal<Record<string, string>>({});
  readonly saved = signal<Record<string, string>>({});
  readonly drafts = signal<Record<string, string>>({});
  readonly search = signal('');
  readonly saving = signal(false);
  readonly notice = signal<string | null>(null);
  readonly languages = computed<Language[]>(() => this.language.languages());

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const defaults = this.defaults();
    return PUBLIC_STRING_GROUPS
      .map(group => ({
        key: group.key,
        keys: term
          ? group.keys.filter(key => key.toLowerCase().includes(term) || (defaults[key] ?? '').toLowerCase().includes(term))
          : group.keys
      }))
      .filter(group => group.keys.length > 0);
  });

  readonly shownCount = computed(() => this.filtered().reduce((total, group) => total + group.keys.length, 0));
  readonly overriddenCount = computed(() => Object.values(this.saved()).filter(value => !!value).length);

  readonly changedCount = computed(() => {
    const drafts = this.drafts();
    const saved = this.saved();
    return Object.keys(drafts).filter(key => (drafts[key] ?? '') !== (saved[key] ?? '')).length;
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    try {
      this.defaults.set(await firstValueFrom(this.http.get<Record<string, string>>('/assets/i18n/en.json')));
    } catch {
      this.defaults.set({});
    }
    const first = this.languages().find(option => !option.isDefault) ?? this.languages()[0];
    await this.pick(first?.code ?? 'ar');
  }

  async pick(code: string): Promise<void> {
    this.code.set(code);
    this.notice.set(null);
    try {
      const rows = await this.api
        .get<TranslationRow[]>('/api/admin/content/translations', { ns: 'ui', language: code, take: 1000 })
        .toPromise() ?? [];
      const values: Record<string, string> = {};
      for (const row of rows) values[row.entityKey] = row.value;
      this.saved.set(values);
      this.drafts.set({ ...values });
    } catch {
      this.saved.set({});
      this.drafts.set({});
      this.notice.set(this.t('strings.loadFailed', 'The saved wording could not be read just now.'));
    }
  }

  setDraft(key: string, value: string): void {
    this.drafts.update(current => ({ ...current, [key]: value }));
    this.notice.set(null);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.notice.set(null);
    try {
      const drafts = this.drafts();
      const translations = Object.entries(drafts)
        .map(([entityKey, value]) => ({ languageCode: this.code(), namespace: 'ui', entityKey, field: 'value', value: value ?? '' }));
      if (!translations.length) {
        this.notice.set(this.t('strings.nothing', 'There is nothing to save for this language yet.'));
        this.saving.set(false);
        return;
      }
      await this.api.post('/api/admin/content/translations', { translations }).toPromise();
      this.saved.set({ ...drafts });
      await this.language.use(this.language.current());
      this.notice.set(this.t('strings.saved', 'Saved. The site reads this wording on the next page load.'));
    } catch {
      this.notice.set(this.t('strings.saveFailed', 'That was not saved. Try again.'));
    } finally {
      this.saving.set(false);
    }
  }
}
