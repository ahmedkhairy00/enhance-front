import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { gridRange, iso, monthOf } from '../../core/calendar-range';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { AppointmentCalendar, Lead, PagedResult, SalesWorkspace, Viewing } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxAvatar } from '../../shared/nx-avatar/nx-avatar';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxCalendar } from '../../shared/nx-calendar/nx-calendar';
import { NxMediaUpload } from '../../shared/nx-media-upload/nx-media-upload';

/**
 * The salesperson's desk. Appointments they own, the customers routed to them and the next step on each one.
 * Everything on the page comes from the API, so a manager opening it sees the same numbers the advisor does.
 */
@Component({
  selector: 'app-sales',
  imports: [DatePipe, RouterLink, NxSection, NxAvatar, NxBadge, NxButton, NxCalendar, NxMediaUpload],
  template: `
    <nx-section surface="dark" [tight]="true">
      @if (!ready()) {
        <p class="desk__hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (!signedIn()) {
        <h1 class="type-display">{{ t('sales.title', 'Sales desk') }}</h1>
        <p class="desk__hint">{{ t('sales.signIn', 'Sign in with your work account to open your desk.') }}</p>
        <a class="desk__link" routerLink="/admin/login">{{ t('sales.signInLink', 'Sign in') }}</a>
      } @else if (!workspace()) {
        <h1 class="type-display">{{ t('sales.title', 'Sales desk') }}</h1>
        <p class="desk__hint">{{ t('sales.notStaff', 'This area belongs to the sales team. Ask an admin for a sales account.') }}</p>
      } @else if (workspace(); as desk) {
        <header class="desk__head">
          <nx-avatar [src]="desk.avatarUrl" [name]="desk.name" [size]="56" />
          <div>
            <h1 class="type-display">{{ desk.name }}</h1>
            <p class="desk__role">{{ desk.role }}</p>
          </div>
          <div class="desk__photo">
            <nx-media-upload [directUpload]="false" [label]="t('sales.photo', 'Change photo')"
                             accept="image/*" (picked)="uploadAvatar($event)" />
            @if (avatarStatus() === 'saving') { <span class="desk__hint">{{ t('common.saving', 'Saving') }}…</span> }
            @if (avatarStatus() === 'error') { <span class="desk__error" role="alert">{{ avatarError() }}</span> }
          </div>
        </header>

        <dl class="desk__stats">
          <div><dt>{{ t('sales.today', 'Today') }}</dt><dd>{{ desk.todayViewings }}</dd></div>
          <div><dt>{{ t('sales.upcoming', 'Next 7 days') }}</dt><dd>{{ desk.upcomingViewings }}</dd></div>
          <div><dt>{{ t('admin.leadsTitle', 'Enquiries') }}</dt><dd>{{ desk.openCustomers }}</dd></div>
          <div><dt>{{ t('sales.overdue', 'Overdue') }}</dt><dd>{{ desk.overdueFollowUps }}</dd></div>
          @if (desk.unassignedViewings) {
            <div><dt>{{ t('sales.unassigned', 'Unassigned viewings') }}</dt><dd>{{ desk.unassignedViewings }}</dd></div>
          }
        </dl>

        @if (actionError()) { <p class="desk__error" role="alert">{{ actionError() }}</p> }

        <section class="desk__block">
          <h2 class="type-h2">{{ t('sales.todayViewings', 'Today') }}</h2>
          @if (!desk.today.length) {
            <p class="desk__hint">{{ t('sales.noToday', 'No viewings today.') }}</p>
          } @else {
            <ul class="rows">
              @for (viewing of desk.today; track viewing.id) {
                <li class="row">
                  <span class="row__time">{{ time(viewing.startsAt) }}</span>
                  <span class="row__main">
                    <strong>{{ viewing.propertyTitle }}</strong>
                    <span class="row__sub">{{ viewing.name }} · {{ viewing.email }}</span>
                  </span>
                  <nx-badge [tone]="tone(viewing.status)">{{ statusLabel(viewing.status) }}</nx-badge>
                  <span class="row__actions">
                    @if (viewing.status === 'requested') {
                      <nx-button size="md" [busy]="busy() === viewing.id" (pressed)="setStatus(viewing, 'confirmed')">{{ t('sales.confirm', 'Confirm') }}</nx-button>
                    }
                    @if (viewing.status === 'confirmed') {
                      <nx-button size="md" variant="outline" [busy]="busy() === viewing.id" (pressed)="setStatus(viewing, 'completed')">{{ t('sales.done', 'Done') }}</nx-button>
                    }
                    @if (viewing.status === 'requested' || viewing.status === 'confirmed') {
                      <nx-button size="md" variant="ghost" [busy]="busy() === viewing.id" (pressed)="setStatus(viewing, 'cancelled')">{{ t('sales.cancel', 'Cancel') }}</nx-button>
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </section>

        <section class="desk__block">
          <h2 class="type-h2">{{ t('sales.nextWeek', 'Next seven days') }}</h2>
          @if (!desk.upcoming.length) {
            <p class="desk__hint">{{ t('sales.noUpcoming', 'Nothing booked yet this week.') }}</p>
          } @else {
            <ul class="rows">
              @for (viewing of desk.upcoming; track viewing.id) {
                <li class="row">
                  <span class="row__time">{{ day(viewing.startsAt) }}</span>
                  <span class="row__main">
                    <strong>{{ viewing.propertyTitle }}</strong>
                    <span class="row__sub">{{ viewing.name }} · {{ time(viewing.startsAt) }}</span>
                  </span>
                  <nx-badge [tone]="tone(viewing.status)">{{ statusLabel(viewing.status) }}</nx-badge>
                  <span class="row__actions">
                    @if (viewing.status === 'requested') {
                      <nx-button size="md" [busy]="busy() === viewing.id" (pressed)="setStatus(viewing, 'confirmed')">{{ t('sales.confirm', 'Confirm') }}</nx-button>
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </section>

        <section class="desk__block">
          <h2 class="type-h2">{{ t('sales.calendar', 'My calendar') }}</h2>
          @if (calendar(); as view) {
            <nx-calendar [days]="view.days" [anchor]="monthAnchor()" [today]="today" [zone]="view.timeZone" [weekStart]="weekStart()"
                         [selected]="pickedDay()" (picked)="pickedDay.set($event)" (monthChange)="setMonth($event)" />
            @if (pickedDay(); as day) {
              <ul class="rows">
                @for (appointment of appointmentsOn(day); track appointment.id) {
                  <li class="row">
                    <span class="row__time">{{ time(appointment.startsAt) }}</span>
                    <span class="row__main">
                      <strong>{{ appointment.propertyTitle }}</strong>
                      <span class="row__sub">{{ appointment.name }} · {{ appointment.email }}</span>
                    </span>
                    <nx-badge [tone]="tone(appointment.status)">{{ statusLabel(appointment.status) }}</nx-badge>
                  </li>
                }
              </ul>
            }
          } @else {
            <p class="desk__hint">{{ t('sales.noCalendar', 'Your calendar could not be loaded.') }}</p>
          }
        </section>

        <section class="desk__block">
          <h2 class="type-h2">{{ t('admin.leadsTitle', 'Enquiries') }}</h2>
          @if (!leads().length) {
            <p class="desk__hint">{{ t('sales.noEnquiries', 'No enquiries are assigned to you yet.') }}</p>
          } @else {
            <ul class="rows">
              @for (lead of leads(); track lead.id) {
                <li class="row">
                  <span class="row__time">{{ lead.createdAt | date: 'short' }}</span>
                  <span class="row__main">
                    <strong>{{ lead.name }}</strong>
                    <span class="row__sub">
                      {{ lead.email }} · {{ lead.propertyTitle || t('sales.generalEnquiry', 'General enquiry') }}
                      @if (lead.nextStep) { · {{ lead.nextStep }} }
                      @if (lead.nextStepDueAt) { · {{ day(lead.nextStepDueAt) }} }
                    </span>
                  </span>
                  @if (lead.isOverdue) { <nx-badge tone="sold">{{ t('admin.overdue', 'Overdue') }}</nx-badge> }
                  <nx-badge [tone]="lead.status === 'new' ? 'reserved' : 'neutral'">{{ leadStatusLabel(lead.status) }}</nx-badge>
                  @if (lead.nextStep) {
                    <span class="row__actions">
                      <nx-button size="md" variant="outline" [busy]="busy() === lead.id" (pressed)="clearNextStep(lead.id)">{{ t('sales.stepDone', 'Step done') }}</nx-button>
                    </span>
                  }
                </li>
              }
            </ul>
          }
        </section>
      }
    </nx-section>
  `,
  styleUrl: './sales.page.scss'
})
export class SalesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);

  readonly workspace = signal<SalesWorkspace | null>(null);
  readonly calendar = signal<AppointmentCalendar | null>(null);
  readonly month = signal<string>(monthOf(new Date()));
  readonly pickedDay = signal<string | null>(null);
  readonly today = iso(new Date());
  readonly ready = signal(false);
  readonly busy = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly avatarStatus = signal<'idle' | 'saving' | 'error'>('idle');
  readonly avatarError = signal<string | null>(null);
  readonly leads = signal<Lead[]>([]);

  readonly monthAnchor = computed(() => `${this.month()}-01`);
  /** Egypt reads its week from Saturday; the rest of the languages this app ships start on Monday. */
  readonly weekStart = computed(() => (this.language.current() === 'ar' ? 6 : 1));
  readonly signedIn = computed(() => this.auth.isAuthenticated());
  readonly staff = computed(() => {
    const roles = this.auth.user()?.roles ?? [];
    return roles.some(role => ['Admin', 'Manager', 'Sales', 'Editor'].includes(role));
  });

  async ngOnInit(): Promise<void> {
    try {
      if (!this.auth.user()) await this.auth.restore();
      if (!this.signedIn() || !this.staff()) return;
      // The desk sits outside the admin shell, which is what normally fetches the route answers; without this the
      // enquiries list would be empty because nobody had asked the server what this person may read.
      await this.permissions.load();
      await this.load();
    } finally {
      this.ready.set(true);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  tone(status: string): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent' {
    switch (status) {
      case 'requested': return 'accent';
      case 'confirmed': return 'available';
      case 'noshow': return 'reserved';
      case 'cancelled': return 'sold';
      default: return 'neutral';
    }
  }

  time(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  }

  day(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
  }

  statusLabel(status: string): string {
    return this.t(`viewing.status.${status}`, status);
  }

  leadStatusLabel(status: string): string {
    return this.t(`lead.status.${status}`, status);
  }

  appointmentsOn(date: string): Viewing[] {
    return this.calendar()?.days.find(day => day.date === date)?.appointments ?? [];
  }

  setMonth(value: string): void {
    if (this.month() === value) return;
    this.month.set(value);
    this.pickedDay.set(null);
    void this.loadCalendar();
  }

  async setStatus(viewing: Viewing, status: string): Promise<void> {
    this.busy.set(viewing.id);
    this.actionError.set(null);
    try {
      await this.api.patch<Viewing>(`/api/admin/viewings/${viewing.id}/status`, { status }).toPromise();
      await this.load();
    } catch (error) {
      this.actionError.set((error as { error?: { detail?: string } })?.error?.detail ?? this.t('sales.actionFailed', 'That did not go through.'));
    } finally {
      this.busy.set(null);
    }
  }

  async clearNextStep(leadId: string): Promise<void> {
    this.busy.set(leadId);
    this.actionError.set(null);
    try {
      await this.api.put(`/api/admin/leads/${leadId}/next-step`, { nextStep: null, dueAt: null }).toPromise();
      await this.load();
    } catch {
      this.actionError.set(this.t('sales.actionFailed', 'That did not go through.'));
    } finally {
      this.busy.set(null);
    }
  }

  /** The picture the uploader hands over once it has been cropped and turned: it goes straight to the person. */
  async uploadAvatar(file: File): Promise<void> {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    this.avatarStatus.set('saving');
    this.avatarError.set(null);
    try {
      await this.api.upload<{ avatarUrl: string }>('/api/me/avatar', form).toPromise();
      this.avatarStatus.set('idle');
      await this.load();
    } catch (error) {
      this.avatarStatus.set('error');
      this.avatarError.set((error as { error?: { detail?: string } })?.error?.detail ?? this.t('sales.photoFailed', 'That photo could not be saved.'));
    }
  }

  private async load(): Promise<void> {
    const workspace = await this.api.get<SalesWorkspace>('/api/sales/workspace').toPromise();
    this.workspace.set(workspace ?? null);
    await Promise.all([this.loadCalendar(), this.loadLeads()]);
  }

  /**
   * The broker's own enquiries: the same fields the manager's table shows - the person, their address, the unit they
   * asked about, the next step, how overdue it is and where it stands - without the owner column, the team board or a
   * picker. The server scopes this list to the caller, so a broker asking for it is answered with his own book and a
   * manager opening his own desk sees his. Closed enquiries are here, unlike the customer list above, because the
   * question "what happened to the one I closed" is the one the desk has to answer.
   */
  private async loadLeads(): Promise<void> {
    if (!this.permissions.can('GET', '/api/admin/leads')) { this.leads.set([]); return; }
    try {
      const page = await firstValueFrom(this.api.get<PagedResult<Lead>>('/api/admin/leads', { pageSize: 50 }));
      this.leads.set(page.items ?? []);
    } catch {
      this.leads.set([]);
    }
  }

  /**
   * The desk's own month. No broker is named, so the server answers with the caller's book and nothing else: the
   * team's calendar is a privilege this screen does not ask for.
   */
  private async loadCalendar(): Promise<void> {
    const { from, to } = gridRange(this.month(), this.weekStart());
    try {
      this.calendar.set(await firstValueFrom(this.api.get<AppointmentCalendar>('/api/admin/appointments', { from, to })));
    } catch {
      this.calendar.set(null);
    }
  }
}
