import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { ValidationService } from '../../core/validation.service';
import { Viewing, ViewingAvailability, ViewingSlot } from '../../core/models';
import { NxField } from '../nx-field/nx-field';
import { NxButton } from '../nx-button/nx-button';

interface DayGroup { key: string; label: string; slots: ViewingSlot[] }

/**
 * Books a real viewing: pick a day, pick a free time, leave contact details. The times come from the server,
 * so what is on screen is exactly what the calendar can take. The confirmation names the advisor who owns it.
 */
@Component({
  selector: 'app-viewing-form',
  imports: [ReactiveFormsModule, NxField, NxButton],
  template: `
    <form class="viewing" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      @if (booked(); as viewing) {
        <div class="viewing__done" role="status">
          <p class="viewing__done-title">{{ t('viewing.booked', 'Your viewing is booked') }}</p>
          <p class="viewing__done-line">{{ viewing.propertyTitle }}</p>
          <p class="viewing__done-line">{{ local(viewing.startsAt) }}</p>
          @if (viewing.ownerName) {
            <p class="viewing__done-line">{{ t('viewing.with', 'You will meet') }} {{ viewing.ownerName }}</p>
          } @else {
            <p class="viewing__done-line">{{ t('viewing.assigned', 'An advisor will confirm who meets you.') }}</p>
          }
        </div>
      } @else {
        <fieldset class="viewing__group">
          <legend class="viewing__legend">{{ t('viewing.day', 'Pick a day') }}</legend>
          @if (loading()) {
            <p class="viewing__hint">{{ t('common.loading', 'Loading') }}…</p>
          } @else if (!days().length) {
            <p class="viewing__hint">{{ t('viewing.noDays', 'No viewing times are open right now. Call us and we will arrange one.') }}</p>
          } @else {
            <div class="viewing__chips">
              @for (day of days(); track day.key) {
                <button type="button" class="chip" [class.chip--active]="day.key === selectedDay()"
                        [attr.aria-pressed]="day.key === selectedDay()" (click)="selectDay(day.key)">{{ day.label }}</button>
              }
            </div>
          }
        </fieldset>

        @if (days().length) {
          <fieldset class="viewing__group">
            <legend class="viewing__legend">{{ t('viewing.time', 'Pick a time') }}</legend>
            @if (!slotsForDay().length) {
              <p class="viewing__hint">{{ t('viewing.noTimes', 'No times left that day. Try another day.') }}</p>
            }
            <div class="viewing__chips">
              @for (slot of slotsForDay(); track slot.startsAt) {
                <button type="button" class="chip" [class.chip--active]="slot.startsAt === selected()"
                        [attr.aria-pressed]="slot.startsAt === selected()" [disabled]="!slot.available"
                        (click)="select(slot)">{{ time(slot) }}</button>
              }
            </div>
            @if (slotError()) { <p class="viewing__error" role="alert">{{ slotError() }}</p> }
          </fieldset>
        }

        <nx-field id="viewing-name" [label]="t('form.name', 'Name')" [required]="true" formControlName="name"
                  [error]="errorFor('name')" autocomplete="name" />
        <nx-field id="viewing-email" type="email" [label]="t('form.email', 'Email')" [required]="true" formControlName="email"
                  [error]="errorFor('email')" autocomplete="email" />
        <nx-field id="viewing-phone" type="tel" [label]="t('form.phone', 'Phone')" formControlName="phone"
                  [error]="errorFor('phone')" autocomplete="tel" />
        <nx-field id="viewing-notes" type="textarea" [label]="t('viewing.notes', 'Anything we should know')" [rows]="3"
                  formControlName="notes" [error]="errorFor('notes')" />

        @if (conflict()) { <p class="viewing__error" role="alert">{{ conflict() }}</p> }

        <nx-button type="submit" size="lg" [busy]="status() === 'sending'">{{ t('viewing.book', 'Book the viewing') }}</nx-button>
      }
    </form>
  `,
  styleUrl: './viewing-form.scss'
})
export class ViewingForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly validation = inject(ValidationService);

  readonly propertyId = input.required<string>();

  readonly availability = signal<ViewingAvailability | null>(null);
  readonly loading = signal(true);
  readonly selectedDay = signal<string | null>(null);
  readonly selected = signal<string | null>(null);
  readonly status = signal<'idle' | 'sending' | 'error'>('idle');
  readonly conflict = signal<string | null>(null);
  readonly booked = signal<Viewing | null>(null);
  private readonly submitted = signal(false);

  readonly form = this.fb.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required]],
    phone: [''],
    notes: ['']
  });

  readonly days = computed<DayGroup[]>(() => {
    const availability = this.availability();
    if (!availability) return [];
    const groups = new Map<string, DayGroup>();
    for (const slot of availability.slots) {
      const key = this.dayKey(slot.startsAt);
      if (!groups.has(key)) groups.set(key, { key, label: this.dayLabel(slot.startsAt), slots: [] });
      groups.get(key)!.slots.push(slot);
    }
    return [...groups.values()];
  });

  readonly slotsForDay = computed<ViewingSlot[]>(() => {
    const day = this.selectedDay();
    return this.days().find(group => group.key === day)?.slots ?? [];
  });

  async ngOnInit(): Promise<void> {
    await this.validation.load();
    this.form.get('name')?.setValidators([Validators.required, this.validation.nameLength()]);
    this.form.get('email')?.setValidators([Validators.required, this.validation.email()]);
    this.form.get('phone')?.setValidators([this.validation.phone()]);
    this.form.get('notes')?.setValidators([this.validation.messageLength()]);
    this.form.updateValueAndValidity({ emitEvent: false });
    await this.loadAvailability();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async loadAvailability(): Promise<void> {
    this.loading.set(true);
    try {
      const availability = await this.api.get<ViewingAvailability>('/api/viewings/availability',
        { propertyId: this.propertyId(), days: 7 }).toPromise();
      this.availability.set(availability ?? null);
      const firstOpen = (availability?.slots ?? []).find(slot => slot.available);
      this.selectedDay.set(firstOpen ? this.dayKey(firstOpen.startsAt) : availability?.slots[0] ? this.dayKey(availability.slots[0].startsAt) : null);
    } catch {
      this.availability.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  selectDay(key: string): void { this.selectedDay.set(key); }

  select(slot: ViewingSlot): void {
    if (!slot.available) return;
    this.selected.set(slot.startsAt);
    this.slotError.set(null);
  }

  readonly slotError = signal<string | null>(null);

  time(slot: ViewingSlot): string {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: this.zone() }).format(new Date(slot.startsAt));
  }

  local(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: this.zone()
    }).format(new Date(iso));
  }

  errorFor(control: 'name' | 'email' | 'phone' | 'notes'): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    if (field.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field.hasError('email')) return this.t('form.emailInvalid', 'Enter a valid email address.');
    if (field.hasError('phone')) return this.t('form.phoneInvalid', 'Enter a valid phone number.');
    if (field.hasError('maxlength')) return this.t('form.tooLong', 'That is too long.');
    return this.t('form.checkField', 'Check this field.');
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.conflict.set(null);
    const startsAt = this.selected();
    if (!startsAt) {
      this.slotError.set(this.t('viewing.pickTime', 'Pick a time first.'));
      return;
    }
    this.slotError.set(null);
    if (this.form.invalid) return;

    this.status.set('sending');
    try {
      const viewing = await this.api.post<Viewing>('/api/viewings', {
        propertyId: this.propertyId(),
        name: this.form.value.name,
        email: this.form.value.email,
        phone: this.form.value.phone || null,
        notes: this.form.value.notes || null,
        startsAt
      }).toPromise();
      this.booked.set(viewing ?? null);
      this.status.set('idle');
    } catch (error) {
      const body = (error as { error?: { detail?: string } })?.error;
      this.conflict.set(body?.detail ?? this.t('viewing.failed', 'We could not book that time. Please pick another.'));
      this.selected.set(null);
      await this.loadAvailability();
      this.status.set('error');
    }
  }

  private zone(): string { return this.availability()?.timeZone ?? 'UTC'; }

  private dayKey(iso: string): string {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: this.zone() }).format(new Date(iso));
  }

  private dayLabel(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: this.zone() }).format(new Date(iso));
  }
}
