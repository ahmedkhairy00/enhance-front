import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { DeletedRecord } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';

type Kind = DeletedRecord['kind'];

/**
 * The way back. Everything deleted with commercial meaning is listed here with who deleted it, when and why,
 * and one button puts it back. This screen never destroys anything: a delete hides a record, this restores it.
 */
@Component({
  selector: 'app-admin-deleted',
  imports: [RouterLink, NxSection, NxBadge, NxButton],
  template: `
    <nx-section surface="dark" [tight]="true">
      @if (!ready()) {
        <p class="trash__hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (!signedIn()) {
        <h1 class="type-display">{{ t('trash.title', 'Deleted records') }}</h1>
        <p class="trash__hint">{{ t('trash.signIn', 'Sign in with your work account to open this screen.') }}</p>
        <a class="trash__link" routerLink="/admin/login">{{ t('trash.signInLink', 'Sign in') }}</a>
      } @else if (!isAdmin()) {
        <h1 class="type-display">{{ t('trash.title', 'Deleted records') }}</h1>
        <p class="trash__hint">{{ t('trash.notAdmin', 'Restoring a deleted record is an admin task. Ask an admin for access.') }}</p>
        <a class="trash__link" routerLink="/admin">{{ t('trash.back', 'Back to the dashboard') }}</a>
      } @else {
        <header class="trash__head">
          <div>
            <p class="eyebrow">{{ t('trash.eyebrow', 'BACK OFFICE') }}</p>
            <h1 class="type-display">{{ t('trash.title', 'Deleted records') }}</h1>
            <p class="trash__hint">{{ t('trash.lead', 'Nothing on this list has been destroyed. Restoring a record puts it back where it came from.') }}</p>
          </div>
          <a class="trash__link" routerLink="/admin">{{ t('trash.back', 'Back to the dashboard') }}</a>
        </header>

        @if (restored()) {
          <p class="trash__done" role="status">{{ restored() }}</p>
        }
        @if (actionError()) {
          <p class="trash__error" role="alert">{{ actionError() }}</p>
        }

        <nav class="trash__filters" [attr.aria-label]="t('trash.filters', 'Filter by what was deleted')">
          @for (filter of filters(); track filter.kind) {
            <nx-button
              size="md"
              [variant]="active() === filter.kind ? 'primary' : 'outline'"
              [attr.aria-pressed]="active() === filter.kind"
              (pressed)="show(filter.kind)">
              {{ filter.label }} ({{ filter.count }})
            </nx-button>
          }
        </nav>

        @if (!visible().length) {
          <p class="trash__hint">
            {{ active() === 'all' ? t('trash.empty', 'Nothing is deleted right now.') : t('trash.emptyKind', 'Nothing of this kind is deleted right now.') }}
          </p>
        } @else {
          <ul class="rows">
            @for (record of visible(); track record.kind + record.id) {
              <li class="row">
                <nx-badge [tone]="tone(record.kind)">{{ kindLabel(record.kind) }}</nx-badge>
                <span class="row__main">
                  <strong>{{ record.label }}</strong>
                  <span class="row__sub">
                    {{ record.reference }}
                    @if (record.deletedAt) { · {{ when(record.deletedAt) }} }
                    @if (record.deletedBy) { · {{ t('trash.by', 'by') }} {{ record.deletedBy }} }
                  </span>
                  @if (record.deletedReason) {
                    <span class="row__note">{{ record.deletedReason }}</span>
                  }
                </span>
                <span class="row__actions">
                  <nx-button
                    size="md"
                    variant="outline"
                    [busy]="busy() === record.id"
                    [ariaLabel]="t('trash.restoreOne', 'Restore') + ' ' + record.label"
                    (pressed)="restore(record)">
                    {{ t('trash.restore', 'Restore') }}
                  </nx-button>
                </span>
              </li>
            }
          </ul>
        }
      }
    </nx-section>
  `,
  styleUrl: './admin-deleted.page.scss'
})
export class AdminDeletedPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);

  readonly records = signal<DeletedRecord[]>([]);
  readonly ready = signal(false);
  readonly active = signal<'all' | Kind>('all');
  readonly busy = signal<string | null>(null);
  readonly restored = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly signedIn = computed(() => this.auth.isAuthenticated());
  readonly isAdmin = computed(() => (this.auth.user()?.roles ?? []).includes('Admin'));

  readonly filters = computed(() => {
    const all = this.records();
    const count = (kind: Kind) => all.filter(r => r.kind === kind).length;
    return [
      { kind: 'all' as const, label: this.t('trash.all', 'Everything'), count: all.length },
      { kind: 'project' as const, label: this.t('trash.projects', 'Projects'), count: count('project') },
      { kind: 'property' as const, label: this.t('trash.units', 'Units'), count: count('property') },
      { kind: 'lead' as const, label: this.t('trash.leads', 'Leads'), count: count('lead') },
      { kind: 'contract' as const, label: this.t('trash.contracts', 'Contracts'), count: count('contract') },
      { kind: 'user' as const, label: this.t('trash.people', 'People'), count: count('user') }
    ];
  });

  readonly visible = computed(() => {
    const kind = this.active();
    const all = this.records();
    return kind === 'all' ? all : all.filter(r => r.kind === kind);
  });

  async ngOnInit(): Promise<void> {
    try {
      if (!this.auth.user()) await this.auth.restore();
      if (!this.signedIn() || !this.isAdmin()) return;
      await this.load();
    } finally {
      this.ready.set(true);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  show(kind: 'all' | Kind): void {
    this.active.set(kind);
    this.restored.set(null);
    this.actionError.set(null);
  }

  kindLabel(kind: Kind): string {
    switch (kind) {
      case 'project': return this.t('trash.project', 'Project');
      case 'property': return this.t('trash.unit', 'Unit');
      case 'lead': return this.t('trash.leadOne', 'Lead');
      case 'contract': return this.t('trash.contract', 'Contract');
      default: return this.t('trash.person', 'Person');
    }
  }

  tone(kind: Kind): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent' {
    switch (kind) {
      case 'project': return 'offplan';
      case 'property': return 'accent';
      case 'lead': return 'reserved';
      default: return 'neutral';
    }
  }

  when(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  }

  async restore(record: DeletedRecord): Promise<void> {
    this.busy.set(record.id);
    this.restored.set(null);
    this.actionError.set(null);
    try {
      await this.api.post<{ restored: boolean; slug?: string }>(`/api/admin/deleted/${record.kind}/${record.id}/restore`, {}).toPromise();
      this.restored.set(this.t('trash.restoredOne', 'Restored:') + ' ' + record.label);
      await this.load();
    } catch (error) {
      this.actionError.set((error as { error?: { detail?: string } })?.error?.detail ?? this.t('trash.failed', 'That restore did not go through.'));
    } finally {
      this.busy.set(null);
    }
  }

  private async load(): Promise<void> {
    const records = await this.api.get<DeletedRecord[]>('/api/admin/deleted').toPromise();
    this.records.set(records ?? []);
  }
}
