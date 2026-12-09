import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NavAdmin } from '../../core/models';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';

interface Row { id: string | null; label: string; url: string; isPublished: boolean; removed: boolean }

/**
 * The menu at the top of every page. It was a table in the database with no screen, so renaming a link or
 * taking one down meant asking a developer.
 */
@Component({
  selector: 'app-admin-navigation',
  imports: [NxField, NxButton],
  template: `
    <div class="page">
      <header class="head">
        <p class="eyebrow">{{ t('menuAdmin.eyebrow', 'SITE') }}</p>
        <h1 class="type-h1">{{ t('menuAdmin.title', 'Menu') }}</h1>
        <p class="head__sub">{{ t('menuAdmin.sub', 'The links in the header of every page, in the order they appear. A link that is switched off is hidden from visitors but kept here.') }}</p>
      </header>

      <section class="panel">
        @if (!rows().length) {
          <p class="empty">{{ t('menuAdmin.empty', 'There are no menu links yet. Add the first one below.') }}</p>
        }
        <ul class="rows">
          @for (row of rows(); track $index; let i = $index) {
            @if (!row.removed) {
              <li class="row">
                <div class="row__fields">
                  <nx-field [id]="'nav-label-' + i" [label]="t('menuAdmin.label', 'Label')"
                    [value]="row.label" (valueChange)="update(i, { label: $event })" />
                  <nx-field [id]="'nav-url-' + i" [label]="t('menuAdmin.url', 'Address')"
                    [hint]="t('menuAdmin.urlHint', 'A path like /properties, or a full https link.')"
                    [value]="row.url" (valueChange)="update(i, { url: $event })" />
                </div>
                <div class="row__side">
                  <label class="toggle">
                    <input type="checkbox" [checked]="row.isPublished" (change)="update(i, { isPublished: checked($event) })" />
                    <span>{{ t('menuAdmin.visible', 'Shown') }}</span>
                  </label>
                  <div class="row__moves">
                    <button class="icon" type="button" [disabled]="i === 0" (click)="move(i, -1)"
                      [attr.aria-label]="t('menuAdmin.up', 'Move up')">↑</button>
                    <button class="icon" type="button" [disabled]="i === lastIndex()" (click)="move(i, 1)"
                      [attr.aria-label]="t('menuAdmin.down', 'Move down')">↓</button>
                    <button class="icon" type="button" (click)="remove(i)"
                      [attr.aria-label]="t('menuAdmin.remove', 'Remove this link')">×</button>
                  </div>
                </div>
              </li>
            }
          }
        </ul>

        <div class="add">
          <nx-field id="nav-new-label" [label]="t('menuAdmin.newLabel', 'New link label')" [value]="draftLabel()" (valueChange)="draftLabel.set($event)" />
          <nx-field id="nav-new-url" [label]="t('menuAdmin.newUrl', 'New link address')" [hint]="t('menuAdmin.urlHint', 'A path like /properties, or a full https link.')" [value]="draftUrl()" (valueChange)="draftUrl.set($event)" />
          <nx-button variant="outline" (pressed)="add()">{{ t('menuAdmin.add', 'Add a link') }}</nx-button>
        </div>
      </section>

      <div class="actions">
        <nx-button [busy]="saving()" (pressed)="save()">{{ t('menuAdmin.save', 'Save menu') }}</nx-button>
        @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
      </div>
    </div>
  `,
  styleUrl: './admin-navigation.page.scss'
})
export class AdminNavigationPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly rows = signal<Row[]>([]);
  readonly draftLabel = signal('');
  readonly draftUrl = signal('');
  readonly saving = signal(false);
  readonly notice = signal<string | null>(null);
  private original: NavAdmin[] = [];

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
  lastIndex(): number { return this.rows().filter(row => !row.removed).length - 1; }
  checked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }

  async ngOnInit(): Promise<void> { await this.load(); }

  async load(): Promise<void> {
    try {
      this.original = await this.api.get<NavAdmin[]>('/api/admin/content/nav').toPromise() ?? [];
      this.rows.set(this.original.map(item => ({ id: item.id, label: item.label, url: item.url, isPublished: item.isPublished, removed: false })));
    } catch {
      this.notice.set(this.t('menuAdmin.loadFailed', 'The menu could not be read just now.'));
    }
  }

  update(index: number, patch: Partial<Row>): void {
    this.rows.update(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
    this.notice.set(null);
  }

  move(index: number, delta: number): void {
    const rows = [...this.rows()];
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    this.rows.set(rows);
    this.notice.set(null);
  }

  remove(index: number): void {
    this.rows.update(rows => rows.map((row, i) => i === index ? { ...row, removed: true } : row));
    this.notice.set(null);
  }

  add(): void {
    const label = this.draftLabel().trim();
    const url = this.draftUrl().trim();
    if (!label || !url) {
      this.notice.set(this.t('menuAdmin.needBoth', 'A new link needs both a label and an address.'));
      return;
    }
    this.rows.update(rows => [...rows, { id: null, label, url, isPublished: true, removed: false }]);
    this.draftLabel.set('');
    this.draftUrl.set('');
    this.notice.set(null);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.notice.set(null);
    try {
      const rows = this.rows();
      let order = 0;
      for (const row of rows) {
        if (row.removed) {
          if (row.id) await this.api.delete(`/api/admin/content/nav/${row.id}`).toPromise();
          continue;
        }
        order += 1;
        const body = { label: row.label.trim(), url: row.url.trim(), sortOrder: order, isPublished: row.isPublished };
        if (!row.label.trim() || !row.url.trim()) {
          this.notice.set(this.t('menuAdmin.needBoth', 'Every link needs both a label and an address.'));
          this.saving.set(false);
          return;
        }
        if (row.id) await this.api.put(`/api/admin/content/nav/${row.id}`, body).toPromise();
        else await this.api.post('/api/admin/content/nav', body).toPromise();
      }
      await this.load();
      this.notice.set(this.t('menuAdmin.saved', 'Saved. The menu shows it on the next page load.'));
    } catch {
      this.notice.set(this.t('menuAdmin.saveFailed', 'That was not saved. Check the addresses and try again.'));
    } finally {
      this.saving.set(false);
    }
  }
}
