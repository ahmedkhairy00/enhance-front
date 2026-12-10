/**
 * The date arithmetic a calendar screen needs, kept in one place so the team calendar and a broker's own desk cannot
 * disagree about which days a month shows.
 *
 * Everything here works in the browser's local calendar and prints yyyy-mm-dd by hand. `toISOString` answers in UTC,
 * which moves the day for anyone east of Greenwich: a Cairo evening would be filed under the day before.
 */

/** yyyy-mm for the month a date falls in. */
export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** The local calendar date as yyyy-mm-dd. */
export function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * The days a month grid draws, leading and trailing days included, so the first row of the month is never empty
 * because the 1st landed mid-week. `weekStart` is 0 for Sunday, 1 for Monday, 6 for Saturday.
 */
export function gridRange(month: string, weekStart: number): { from: string; to: string } {
  const [year, index] = month.split('-').map(Number);
  const first = new Date(year, index - 1, 1);
  const leading = (first.getDay() - weekStart + 7) % 7;
  const inMonth = new Date(year, index, 0).getDate();
  const weeks = Math.ceil((leading + inMonth) / 7);
  return {
    from: iso(new Date(year, index - 1, 1 - leading)),
    to: iso(new Date(year, index - 1, 1 - leading + weeks * 7 - 1))
  };
}
