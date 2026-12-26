import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

interface WorkspaceRow { companyName: string; fullName: string; email: string; password: string; planCode: string }
interface WorkspaceOutcome { companyName: string; email: string; status: string; slug: string | null; reason: string | null }
interface BulkResult { created: number; skipped: number; failed: number; dryRun: boolean; results: WorkspaceOutcome[] }
interface TenantRow { id: string; slug: string; name: string; plan: string; isActive: boolean }

/**
 * Workspaces, many at a time. A company per line - company, owner name, email, password, plan - pasted in or
 * loaded from the CSV a spreadsheet exports. Check first reports what would happen without writing anything;
 * create writes the workspaces and reports each row, so a bad line is visible instead of silent.
 */
@Component({
  selector: 'app-admin-companies',
  imports: [FormsModule, RouterLink, NxField, NxButton, NxBrand],
  template: `
    <div class="op-page">
      <header class="top">
        <div>
          <div class="top__brand">
            <nx-brand [size]="26" />
            <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          </div>
          <h1 class="type-h1">{{ t('companies.title', 'Workspaces') }}</h1>
          <p class="muted-on-dark">{{ t('companies.subtitle', 'Add many companies at once. Each one gets its own address, its own owner sign-in and the trial plan.') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin">{{ t('companies.back', 'Back to admin') }}</a>
        </div>
      </header>

      <section class="op-panel">
        <h2 class="op-panel__title">{{ t('companies.create', 'Create many at once') }}</h2>
        <p class="muted-on-dark">{{ t('companies.format', 'One company per line: company, owner name, email, password, plan. A header line is fine. Commas inside a name need quotes.') }}</p>

        <div class="input-row">
          <label class="file">
            <input type="file" accept=".csv,text/csv,text/plain" (change)="loadFile($event)" />
            <span>{{ t('companies.loadFile', 'Load a CSV file') }}</span>
          </label>
          <button class="op-btn" type="button" (click)="useExample()">{{ t('companies.example', 'Use the example') }}</button>
        </div>

        <textarea class="sheet" rows="10" [placeholder]="example" [(ngModel)]="sheet" name="sheet"
          [attr.aria-label]="t('companies.create', 'Create many at once')"></textarea>

        <div class="input-row">
          <nx-field id="companies-password" [label]="t('companies.defaultPassword', 'Password for every owner')"
            [hint]="t('companies.defaultPasswordHint', 'Used for the rows that leave the password empty. At least eight characters.')"
            [(value)]="defaultPassword" />
        </div>

        <div class="input-row">
          <button class="op-btn" type="button" [disabled]="checking()" (click)="send(true)">{{ t('companies.check', 'Check first') }}</button>
          <button class="op-btn op-btn--primary" type="button" [disabled]="saving()" (click)="send(false)">{{ t('companies.createAction', 'Create the workspaces') }}</button>
        </div>

        @if (message()) { <p class="op-hint" [class.op-error]="bad()" role="status">{{ message() }}</p> }

        @if (result(); as r) {
          <p class="muted-on-dark">
            {{ t('companies.summary', 'Created') }} {{ r.created }} ·
            {{ t('companies.skippedLabel', 'Skipped') }} {{ r.skipped }} ·
            {{ t('companies.failedLabel', 'Failed') }} {{ r.failed }}
            @if (r.dryRun) { · {{ t('companies.dryRun', 'Nothing was written: this was a check.') }} }
          </p>
          <div class="op-table__wrap">
          <table class="op-table">
            <thead>
              <tr>
                <th>{{ t('companies.company', 'Company') }}</th>
                <th>{{ t('form.email', 'Email') }}</th>
                <th>{{ t('admin.status', 'Status') }}</th>
                <th>{{ t('companies.address', 'Address or reason') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of r.results; track $index) {
                <tr>
                  <td>{{ row.companyName || '—' }}</td>
                  <td>{{ row.email || '—' }}</td>
                  <td [class]="'state state--' + row.status">{{ label(row.status) }}</td>
                  <td>{{ row.slug || row.reason || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        }
      </section>

      <section class="op-panel">
        <h2 class="op-panel__title">{{ t('companies.existing', 'Workspaces on this site') }}</h2>
        @if (tenants().length) {
          <div class="op-table__wrap">
          <table class="op-table">
            <thead>
              <tr>
                <th>{{ t('companies.addressOnly', 'Address') }}</th>
                <th>{{ t('companies.company', 'Company') }}</th>
                <th>{{ t('companies.plan', 'Plan') }}</th>
                <th>{{ t('admin.status', 'Status') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (tenant of tenants(); track tenant.id) {
                <tr>
                  <td>{{ tenant.slug }}</td>
                  <td>{{ tenant.name }}</td>
                  <td>{{ tenant.plan }}</td>
                  <td>{{ tenant.isActive ? t('companies.active', 'active') : t('companies.inactive', 'inactive') }}</td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        } @else {
          <p class="muted-on-dark">{{ loading() ? t('common.loading', 'Loading') + '…' : t('companies.none', 'No workspaces yet.') }}</p>
        }
      </section>
    </div>
  `,
  styleUrl: './admin-companies.page.scss'
})
export class AdminCompaniesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly example = 'companyName,fullName,email,password,planCode\nPalm Realty,Mona Adel,mona@palm.example,,growth\nNile Homes,Tarek Sami,tarek@nile.example,,growth';

  sheet = '';
  defaultPassword = '';
  readonly result = signal<BulkResult | null>(null);
  readonly message = signal('');
  readonly bad = signal(false);
  readonly tenants = signal<TenantRow[]>([]);
  /** The list is empty only once an answer said so: before that the screen says it is reading. */
  readonly loading = signal(true);
  readonly checking = signal(false);
  readonly saving = signal(false);

  async ngOnInit(): Promise<void> {
    await this.loadTenants();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  label(status: string): string {
    switch (status) {
      case 'created': return this.t('companies.created', 'created');
      case 'would-create': return this.t('companies.wouldCreate', 'would be created');
      case 'skipped': return this.t('companies.skippedLabel', 'Skipped');
      default: return this.t('companies.failedLabel', 'Failed');
    }
  }

  useExample(): void {
    this.sheet = this.example;
  }

  async loadFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.sheet = await file.text();
    input.value = '';
  }

  async send(dryRun: boolean): Promise<void> {
    this.message.set('');
    this.bad.set(false);
    const rows = this.parse(this.sheet);
    if (!rows.length) {
      this.bad.set(true);
      this.message.set(this.t('companies.empty', 'Paste the companies first, one per line.'));
      return;
    }

    const busy = dryRun ? this.checking : this.saving;
    busy.set(true);
    try {
      const result = await this.api.post<BulkResult>('/api/admin/tenants/bulk', {
        companies: rows.map(row => ({
          companyName: row.companyName || null,
          fullName: row.fullName || null,
          email: row.email || null,
          password: row.password || null,
          planCode: row.planCode || null
        })),
        defaultPassword: this.defaultPassword.trim() || null,
        dryRun
      }).toPromise();
      if (!result) throw new Error('no result');
      this.result.set(result);
      this.message.set(dryRun
        ? this.t('companies.checked', 'Checked. Nothing has been created yet.')
        : this.t('companies.done', 'Done. Each workspace below is ready for its owner to sign in.'));
      if (!dryRun) await this.loadTenants();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      this.bad.set(true);
      this.message.set(status === 403 || status === 401
        ? this.t('companies.notAllowed', 'This account is not allowed to create workspaces.')
        : this.t('companies.failed', 'That did not go through. Check the lines and try again.'));
    } finally {
      busy.set(false);
    }
  }

  /** The same shape the API reads from a CSV: header optional, quotes honoured, comma or semicolon or tab. */
  private parse(text: string): WorkspaceRow[] {
    const rows: WorkspaceRow[] = [];
    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
      if (!line.trim()) continue;
      const cells = this.cells(line);
      if (!rows.length && ['company', 'companyname', 'company name', 'name'].includes((cells[0] ?? '').trim().toLowerCase())) continue;
      const at = (index: number) => (cells[index] ?? '').trim();
      rows.push({ companyName: at(0), fullName: at(1), email: at(2), password: at(3), planCode: at(4) });
    }
    return rows;
  }

  private cells(line: string): string[] {
    const out: string[] = [];
    let current = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
        else if (ch === '"') quoted = false;
        else current += ch;
        continue;
      }
      if (ch === '"') quoted = true;
      else if (ch === ',' || ch === ';' || ch === '\t') { out.push(current); current = ''; }
      else current += ch;
    }
    out.push(current);
    return out;
  }

  private async loadTenants(): Promise<void> {
    try {
      this.tenants.set(await this.api.get<TenantRow[]>('/api/admin/tenants').toPromise() ?? []);
    } catch {
      this.tenants.set([]);
    } finally {
      this.loading.set(false);
    }
  }
}
