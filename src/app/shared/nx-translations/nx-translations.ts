import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../nx-field/nx-field';
import { NxButton } from '../nx-button/nx-button';

interface TranslationRow {
  id: string;
  languageCode: string;
  namespace: string;
  entityKey: string;
  field: string;
  value: string;
}

/** One field a record can be translated in, with the record's own text beside it. */
export interface TranslationField {
  name: string;
  label: string;
  stored: string;
}

/**
 * The other languages a record can be read in.
 *
 * It sits in the editor of the record itself, next to the field it translates, because that is the only place the
 * two texts can be seen together. The record's own text is shown, never replaced: an admin editing a unit sees the
 * title they typed, and the Arabic as a second column. Reading the translated value back into the field would let a
 * translation quietly overwrite the record, which is the failure this layout exists to prevent.
 *
 * A translation is a Translation row (language, namespace, entity key, field, value), so this talks to the same
 * content routes the interface-text screen uses: GET to list, POST to write, DELETE to take one away. Removing
 * matters as much as writing - a wrong Arabic title would otherwise be permanent.
 */
@Component({
  selector: 'nx-translations',
  imports: [NxField, NxButton],
  template: `
    @if (entityKey()) {
      <section class="panel">
        <h2 class="type-h3">{{ t('translations.title', 'Other languages') }}</h2>
        <p class="hint">{{ t('translations.hint', 'What this record is called in each language. The record keeps its own text: what you type here is a second reading, and clearing a box removes it.') }}</p>

        <div class="langs" role="group" [attr.aria-label]="t('translations.language', 'Language')">
          @for (option of choices(); track option.code) {
            <button class="lang" type="button" [class.is-on]="code() === option.code" (click)="pick(option.code)">
              {{ option.nativeName || option.name }}
            </button>
          }
        </div>

        @if (loading()) {
          <p class="hint">{{ t('translations.loading', 'Reading what is saved…') }}</p>
        } @else {
          <ul class="rows">
            @for (field of fields(); track field.name) {
              <li class="row">
                <div class="row__stored">
                  <span class="row__label">{{ field.label }}</span>
                  <p class="row__own">{{ field.stored || '—' }}</p>
                </div>
                <nx-field [id]="'translation-' + field.name" [label]="field.label"
                  [hint]="t('translations.inLanguage', 'Shown in this language')"
                  [value]="drafts()[field.name] ?? ''" (valueChange)="setDraft(field.name, $event)" />
                @if (rowFor(field.name)) {
                  <button class="remove" type="button" [disabled]="busy()" (click)="remove(field.name)">
                    {{ t('translations.remove', 'Remove') }}
                  </button>
                }
              </li>
            }
          </ul>

          <div class="actions">
            <nx-button [busy]="busy()" (pressed)="save()">{{ t('translations.save', 'Save this language') }}</nx-button>
            @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .panel { display: grid; gap: 12px; }
    .hint { margin: 0; color: var(--nx-muted, #667); font-size: 0.9rem; }
    .langs { display: flex; flex-wrap: wrap; gap: 8px; }
    .lang { border: 1px solid var(--nx-line, #d8d8de); background: transparent; border-radius: 999px; padding: 6px 14px; cursor: pointer; }
    .lang.is-on { border-color: var(--nx-accent, #1f6feb); color: var(--nx-accent, #1f6feb); }
    .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .row { display: grid; gap: 6px; }
    .row__stored { display: grid; gap: 2px; }
    .row__label { font-size: 0.78rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--nx-muted, #667); }
    .row__own { margin: 0; }
    .remove { justify-self: start; border: 0; background: none; color: #b42318; cursor: pointer; padding: 0; font-size: 0.85rem; }
    .remove:disabled { opacity: 0.5; cursor: default; }
    .actions { display: flex; align-items: center; gap: 12px; }
    .notice { margin: 0; font-size: 0.9rem; }
  `]
})
export class NxTranslations {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  readonly t = (key: string, fallback: string) => this.language.t(key, fallback);

  /** The Translation namespace: "property", "project" or "developer". */
  readonly namespace = input.required<string>();
  /** The record's id. Nothing is shown until a record exists, because a translation is keyed by it. */
  readonly entityKey = input<string | null>(null);
  /** The fields this record can be translated in, each with the record's own text. */
  readonly fields = input<TranslationField[]>([]);

  readonly code = signal('');
  readonly rows = signal<TranslationRow[]>([]);
  readonly drafts = signal<Record<string, string>>({});
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly notice = signal<string | null>(null);

  /** Every language the workspace has switched on, except the one the record is written in. */
  readonly choices = computed(() => this.language.languages().filter(l => !l.isDefault));

  constructor() {
    effect(() => {
      const first = this.choices()[0];
      if (!this.code() && first) this.code.set(first.code);
    });

    effect(() => {
      const key = this.entityKey();
      const ns = this.namespace();
      if (!key || !ns) { this.rows.set([]); return; }
      void this.load(ns, key);
    });

    // Switching language shows what is saved in that one, not what was typed in another and left unsaved.
    effect(() => {
      this.code();
      this.rows();
      const next: Record<string, string> = {};
      for (const field of this.fields()) next[field.name] = this.rowFor(field.name)?.value ?? '';
      this.drafts.set(next);
      this.notice.set(null);
    });
  }

  private async load(ns: string, key: string): Promise<void> {
    this.loading.set(true);
    try {
      const rows = await firstValueFrom(
        this.api.get<TranslationRow[]>('/api/admin/content/translations', { ns, key, take: 200 })) ?? [];
      this.rows.set(rows);
    } catch {
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  pick(code: string): void {
    this.code.set(code);
  }

  setDraft(field: string, value: string): void {
    this.drafts.set({ ...this.drafts(), [field]: value });
  }

  rowFor(field: string): TranslationRow | undefined {
    return this.rows().find(r => r.languageCode === this.code() && r.field === field);
  }

  async save(): Promise<void> {
    const key = this.entityKey();
    if (!key || this.busy()) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      const languageCode = this.code();
      const written = this.fields().filter(f => (this.drafts()[f.name] ?? '').trim().length > 0);
      if (written.length > 0) {
        await firstValueFrom(this.api.post('/api/admin/content/translations', {
          translations: written.map(f => ({
            languageCode,
            namespace: this.namespace(),
            entityKey: key,
            field: f.name,
            value: (this.drafts()[f.name] ?? '').trim()
          }))
        }));
      }

      // An emptied box removes the row rather than saving an empty one: an empty translation and no translation are
      // the same thing to the reader, and a row nobody can see is a row nobody can find to remove later.
      for (const field of this.fields()) {
        const row = this.rowFor(field.name);
        if (row && (this.drafts()[field.name] ?? '').trim().length === 0) {
          await firstValueFrom(this.api.delete(`/api/admin/content/translations/${row.id}`));
        }
      }

      await this.load(this.namespace(), key);
      this.notice.set(this.t('translations.saved', 'Saved.'));
    } catch {
      this.notice.set(this.t('translations.failed', 'That did not save. Try again, and tell your manager if it keeps failing.'));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(field: string): Promise<void> {
    const row = this.rowFor(field);
    if (!row || this.busy()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.delete(`/api/admin/content/translations/${row.id}`));
      await this.load(this.namespace(), row.entityKey);
      this.drafts.set({ ...this.drafts(), [field]: '' });
      this.notice.set(this.t('translations.removed', 'Removed. The record reads as its own text again.'));
    } catch {
      this.notice.set(this.t('translations.failed', 'That did not save. Try again, and tell your manager if it keeps failing.'));
    } finally {
      this.busy.set(false);
    }
  }
}
