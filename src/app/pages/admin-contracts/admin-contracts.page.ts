import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { describeApiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { ContractStatus, ContractSummary } from '../../core/models';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxSection } from '../../shared/nx-section/nx-section';

/**
 * The contracts desk. What a person sees here is already narrowed by the server: a salesperson sees their own, a
 * manager the team's, an admin everything in the workspace. The filters narrow it further, they never widen it.
 */
@Component({
  selector: 'app-admin-contracts',
  imports: [RouterLink, NxSection, NxButton, NxBadge, NxField],
  template: `
    <nx-section surface="dark" [tight]="true">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('contracts.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-display">{{ t('contracts.title', 'Contracts') }}</h1>
          <p class="hint">{{ t('contracts.lead', 'Sale, rent and commercial contracts, written on your own wording and printed from a stored copy.') }}</p>
        </div>
        <div class="head__actions">
          <a class="link" routerLink="/admin/contract-template">{{ t('contracts.template', 'Contract wording') }}</a>
          @if (mayWrite()) {
            <a class="link link--primary" routerLink="/admin/contracts/new">{{ t('contracts.new', 'New contract') }}</a>
          }
        </div>
      </header>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      <div class="filters">
        <nx-field [label]="t('contracts.search', 'Search')" type="search" [placeholder]="t('contracts.searchHint', 'Reference, buyer or unit')"
                  [value]="query()" (valueChange)="query.set($event)" />
        <div class="filters__status" role="group" [attr.aria-label]="t('contracts.filterStatus', 'Filter by status')">
          @for (option of statuses(); track option.value) {
            <nx-button size="md" [variant]="status() === option.value ? 'primary' : 'outline'"
                       [attr.aria-pressed]="status() === option.value" (pressed)="status.set(option.value)">
              {{ option.label }}
            </nx-button>
          }
        </div>
      </div>

      @if (!ready()) {
        <p class="hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (!visible().length) {
        <p class="hint">{{ t('contracts.empty', 'No contract matches this yet. A new one starts with the button above.') }}</p>
      } @else {
        <ul class="rows">
          @for (row of visible(); track row.id) {
            <li class="row">
              <span class="row__main">
                <strong>{{ row.referenceNumber }}</strong>
                <span class="row__sub">{{ row.unitTitle }} · {{ row.buyerName }}</span>
              </span>
              <span class="row__amount">{{ money(row.totalAmount, row.currency) }}</span>
              <span class="row__type">{{ typeLabel(row.type) }}</span>
              <nx-badge [tone]="tone(row.status)">{{ statusLabel(row.status) }}</nx-badge>
              <span class="row__sub row__owner">{{ row.ownerName ?? t('contracts.unassigned', 'Unassigned') }}</span>
              <span class="row__actions">
                <a class="link" [routerLink]="['/admin/contracts', row.id]">{{ t('contracts.open', 'Open') }}</a>
                <a class="link" [routerLink]="['/admin/contracts', row.id, 'print']">{{ t('contracts.print', 'Print') }}</a>
              </span>
            </li>
          }
        </ul>
      }
    </nx-section>
  `,
  styleUrl: './admin-contracts.page.scss'
})
export class AdminContractsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);

  readonly rows = signal<ContractSummary[]>([]);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly status = signal<ContractStatus | 'all'>('all');

  readonly mayWrite = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    return roles.some(role => ['Admin', 'Manager', 'Sales'].includes(role));
  });

  readonly statuses = computed(() => [
    { value: 'all' as const, label: this.t('contracts.all', 'All') },
    { value: 'draft' as const, label: this.t('contracts.draft', 'Draft') },
    { value: 'issued' as const, label: this.t('contracts.issued', 'Issued') },
    { value: 'signed' as const, label: this.t('contracts.signed', 'Signed') },
    { value: 'cancelled' as const, label: this.t('contracts.cancelled', 'Cancelled') }
  ]);

  /** The kind of paper, in the reader's language: a commercial lease is not shown as a rent. */
  typeLabel(type: ContractSummary['type']): string {
    if (type === 'rent') return this.t('contracts.rent', 'Rent');
    if (type === 'commercial') return this.t('contracts.commercial', 'Commercial lease');
    return this.t('contracts.sale', 'Sale');
  }

  readonly visible = computed(() => {
    const term = this.query().trim().toLowerCase();
    const status = this.status();
    return this.rows().filter(row =>
      (status === 'all' || row.status === status) &&
      (!term || `${row.referenceNumber} ${row.buyerName} ${row.unitTitle}`.toLowerCase().includes(term)));
  });

  async ngOnInit(): Promise<void> {
    try {
      if (!this.auth.user()) await this.auth.restore();
      this.rows.set(await firstValueFrom(this.api.get<ContractSummary[]>('/api/admin/contracts')));
    } catch (failure) {
      // A refusal is not a failure: telling somebody the screen did not load sends them to refresh a page that will
      // never load for them. describeApiError answers a 403 with what it actually is.
      this.error.set(describeApiError(failure, this.t.bind(this)));
    } finally {
      this.ready.set(true);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  money(amount: number, currency: string): string {
    return `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(amount)} ${currency}`;
  }

  statusLabel(status: ContractStatus): string {
    return this.statuses().find(option => option.value === status)?.label ?? status;
  }

  tone(status: ContractStatus): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent' {
    switch (status) {
      case 'signed': return 'available';
      case 'issued': return 'reserved';
      case 'cancelled': return 'neutral';
      default: return 'offplan';
    }
  }
}
