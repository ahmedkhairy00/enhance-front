import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { gridRange, iso, monthOf } from '../../core/calendar-range';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { RoleLabels } from '../../core/role-label';
import { AppointmentBroker, AppointmentCalendar, AppointmentDay } from '../../core/models';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxCalendar } from '../../shared/nx-calendar/nx-calendar';
import { NxSection } from '../../shared/nx-section/nx-section';

/**
 * The team calendar. A broker opens their own book; an admin or a manager opens everybody's, one broker at a time or
 * the whole desk at once. Which of those a person gets is decided by the server from the appointments component, so
 * this screen never decides it and never widens what the API already narrowed.
 */
@Component({
  selector: 'app-admin-appointments',
  imports: [NxSection, NxButton, NxBadge, NxCalendar],
  template: `
    <nx-section surface="dark" [tight]="true">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('appointments.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-display">{{ t('appointments.title', 'Calendar') }}</h1>
          <p class="hint">{{ t('appointments.lead', 'Every appointment on the desk, by the day it happens.') }}</p>
        </div>
        @if (calendar(); as view) {
          <p class="head__count">{{ view.total }} {{ t('appointments.count', 'appointments this month') }}</p>
        }
      </header>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      @if (!ready()) {
        <p class="hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (calendar(); as view) {
        @if (view.canSeeEveryone) {
          <div class="chips" role="group" [attr.aria-label]="t('appointments.whose', 'Whose appointments')">
            <nx-button size="md" [variant]="broker() === null ? 'primary' : 'outline'"
                       [attr.aria-pressed]="broker() === null" (pressed)="setBroker(null)">
              {{ t('appointments.everyone', 'Everyone') }} · {{ view.total }}
            </nx-button>
            @for (person of view.brokers; track person.id) {
              <nx-button size="md" [variant]="broker() === person.id ? 'primary' : 'outline'"
                         [ariaLabel]="chipLabel(person)" [attr.aria-pressed]="broker() === person.id"
                         (pressed)="setBroker(person.id)">
                {{ person.name }}<span class="chips__count"> · {{ person.count }}</span>
              </nx-button>
            }
          </div>

          @if (view.unassigned) {
            <p class="note">{{ t('appointments.unassigned', 'Not assigned to anybody yet') }}: {{ view.unassigned }}</p>
          }
        } @else {
          <p class="note">{{ t('appointments.ownOnly', 'You see your own appointments. A workspace admin can give you the team calendar on the privileges screen.') }}</p>
        }

        <nx-calendar
          [days]="view.days"
          [anchor]="anchor()"
          [today]="today"
          [weekStart]="weekStart()"
          [selected]="selected()"
          (picked)="selected.set($event)"
          (monthChange)="setMonth($event)" />

        @if (selectedDay(); as day) {
          <section class="day">
            <h2 class="type-h2">{{ dayLabel(day.date) }}</h2>
            <ul class="rows">
              @for (appointment of day.appointments; track appointment.id) {
                <li class="row">
                  <span class="row__time">{{ time(appointment.startsAt) }}</span>
                  <span class="row__main">
                    <strong>{{ appointment.propertyTitle }}</strong>
                    <span class="row__sub">{{ appointment.name }} · {{ appointment.email }}</span>
                  </span>
                  <span class="row__owner">{{ appointment.ownerName || t('appointments.unassignedShort', 'Nobody yet') }}</span>
                  <nx-badge [tone]="tone(appointment.status)">{{ statusLabel(appointment.status) }}</nx-badge>
                </li>
              }
            </ul>
          </section>
        } @else if (view.total) {
          <p class="note">{{ t('appointments.pickDay', 'Pick a day to read who is coming and when.') }}</p>
        }
      }
    </nx-section>
  `,
  styleUrl: './admin-appointments.page.scss'
})
export class AdminAppointmentsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly roleLabels = inject(RoleLabels);

  readonly calendar = signal<AppointmentCalendar | null>(null);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly month = signal<string>(monthOf(new Date()));
  readonly broker = signal<string | null>(null);
  readonly selected = signal<string | null>(null);

  readonly today = iso(new Date());
  readonly anchor = computed(() => `${this.month()}-01`);
  /** Egypt reads its week from Saturday; the rest of the languages this app ships start on Monday. */
  readonly weekStart = computed(() => (this.language.current() === 'ar' ? 6 : 1));
  readonly selectedDay = computed<AppointmentDay | null>(() => {
    const date = this.selected();
    return this.calendar()?.days.find(day => day.date === date) ?? null;
  });

  async ngOnInit(): Promise<void> {
    try {
      if (!this.auth.user()) await this.auth.restore();
      await this.load();
    } finally {
      this.ready.set(true);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  brokerRole(person: AppointmentBroker): string {
    return person.role ? this.roleLabels.one(person.role) : '';
  }

  /** The chip's own name: the person, their role and how busy they are, read out in one go. */
  chipLabel(person: AppointmentBroker): string {
    const role = this.brokerRole(person);
    const count = `${person.count} ${this.t('appointments.short', 'appointments')}`;
    return role ? `${person.name} · ${role} · ${count}` : `${person.name} · ${count}`;
  }

  time(isoDate: string): string {
    const locale = this.language.current() === 'ar' ? 'ar-EG-u-nu-latn' : this.language.current();
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(isoDate));
  }

  dayLabel(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    const locale = this.language.current() === 'ar' ? 'ar-EG-u-nu-latn' : this.language.current();
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
      .format(new Date(year, month - 1, day));
  }

  statusLabel(status: string): string {
    return this.t(`viewing.status.${status}`, status);
  }

  tone(status: string): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent' {
    switch (status) {
      case 'requested': return 'accent';
      case 'confirmed': return 'available';
      case 'no_show': return 'reserved';
      case 'cancelled': return 'sold';
      default: return 'neutral';
    }
  }

  setBroker(id: string | null): void {
    if (this.broker() === id) return;
    this.broker.set(id);
    this.selected.set(null);
    void this.load();
  }

  setMonth(value: string): void {
    if (this.month() === value) return;
    this.month.set(value);
    this.selected.set(null);
    void this.load();
  }

  private async load(): Promise<void> {
    this.error.set(null);
    try {
      const { from, to } = gridRange(this.month(), this.weekStart());
      const result = await firstValueFrom(this.api.get<AppointmentCalendar>('/api/admin/appointments', {
        from, to, brokerId: this.broker()
      }));
      this.calendar.set(result);
      if (this.selected() && !result.days.some(day => day.date === this.selected())) this.selected.set(null);
    } catch (error) {
      this.error.set((error as { error?: { detail?: string } })?.error?.detail
        ?? this.t('appointments.error', 'That calendar could not be loaded.'));
    }
  }
}
