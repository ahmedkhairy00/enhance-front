import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { describeApiError } from '../../core/api-error';
import { LanguageService } from '../../core/language.service';
import { DataColumn, NxDataTable } from '../../shared/nx-data-table/nx-data-table';
import { ConsoleFigure, NxFigureStrip } from '../../shared/nx-figure-strip/nx-figure-strip';
import { NxStatusDot } from '../../shared/nx-status-dot/nx-status-dot';
import { PermissionsService } from '../../core/permissions.service';
import { PLATFORM_CREATE, PLATFORM_DEACTIVATE, allows } from '../../core/platform-access';

interface WorkspaceTotals { total: number; active: number; inactive: number; createdLast30Days: number }
interface PlatformSummary {
  workspaces: WorkspaceTotals; users: number; properties: number; projects: number;
  leads: number; campaigns: number; storageBytes: number;
}
interface PlatformWorkspace {
  id: string; name: string; slug: string; isActive: boolean; createdAt: string; plan: string;
  planCode: string | null; isTrial: boolean; trialEndsAt: string | null;
  users: number; properties: number; projects: number; leads: number; campaigns: number;
}
interface PlatformPage { items: PlatformWorkspace[]; page: number; pageSize: number; total: number; totalPages: number }

interface CreateDraft { companyName: string; fullName: string; email: string; password: string }

/**
 * The operator's console: every workspace, what is inside it, and the two actions that belong to the platform
 * rather than to a workspace. It reads the five endpoints under /api/platform and nothing else, so no screen here
 * ever touches another workspace's data.
 */
