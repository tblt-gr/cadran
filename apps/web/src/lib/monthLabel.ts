/**
 * The one place a month name is formatted. Every date is read at midday UTC, so the viewer's
 * timezone can never shift it into a neighbouring month. A month is a `YYYY-MM` key.
 */
type MonthFormat = Pick<Intl.DateTimeFormatOptions, 'month' | 'year'>;

function format(date: Date, locale: string, options: MonthFormat): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
}

function formatKey(month: string, locale: string, options: MonthFormat): string {
  return format(new Date(`${month}-01T12:00:00Z`), locale, options);
}

export function capitalize(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** The month name alone, as the locale writes it in running text (`septembre`). */
export function monthName(month: string, locale: string): string {
  return formatKey(month, locale, { month: 'long' });
}

/** The name of month 1 to 12, as the locale writes it in running text. */
export function monthNumberName(number: number, locale: string): string {
  // Any year will do: only the month name is read.
  return format(new Date(Date.UTC(2020, number - 1, 1, 12)), locale, { month: 'long' });
}

/** Month label with year (`Septembre 2026`), capitalised like the Budget month tabs. */
export function formatMonthLabel(month: string, locale: string): string {
  return capitalize(monthYearLabel(month, locale), locale);
}

/** Month and year for running text (`septembre 2026`). */
export function monthYearLabel(month: string, locale: string): string {
  return formatKey(month, locale, { month: 'long', year: 'numeric' });
}

/** The abbreviated month name (`nov.`). */
export function shortMonthName(month: string, locale: string): string {
  return formatKey(month, locale, { month: 'short' });
}

/** The abbreviated month with its year (`nov. 2026`). */
export function shortMonthYearLabel(month: string, locale: string): string {
  return formatKey(month, locale, { month: 'short', year: 'numeric' });
}

/** A January is told by its year, any other month by its name and year (`2026`, `Septembre 2026`). */
export function axisTickLabel(month: string, locale: string): string {
  return month.endsWith('-01') ? month.slice(0, 4) : formatMonthLabel(month, locale);
}
