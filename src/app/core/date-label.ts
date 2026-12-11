import { Injectable, inject } from '@angular/core';
import { LanguageService } from './language.service';

/**
 * A date as a person reads it, in their language.
 *
 * The API sends dates as the ISO value it stores - `2025-11-01` - and printing that straight puts a database field on
 * a page a buyer opens, in the middle of Arabic labels. The words around a date are the page's language, so the date
 * has to be too: the month name and the digits come from the same language the rest of the page is in.
 *
 * A date-only value is read as the day it names, not as an instant: formatting it in the reader's timezone would move
 * it a day back for anyone west of UTC, so it is read and formatted as UTC.
 */
@Injectable({ providedIn: 'root' })
export class DateLabels {
  private readonly language = inject(LanguageService);

  /**
   * A day, written the way the language writes a date: "1 November 2025" / "1 نوفمبر 2025". The day is kept because the
   * record keeps it: a completion date is stored as a date, not a month, and a project delivered on the fifteenth would
   * lose that fact if the page printed only the month.
   */
  day(value: string | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    try {
      return new Intl.DateTimeFormat(this.language.current() || 'en',
        { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
    } catch {
      return value;
    }
  }
}