@Component({
  selector: 'app-admin-platform',
  imports: [DatePipe, DecimalPipe, NxDataTable, NxFigureStrip, NxStatusDot],
  templateUrl: './admin-platform.page.html',
  styleUrl: './admin-platform.page.scss'
})
export class AdminPlatformPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);

  /** The API refuses per route, so the screen only offers what this person can actually do. */
  readonly canCreate = computed(() => allows(this.permissions.states(), PLATFORM_CREATE));
  readonly canDeactivate = computed(() => allows(this.permissions.states(), PLATFORM_DEACTIVATE));

  /**
   * How long the trial runs, in days, read from the same public answer the register page promises it from, so the
   * console cannot promise a length the workspace does not get. Null until the answer arrives, and the dialog says
   * "a free trial" without a number rather than inventing one.
   */
  readonly trialDays = signal<number | null>(null);
  readonly trialPlanName = signal<string | null>(null);

  /** A trial this close to its end is the one thing in the table that should catch the eye. */
  readonly trialSoonDays = 7;

  readonly summary = signal<PlatformSummary | null>(null);
  readonly rows = signal<PlatformWorkspace[]>([]);
  readonly page = signal(1);
  readonly pageSize = signal(25);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly search = signal('');
  readonly status = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly creating = signal(false);
  readonly draft = signal<CreateDraft>({ companyName: '', fullName: '', email: '', password: '' });
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly saving = signal(false);

  readonly pendingToggle = signal<PlatformWorkspace | null>(null);
  readonly toggleError = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);

  readonly hasRows = computed(() => this.rows().length > 0);
  readonly rangeStart = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  readonly rangeEnd = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  /**
   * The platform at a glance, as one strip of figures rather than a wall of cards. Each number is the platform's, not
   * a workspace's, and the strip is the first thing the operator reads.
   */
  readonly figures = computed<ConsoleFigure[]>(() => {
    const s = this.summary();
    if (!s) return [];
    return [
      { label: this.t('platform.workspacesTotal', 'Workspaces'), value: s.workspaces.total, hint: `${s.workspaces.active} ${this.t('platform.active', 'active')}` },
      { label: this.t('platform.workspacesInactive', 'Switched off'), value: s.workspaces.inactive },
      { label: this.t('platform.workspacesNew', 'New in 30 days'), value: s.workspaces.createdLast30Days },
      { label: this.t('platform.users', 'People'), value: s.users },
      { label: this.t('platform.leads', 'Enquiries'), value: s.leads },
      { label: this.t('platform.storage', 'Stored media'), value: this.storage(s.storageBytes) }
    ];
  });

  /** The table's columns, in the order an operator scans them: the workspace, its state, then its contents. */
  readonly columns = computed<DataColumn[]>(() => [
    { label: this.t('platform.colWorkspace', 'Workspace') },
    { label: this.t('platform.colStatus', 'Status') },
    { label: this.t('platform.colPlanTrial', 'Plan and trial') },
    { label: this.t('platform.colCreated', 'Created') },
    { label: this.t('platform.users', 'People'), numeric: true },
    { label: this.t('platform.properties', 'Units'), numeric: true },
    { label: this.t('platform.colProjects', 'Projects'), numeric: true },
    { label: this.t('platform.leads', 'Enquiries'), numeric: true },
    { label: this.t('platform.colActions', 'Actions'), numeric: true }
  ]);

  ngOnInit(): void { void this.permissions.load(); void this.load(); void this.loadTrialTerms(); }

  /** The trial terms are public and anonymous; the console reads them rather than holding a copy of the number. */
  private async loadTrialTerms(): Promise<void> {
    try {
      const offer = await firstValueFrom(this.api.get<{ planCode: string; planName: string; trialDays: number }>('/api/public/trial'));
      if (typeof offer?.trialDays === 'number' && offer.trialDays > 0) this.trialDays.set(offer.trialDays);
      this.trialPlanName.set(offer?.planName ?? null);
    } catch {
      this.trialDays.set(null);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [summary, page] = await Promise.all([
        firstValueFrom(this.api.get<PlatformSummary>('/api/platform/summary')),
        firstValueFrom(this.api.get<PlatformPage>('/api/platform/workspaces', {
          page: this.page(), pageSize: this.pageSize(), search: this.search().trim() || null, status: this.status() || null
        }))
      ]);
      this.summary.set(summary);
      this.rows.set(page.items ?? []);
      this.total.set(page.total ?? 0);
      this.totalPages.set(page.totalPages ?? 0);
      this.page.set(page.page ?? 1);
    } catch (error) {
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  setSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page.set(1); void this.load(); }, 300);
  }

  setStatus(value: string): void {
    this.status.set(value);
    this.page.set(1);
    void this.load();
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) return;
    this.page.set(page);
    void this.load();
  }

  storage(bytes: number): string {
    if (!bytes) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
  }

  // ---------- create ----------

  openCreate(): void {
    if (!this.canCreate()) return;
    this.draft.set({ companyName: '', fullName: '', email: '', password: '' });
    this.fieldErrors.set({});
    this.saving.set(false);
    this.creating.set(true);
  }

  closeCreate(): void { this.creating.set(false); }

  setField(field: keyof CreateDraft, value: string): void {
    this.draft.update(current => ({ ...current, [field]: value }));
    if (this.fieldErrors()[field]) this.fieldErrors.update(errors => ({ ...errors, [field]: '' }));
  }

  async submitCreate(): Promise<void> {
    if (this.saving()) return;
    const draft = this.draft();
    const errors: Record<string, string> = {};
    if (!draft.companyName.trim()) errors['companyName'] = this.t('platform.errCompany', 'A company name is needed.');
    if (!draft.fullName.trim()) errors['fullName'] = this.t('platform.errOwner', 'The owner\'s name is needed.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email.trim())) errors['email'] = this.t('platform.errEmail', 'That email address is not valid.');
    if (draft.password.length < 8 || draft.password.length > 128 || !/[0-9]/.test(draft.password)) {
      errors['password'] = this.t('platform.errPassword', '8 to 128 characters, with at least one number.');
    }
    if (Object.keys(errors).length) { this.fieldErrors.set(errors); return; }

    this.saving.set(true);
    this.fieldErrors.set({});
    try {
      // The console starts a free trial and nothing else, so there is no plan to choose: the API takes four fields.
      await firstValueFrom(this.api.post<PlatformWorkspace>('/api/platform/workspaces', {
        companyName: draft.companyName.trim(), fullName: draft.fullName.trim(), email: draft.email.trim(),
        password: draft.password
      }));
      this.creating.set(false);
      this.page.set(1);
      await this.load();
    } catch (error) {
      this.fieldErrors.set(this.readRefusal(error, draft));
    } finally {
      this.saving.set(false);
    }
  }

  /** A refusal lands on the field it belongs to: 409 on the email, 422 on whichever field the reason names. */
  private readRefusal(error: unknown, draft: CreateDraft): Record<string, string> {
    if (!(error instanceof HttpErrorResponse)) return { form: this.t('platform.errUnknown', 'The workspace was not created.') };
    const detail = String((error.error?.detail ?? error.error?.title ?? '') || '');
    if (error.status === 409) return { email: detail || this.t('platform.errTaken', 'That email already has an account.') };
    if (error.status === 422 || error.status === 400) {
      const text = detail || this.t('platform.errRefused', 'The row was refused.');
      const lower = text.toLowerCase();
      if (lower.includes('email')) return { email: text };
      if (lower.includes('password')) return { password: text };
      if (lower.includes('name') || lower.includes('slug') || lower.includes('company')) return { companyName: text };
      return { form: text };
    }
    if (error.status === 0) return { form: this.t('error.serverUnreachable', 'The server cannot be reached right now. Check your connection and try again in a moment.') };
    return { form: detail || this.t('platform.errUnknown', 'The workspace was not created.') };
  }

  errorFor(field: string): string | null { return this.fieldErrors()[field] || null; }

  // ---------- switch off and on ----------

  /** The plan a workspace is on, with the trial named as a trial rather than as a plan nobody chose. */
  planLabel(row: PlatformWorkspace): string { return row.planCode || row.plan; }

  /** True while a trial is running and close enough to its end to be worth flagging in the list. */
  trialSoon(row: PlatformWorkspace): boolean {
    const days = this.trialDaysLeft(row);
    return days !== null && days >= 0 && days <= this.trialSoonDays;
  }

  trialDaysLeft(row: PlatformWorkspace): number | null {
    if (!row.isTrial || !row.trialEndsAt) return null;
    const end = new Date(row.trialEndsAt).getTime();
    if (Number.isNaN(end)) return null;
    return Math.ceil((end - Date.now()) / 86400000);
  }

  askToggle(row: PlatformWorkspace): void {
    if (!this.canDeactivate()) return;
    this.toggleError.set(null); this.pendingToggle.set(row);
  }
  cancelToggle(): void { this.pendingToggle.set(null); }

  async confirmToggle(): Promise<void> {
    const row = this.pendingToggle();
    if (!row) return;
    this.busyId.set(row.id);
    try {
      await firstValueFrom(this.api.patch<void>(`/api/platform/workspaces/${row.id}/active`, { isActive: !row.isActive }));
      this.pendingToggle.set(null);
      await this.load();
    } catch (error) {
      // The one refusal that needs explaining rather than reporting: the console's own workspace.
      if (error instanceof HttpErrorResponse && error.status === 400) {
        this.toggleError.set(this.t('platform.ownWorkspace', 'This is the workspace you are signed in to. Switching it off would close this console, so it has to be done from another workspace.'));
        this.pendingToggle.set(null);
      } else if (error instanceof HttpErrorResponse && error.status === 404) {
        this.toggleError.set(this.t('platform.notFound', 'That workspace no longer exists.'));
        this.pendingToggle.set(null);
      } else {
        this.toggleError.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
        this.pendingToggle.set(null);
      }
    } finally {
      this.busyId.set(null);
    }
  }
}
