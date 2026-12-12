import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { gridRange, iso, monthOf } from '../../core/calendar-range';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { RoleLabels } from '../../core/role-label';
import {
  AppointmentBroker, AppointmentCalendar, AppointmentDay, Viewing, ViewingAvailability
} from '../../core/models';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxCalendar } from '../../shared/nx-calendar/nx-calendar';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxSection } from '../../shared/nx-section/nx-section';

/** One option group in the time picker: the day, and the hours still free on it. */
interface SlotGroup { label: string; slots: { value: string; label: string }[] }

/**
 * The team calendar. A broker opens their own book; an admin or a manager opens everybody's they are allowed to see,
 * one broker at a time or the whole desk at once. Which of those a person gets is decided by the server, so this
 * screen never decides it and never widens what the API already narrowed.
 *
 * It can also book an appointment onto a diary. The unit, the person and the time go to the API, which checks the
 * customer details and the slot by the same rules the public form uses and refuses a diary outside the caller's reach.
 */
@Component({
  selector: 'app-admin-appointments',
  imports: [NxSection, NxButton, NxBadge, NxCalendar, NxField],
  template: `
    <nx-section surface="dark" [tight]="true">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('appointments.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-display">{{ t('appointments.title', 'Calendar') }}</h1>
          <p class="hint">{{ t('appointments.lead', 'Every appointment on the desk, by the day it happens.') }}</p>
        </div>
        <div class="head__side">
          @if (calendar(); as view) {
            <p class="head__count">{{ view.total }} {{ t('appointments.count', 'appointments this month') }}</p>
          }
          <nx-button size="md" (pressed)="openBooking()">{{ t('appointments.new', 'New appointment') }}</nx-button>
        </div>
      </header>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      @if (booking()) {
        <form class="book" (submit)="save($event)">
          <h2 class="type-h2">{{ t('appointments.newTitle', 'Book an appointment') }}</h2>

          <div class="book__row">
            <label class="book__label" for="book-unit">{{ t('appointments.unit', 'Unit') }}</label>
            <select id="book-unit" class="book__select" [value]="unitId()" (change)="pickUnit($any($event.target).value)">
              <option value="">{{ t('appointments.pickUnit', 'Choose a unit') }}</option>
              @for (unit of units(); track unit.id) {
                <option [value]="unit.id">{{ unit.title }}</option>
              }
            </select>

            @if (canSeeEveryone()) {
              <label class="book__label" for="book-broker">{{ t('appointments.broker', 'Broker') }}</label>
              <select id="book-broker" class="book__select" [value]="brokerPick()"
                      (change)="brokerPick.set($any($event.target).value)">
                <option value="">{{ t('appointments.me', 'Me') }}</option>
                @for (person of brokers(); track person.id) {
                  <option [value]="person.id">{{ person.name }}</option>
                }
              </select>
            }
          </div>

          <div class="book__row">
            <label class="book__label" for="book-slot">{{ t('appointments.when', 'Time') }}</label>
            <select id="book-slot" class="book__select" [value]="slotPick()"
                    (change)="slotPick.set($any($event.target).value)" [disabled]="!slotGroups().length">
              @if (!slotGroups().length) {
                <option value="">{{ t('appointments.noSlots', 'Choose a unit to see the free times') }}</option>
              } @else {
                <option value="">{{ t('appointments.pickTime', 'Choose a time') }}</option>
                @for (group of slotGroups(); track group.label) {
                  <optgroup [label]="group.label">
                    @for (slot of group.slots; track slot.value) {
                      <option [value]="slot.value">{{ slot.label }}</option>
                    }
                  </optgroup>
                }
              }
            </select>
          </div>

          <div class="book__fields">
            <nx-field [label]="t('appointments.name', 'Name')" [required]="true" [value]="guestName()"
                      [error]="fieldError('name')" (valueChange)="guestName.set($event)" />
            <nx-field [label]="t('appointments.email', 'Email')" type="email" [required]="true" [value]="guestEmail()"
                      [error]="fieldError('email')" (valueChange)="guestEmail.set($event)" />
            <nx-field [label]="t('appointments.phone', 'Phone')" type="tel" [value]="guestPhone()"
                      [error]="fieldError('phone')" (valueChange)="guestPhone.set($event)" />
          </div>

          <nx-field [label]="t('appointments.notes', 'Notes')" type="textarea" [rows]="3" [value]="guestNotes()"
                    [error]="fieldError('notes')" (valueChange)="guestNotes.set($event)" />

          @if (bookingError()) { <p class="error" role="alert">{{ bookingError() }}</p> }

          <div class="book__actions">
            <nx-button type="submit" size="md" [busy]="saving()">{{ t('appointments.save', 'Book it') }}</nx-button>
            <nx-button type="button" size="md" variant="ghost" (pressed)="closeBooking()">{{ t('appointments.cancel', 'Cancel') }}</nx-button>
          </div>
        </form>
      }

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

        <label class="toggle">
          <input type="checkbox" [checked]="showCancelled()"
                 (change)="setShowCancelled($any($event.target).checked)" />
          <span>{{ t('appointments.showCancelled', 'Show cancelled appointments') }}</span>
        </label>

        <nx-calendar
          [days]="view.days"
          [anchor]="anchor()"
          [today]="today"
          [zone]="view.timeZone"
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
                  @if (canMove(appointment.status)) {
                    <nx-button variant="ghost" (pressed)="startMove(appointment)">
                      {{ t('appointments.move', 'Move') }}
                    </nx-button>
                  }
                  @if (canAssign(appointment)) {
                    <nx-button variant="ghost" (pressed)="startAssign(appointment)">
                      {{ t('appointments.assign', 'Assign') }}
                    </nx-button>
                  }
                  @if (canDelete()) {
                    <nx-button variant="ghost" [disabled]="deleting() === appointment.id"
                               (pressed)="remove(appointment)">
                      {{ t('appointments.delete', 'Delete') }}
                    </nx-button>
                  }
                </li>
                @if (assigningId() === appointment.id) {
                  <li class="row row--move">
                    <span class="row__main">
                      <span class="book__label">{{ t('appointments.assignTitle', 'Hand this appointment to') }}</span>
                      <select class="book__select" [value]="assignPick()"
                              (change)="assignPick.set($any($event.target).value)">
                        <option value="">{{ t('appointments.pickBroker', 'Choose a broker') }}</option>
                        @for (person of assignable(appointment); track person.id) {
                          <option [value]="person.id">{{ person.name }}</option>
                        }
                      </select>
                      @if (assignError()) { <span class="row__sub">{{ assignError() }}</span> }
                    </span>
                    <span class="book__actions">
                      <nx-button [disabled]="assignSaving() || !assignPick()" (pressed)="saveAssign()">
                        {{ t('appointments.assignSave', 'Hand it over') }}
                      </nx-button>
                      <nx-button variant="ghost" (pressed)="cancelAssign()">
                        {{ t('appointments.cancel', 'Cancel') }}
                      </nx-button>
                    </span>
                  </li>
                }
                @if (movingId() === appointment.id) {
                  <li class="row row--move">
                    <span class="row__main">
                      <span class="book__label">{{ t('appointments.moveTitle', 'Move to another time') }}</span>
                      @if (moveGroups().length) {
                        <select class="book__select" [value]="movePick()"
                                (change)="movePick.set($any($event.target).value)">
                          <option value="">{{ t('appointments.pickTime', 'Choose a time') }}</option>
                          @for (group of moveGroups(); track group.label) {
                            <optgroup [label]="group.label">
                              @for (slot of group.slots; track slot.value) {
                                <option [value]="slot.value">{{ slot.label }}</option>
                              }
                            </optgroup>
                          }
                        </select>
                      } @else {
                        <span class="row__sub">{{ t('appointments.noSlots', 'Choose a unit to see the free times') }}</span>
                      }
                      @if (moveError()) { <span class="row__sub">{{ moveError() }}</span> }
                    </span>
                    <span class="book__actions">
                      <nx-button [disabled]="moveSaving() || !movePick()" (pressed)="saveMove()">
                        {{ t('appointments.moveSave', 'Move it') }}
                      </nx-button>
                      <nx-button variant="ghost" (pressed)="cancelMove()">
                        {{ t('appointments.cancel', 'Cancel') }}
                      </nx-button>
                    </span>
                  </li>
                }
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
  private readonly permissions = inject(PermissionsService);

  readonly calendar = signal<AppointmentCalendar | null>(null);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly month = signal<string>(monthOf(new Date()));
  readonly broker = signal<string | null>(null);
  readonly selected = signal<string | null>(null);
  /** Cancelled viewings are out of the month unless this is on: an appointment that cannot happen is not a slot. */
  readonly showCancelled = signal(false);

  readonly today = iso(new Date());
  readonly anchor = computed(() => `${this.month()}-01`);
  /** Egypt reads its week from Saturday; the rest of the languages this app ships start on Monday. */
  readonly weekStart = computed(() => (this.language.current() === 'ar' ? 6 : 1));
  readonly selectedDay = computed<AppointmentDay | null>(() => {
    const date = this.selected();
    return this.calendar()?.days.find(day => day.date === date) ?? null;
  });
  readonly canSeeEveryone = computed(() => this.calendar()?.canSeeEveryone ?? false);
  readonly brokers = computed(() => this.calendar()?.brokers ?? []);

  // ---- booking an appointment onto a diary ----
  readonly booking = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal<string | null>(null);
  readonly bookingError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string[]>>({});
  readonly units = signal<{ id: string; title: string }[]>([]);
  readonly availability = signal<ViewingAvailability | null>(null);
  readonly unitId = signal('');
  readonly brokerPick = signal('');
  readonly slotPick = signal('');
  readonly guestName = signal('');
  readonly guestEmail = signal('');
  readonly guestPhone = signal('');
  readonly guestNotes = signal('');

  // ---- moving an existing appointment to another time ----
  readonly movingId = signal<string | null>(null);
  readonly moving = signal<ViewingAvailability | null>(null);
  readonly movePick = signal('');
  readonly moveSaving = signal(false);
  readonly moveError = signal<string | null>(null);
  readonly moveGroups = computed<SlotGroup[]>(() => this.groups(this.moving()));

  // ---- handing an appointment to another broker ----
  readonly assigningId = signal<string | null>(null);
  readonly assignPick = signal('');
  readonly assignSaving = signal(false);
  readonly assignError = signal<string | null>(null);

  /**
   * The free times, grouped by the day they fall on in the workspace's own clock. The labels are formatted in the
   * workspace's time zone rather than the browser's, so a person working from another country still reads the hours
   * the desk keeps.
   */
  readonly slotGroups = computed<SlotGroup[]>(() => this.groups(this.availability()));

  /** The free times of a unit, grouped by the day they fall on in the workspace's own clock. */
  private groups(availability: ViewingAvailability | null): SlotGroup[] {
    if (!availability) return [];
    const locale = this.locale();
    const zone = availability.timeZone || undefined;
    const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone });
    const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: zone });

    const groups = new Map<string, SlotGroup>();
    for (const slot of availability.slots) {
      if (!slot.available) continue;
      const at = new Date(slot.startsAt);
      const label = dayFormat.format(at);
      if (!groups.has(label)) groups.set(label, { label, slots: [] });
      groups.get(label)!.slots.push({ value: slot.startsAt, label: timeFormat.format(at) });
    }
    return [...groups.values()];
  }

  async ngOnInit(): Promise<void> {
    try {
      if (!this.auth.user()) await this.auth.restore();
      // The delete control asks the server's route list whether this person may remove an appointment, so the list
      // has to be in hand before the day rows are drawn.
      await this.permissions.load();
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

  fieldError(field: string): string | null {
    return this.fieldErrors()[field]?.[0] ?? null;
  }

  time(isoDate: string): string {
    const zone = this.calendar()?.timeZone || undefined;
    return new Intl.DateTimeFormat(this.locale(), { hour: '2-digit', minute: '2-digit', timeZone: zone })
      .format(new Date(isoDate));
  }

  dayLabel(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    return new Intl.DateTimeFormat(this.locale(), { weekday: 'long', day: 'numeric', month: 'long' })
      .format(new Date(year, month - 1, day));
  }

  statusLabel(status: string): string {
    return this.t(`viewing.status.${status}`, status);
  }

  tone(status: string): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' | 'accent' {
    switch (status) {
      case 'requested': return 'accent';
      case 'confirmed': return 'available';
      case 'noshow': return 'reserved';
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

  async openBooking(): Promise<void> {
    this.booking.set(true);
    this.bookingError.set(null);
    this.fieldErrors.set({});
    // The chip the screen is already filtered by is the person the booking is most likely for.
    this.brokerPick.set(this.broker() ?? '');
    if (!this.units().length) await this.loadUnits();
  }

  closeBooking(): void {
    this.booking.set(false);
    this.bookingError.set(null);
    this.fieldErrors.set({});
  }

  async pickUnit(unitId: string): Promise<void> {
    this.unitId.set(unitId);
    this.slotPick.set('');
    this.availability.set(null);
    if (!unitId) return;
    try {
      const brokerId = this.brokerPick() || this.calendar()?.viewerId || '';
      this.availability.set(await firstValueFrom(
        this.api.get<ViewingAvailability>('/api/viewings/availability',
          { propertyId: unitId, brokerId, days: 14 })));
    } catch {
      this.bookingError.set(this.t('appointments.noSlots', 'Choose a unit to see the free times'));
    }
  }

  /** A settled appointment keeps its time: the API refuses the move, so the screen does not offer it. */
  canMove(status: string): boolean {
    return status === 'requested' || status === 'confirmed';
  }

  /**
   * Removing an appointment for good. The server answers this only for an admin, so the question is asked of the
   * server's own route list rather than of a role string kept here: a broker never sees a control that would refuse
   * them, and an admin always sees one that works.
   */
  readonly canDelete = computed(() => this.permissions.can('DELETE', '/api/admin/appointments/{id:guid}'));

  async remove(appointment: Viewing): Promise<void> {
    if (this.deleting() === appointment.id) return;
    this.deleting.set(appointment.id);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.delete<void>(`/api/admin/appointments/${appointment.id}`));
      await this.load();
    } catch (error) {
      this.error.set((error as { error?: { detail?: string } })?.error?.detail
        ?? this.t('appointments.deleteFailed', 'That appointment could not be removed.'));
    } finally {
      this.deleting.set(null);
    }
  }

  async startMove(appointment: Viewing): Promise<void> {
    this.movingId.set(appointment.id);
    this.moving.set(null);
    this.movePick.set('');
    this.moveError.set(null);
    try {
      // The person the appointment belongs to is asked for with the unit, so a time they are already booked on
      // elsewhere never appears in the list. The API leaves the answer unchanged when no broker is named.
      const brokerId = appointment.ownerId ?? this.calendar()?.viewerId ?? '';
      this.moving.set(await firstValueFrom(
        this.api.get<ViewingAvailability>('/api/viewings/availability',
          { propertyId: appointment.propertyId, brokerId, days: 14 })));
    } catch {
      this.moveError.set(this.t('appointments.noSlots', 'Choose a unit to see the free times'));
    }
  }

  cancelMove(): void {
    this.movingId.set(null);
    this.moving.set(null);
    this.movePick.set('');
    this.moveError.set(null);
  }

  async saveMove(): Promise<void> {
    const id = this.movingId();
    if (!id || !this.movePick()) return;
    this.moveSaving.set(true);
    this.moveError.set(null);
    try {
      await firstValueFrom(this.api.patch<Viewing>(`/api/admin/appointments/${id}/time`,
        { startsAt: this.movePick() }));
      this.cancelMove();
      await this.load();
    } catch (error) {
      const body = (error as { error?: { detail?: string; title?: string } })?.error;
      this.moveError.set(body?.detail ?? body?.title
        ?? this.t('appointments.moveFailed', 'That appointment was not moved.'));
    } finally {
      this.moveSaving.set(false);
    }
  }

  /**
   * Handing an appointment to somebody is the team's work, so the action is offered only to a caller holding the
   * team calendar, and only the people the calendar already returned are on the list. Picking up work nobody owns
   * for yourself is a different question and is not offered here. A settled appointment keeps its owner for the same
   * reason it keeps its time: there is nobody left to hand it to.
   */
  canAssign(appointment: Viewing): boolean {
    return this.canSeeEveryone() && this.canMove(appointment.status);
  }

  assignable(appointment: Viewing): AppointmentBroker[] {
    return this.brokers().filter(person => person.id !== appointment.ownerId);
  }

  startAssign(appointment: Viewing): void {
    this.assigningId.set(appointment.id);
    this.assignPick.set('');
    this.assignError.set(null);
    this.cancelMove();
  }

  cancelAssign(): void {
    this.assigningId.set(null);
    this.assignPick.set('');
    this.assignError.set(null);
  }

  async saveAssign(): Promise<void> {
    const id = this.assigningId();
    if (!id || !this.assignPick()) return;
    this.assignSaving.set(true);
    this.assignError.set(null);
    try {
      await firstValueFrom(this.api.put<Viewing>(`/api/admin/viewings/${id}/owner`,
        { ownerId: this.assignPick() }));
      this.cancelAssign();
      await this.load();
    } catch (error) {
      const body = (error as { error?: { detail?: string; title?: string } })?.error;
      this.assignError.set(body?.detail ?? body?.title
        ?? this.t('appointments.assignFailed', 'That appointment was not handed over.'));
    } finally {
      this.assignSaving.set(false);
    }
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.fieldErrors.set({});
    this.bookingError.set(null);

    if (!this.unitId() || !this.slotPick()) {
      this.bookingError.set(this.t('appointments.pickUnitTime', 'Choose a unit and a time first.'));
      return;
    }

    this.saving.set(true);
    try {
      const created = await firstValueFrom(this.api.post<Viewing>('/api/admin/appointments', {
        propertyId: this.unitId(),
        brokerId: this.brokerPick() || null,
        name: this.guestName(),
        email: this.guestEmail(),
        phone: this.guestPhone() || null,
        startsAt: this.slotPick(),
        notes: this.guestNotes() || null
      }));

      this.closeBooking();
      this.resetForm();
      await this.load();
      // Open the day it landed on, so the person who booked it sees it where it went.
      const day = this.calendar()?.days.find(entry => entry.appointments.some(item => item.id === created.id));
      if (day) this.selected.set(day.date);
      if (day) this.month.set(day.date.slice(0, 7));
    } catch (error) {
      const body = (error as { error?: { detail?: string; title?: string; errors?: Record<string, string[]> } })?.error;
      this.fieldErrors.set(body?.errors ?? {});
      this.bookingError.set(body?.detail ?? body?.title
        ?? this.t('appointments.saveFailed', 'That appointment was not saved.'));
    } finally {
      this.saving.set(false);
    }
  }

  private locale(): string {
    const code = this.language.current();
    // Latin digits on the Arabic calendar, beside the Latin numerals the rest of the app prints.
    return code === 'ar' ? 'ar-EG-u-nu-latn' : code;
  }

  private resetForm(): void {
    this.unitId.set('');
    this.brokerPick.set('');
    this.slotPick.set('');
    this.availability.set(null);
    this.guestName.set('');
    this.guestEmail.set('');
    this.guestPhone.set('');
    this.guestNotes.set('');
  }

  private async loadUnits(): Promise<void> {
    try {
      const page = await firstValueFrom(
        this.api.get<{ items: { id: string; title: string }[] }>('/api/admin/properties', { pageSize: 200 }));
      this.units.set(page.items ?? []);
    } catch {
      this.units.set([]);
    }
  }

  setShowCancelled(next: boolean): void {
    this.showCancelled.set(next);
    void this.load();
  }

  private async load(): Promise<void> {
    this.error.set(null);
    try {
      const { from, to } = gridRange(this.month(), this.weekStart());
      const result = await firstValueFrom(this.api.get<AppointmentCalendar>('/api/admin/appointments', {
        from, to, brokerId: this.broker(), includeCancelled: this.showCancelled()
      }));
      this.calendar.set(result);
      if (this.selected() && !result.days.some(day => day.date === this.selected())) this.selected.set(null);
    } catch (error) {
      this.error.set((error as { error?: { detail?: string } })?.error?.detail
        ?? this.t('appointments.error', 'That calendar could not be loaded.'));
    }
  }
}
