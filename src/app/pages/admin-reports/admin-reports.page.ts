import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { describeApiError } from '../../core/api-error';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxTableCards } from '../../shared/nx-table-cards/nx-table-cards';

interface Cadence { cadence: string; label: string; lastSentPeriod: string | null; nextDue: string | null }
interface Recipient { id: string; name: string; email: string | null; role: string; receives: boolean }
interface Schedule {
  fiscalStartMonth: number; timeZone: string; nextDue: string | null; lastSentAt: string | null;
  cadences: Cadence[]; recipients: Recipient[];
}
interface ReportPreview { subject: string; periodLabel: string; range: string; html: string }

/**
 * The report schedule. Two questions a manager asks and this screen answers without a report arriving: when is the
 * next one due, and who actually receives it. The recipients list is the permissions screen read back, so a switch
 * turned off shows up here as a name that no longer receives.
 */
@Component({
  selector: 'app-admin-reports',
  imports: [RouterLink, NxSection, NxButton, NxBadge, NxTableCards],
  templateUrl: './admin-reports.page.html',
  styleUrl: './admin-reports.page.scss'
})
export class AdminReportsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);

  readonly allowed = computed(() => this.permissions.visible('admin.reports'));
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly schedule = signal<Schedule | null>(null);
  readonly month = signal(7);
  readonly previewHtml = signal<SafeHtml | null>(null);
  readonly previewSubject = signal('');
  readonly previewRange = signal('');

  readonly months = Array.from({ length: 12 }, (_, i) => i + 1);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  async ngOnInit(): Promise<void> {
    await this.permissions.load();
    if (!this.allowed()) { this.loading.set(false); return; }
    await this.load();
    await this.loadPreview();
    this.loading.set(false);
  }

  async load(): Promise<void> {
    try {
      const result = await firstValueFrom(this.api.get<Schedule>('/api/admin/reports/schedule'));
      this.schedule.set(result);
      this.month.set(result.fiscalStartMonth ?? 7);
    } catch (error) {
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    }
  }

  async loadPreview(): Promise<void> {
    try {
      const result = await firstValueFrom(this.api.get<ReportPreview>('/api/admin/reports/schedule/preview'));
      this.previewHtml.set(this.sanitizer.bypassSecurityTrustHtml(result.html));
      this.previewSubject.set(result.subject);
      this.previewRange.set(result.range);
    } catch {
      this.previewHtml.set(null);
    }
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await firstValueFrom(this.api.put('/api/admin/reports/schedule', { fiscalStartMonth: Number(this.month()) }));
      this.notice.set(this.t('reports.saved', 'Saved. The next report follows the new year.'));
      await this.load();
      await this.loadPreview();
    } catch (error) {
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.saving.set(false);
    }
  }

  /** A month is a date to a person, so it is named in their language rather than numbered. */
  monthName(month: number): string {
    try {
      return new Intl.DateTimeFormat(this.language.current(), { month: 'long' }).format(new Date(2026, month - 1, 1));
    } catch {
      return String(month);
    }
  }

  day(value: string | null): string {
    if (!value) return '—';
    try { return new Intl.DateTimeFormat(this.language.current(), { dateStyle: 'medium' }).format(new Date(value)); }
    catch { return value; }
  }
}
