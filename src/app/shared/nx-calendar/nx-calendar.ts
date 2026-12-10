import { Component, computed, inject, input, output } from '@angular/core';
import { LanguageService } from '../../core/language.service';
import { AppointmentDay, Viewing } from '../../core/models';

/** One box of the grid. A padding box has no date: it is the empty space before the 1st or after the last day. */
interface CalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  appointments: Viewing[];
}

/**
 * A month of appointments. It draws two things from the same data: a seven-column grid for a wide screen and a list
 * of the days that have something on them for a narrow one, because a month grid at phone width is seven unreadable
 * slivers. The screen decides which days to fetch; this component only lays them out.
 */
@Component({
  selector: 'nx-calendar',
  template: `
    <div class="cal">
      <div class="cal__head">
        <p class="cal__month">{{ monthLabel() }}</p>
        <div class="cal__steps">
          <button class="cal__step" type="button" (click)="step(-1)" [attr.aria-label]="t('calendar.previous', 'Previous month')">‹</button>
          <button class="cal__step" type="button" (click)="step(1)" [attr.aria-label]="t('calendar.next', 'Next month')">›</button>
        </div>
      </div>

      <div class="cal__weekdays" aria-hidden="true">
        @for (label of weekdayLabels(); track $index) { <span class="cal__weekday">{{ label }}</span> }
      </div>

      <div class="cal__grid">
        @for (cell of cells(); track $index) {
          @if (!cell.inMonth) {
            <span class="cal__cell cal__cell--out"></span>
          } @else if (!cell.appointments.length) {
            <span class="cal__cell" [class.cal__cell--today]="cell.isToday">
              <span class="cal__day">{{ cell.day }}</span>
            </span>
          } @else {
            <button class="cal__cell cal__cell--busy" type="button" [class.cal__cell--today]="cell.isToday"
                    [class.cal__cell--picked]="cell.date === selected()"
                    [attr.aria-label]="cellLabel(cell)" [attr.aria-current]="cell.isToday ? 'date' : null"
                    (click)="picked.emit(cell.date)">
              <span class="cal__day">{{ cell.day }}</span>
              @for (appointment of cell.appointments.slice(0, 2); track appointment.id) {
                <span class="cal__chip">
                  <span class="cal__time">{{ time(appointment.startsAt) }}</span>
                  <span class="cal__who">{{ appointment.name }}</span>
                </span>
              }
              @if (cell.appointments.length > 2) {
                <span class="cal__more">+{{ cell.appointments.length - 2 }}</span>
              }
            </button>
          }
        }
      </div>

      <ul class="cal__agenda">
        @for (day of busyDays(); track day.date) {
          <li class="cal__agendaDay">
            <button class="cal__agendaHead" type="button" [class.cal__cell--picked]="day.date === selected()"
                    (click)="picked.emit(day.date)">{{ dayLabel(day.date) }}</button>
            <ul class="cal__agendaList">
              @for (appointment of day.appointments; track appointment.id) {
                <li class="cal__agendaRow">
                  <span class="cal__time">{{ time(appointment.startsAt) }}</span>
                  <span class="cal__who">{{ appointment.name }}</span>
                  <span class="cal__what">{{ appointment.propertyTitle }}</span>
                </li>
              }
            </ul>
          </li>
        }
      </ul>

      @if (!busyDays().length) {
        <p class="cal__empty">{{ t('calendar.empty', 'Nothing is booked in this month.') }}</p>
      }
    </div>
  `,
  styleUrl: './nx-calendar.scss'
})
export class NxCalendar {
  private readonly language = inject(LanguageService);

  /** Every day the server sent, including the empty ones. */
  readonly days = input<AppointmentDay[]>([]);
  /** Any day inside the month to draw, as yyyy-mm-dd. */
  readonly anchor = input<string>('');
  readonly today = input<string>('');
  readonly selected = input<string | null>(null);
  /** The workspace's time zone. A person working from another country still reads the hours the desk keeps. */
  readonly zone = input<string>('');
  /** 0 for Sunday, 1 for Monday, 6 for Saturday. A workspace's week does not start on the same day everywhere. */
  readonly weekStart = input<number>(1);

  readonly picked = output<string>();
  readonly monthChange = output<string>();

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  private readonly locale = computed(() => {
    const code = this.language.current();
    // Latin digits on the Arabic calendar: the dates sit beside prices and counts the rest of the app prints in
    // Latin numerals, and a grid that switches numeral systems between two columns reads as a defect.
    return code === 'ar' ? 'ar-EG-u-nu-latn' : code;
  });

  private readonly byDate = computed(() => new Map(this.days().map(day => [day.date, day.appointments])));

  readonly busyDays = computed(() => this.days().filter(day => day.appointments.length > 0));

  private readonly first = computed(() => {
    const [year, month] = this.anchor().split('-').map(Number);
    return new Date(year || new Date().getFullYear(), (month || 1) - 1, 1);
  });

  readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(this.locale(), { month: 'long', year: 'numeric' }).format(this.first()));

  readonly weekdayLabels = computed(() => {
    const formatter = new Intl.DateTimeFormat(this.locale(), { weekday: 'short' });
    const start = this.weekStart();
    // 1 January 2024 was a Monday, which makes a stable reference week for the header.
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const offset = (index + start - 1 + 7) % 7;
      return formatter.format(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset));
    });
  });

  readonly cells = computed<CalendarCell[]>(() => {
    const first = this.first();
    const leading = (first.getDay() - this.weekStart() + 7) % 7;
    const inMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const total = Math.ceil((leading + inMonth) / 7) * 7;
    const today = this.today();

    return Array.from({ length: total }, (_, index) => {
      const offset = index - leading;
      const date = new Date(first.getFullYear(), first.getMonth(), 1 + offset);
      const iso = this.iso(date);
      const inside = offset >= 0 && offset < inMonth;
      return {
        date: inside ? iso : '',
        day: inside ? date.getDate() : 0,
        inMonth: inside,
        isToday: inside && iso === today,
        appointments: inside ? this.byDate().get(iso) ?? [] : []
      };
    });
  });

  time(iso: string): string {
    return new Intl.DateTimeFormat(this.locale(), { hour: '2-digit', minute: '2-digit', timeZone: this.zone() || undefined })
      .format(new Date(iso));
  }

  dayLabel(date: string): string {
    const [year, month, day] = date.split('-').map(Number);
    return new Intl.DateTimeFormat(this.locale(), { weekday: 'long', day: 'numeric', month: 'long' })
      .format(new Date(year, month - 1, day));
  }

  cellLabel(cell: CalendarCell): string {
    return `${this.dayLabel(cell.date)} · ${cell.appointments.length}`;
  }

  step(months: number): void {
    const first = this.first();
    const next = new Date(first.getFullYear(), first.getMonth() + months, 1);
    this.monthChange.emit(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }

  /** The local calendar date. `toISOString` would answer in UTC and move the day for anyone east of Greenwich. */
  private iso(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
