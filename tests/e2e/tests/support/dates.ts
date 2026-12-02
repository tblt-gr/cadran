/** The ledger runs on Paris time: a UTC date is the day before between 00:00 and 02:00 there. */
export function parisToday(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
}

/** The `YYYY-MM` of the Paris month `count` months before the current one. */
export function parisMonthsAgo(count: number): string {
  const [year, month] = parisToday().split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1 - count, 1)).toISOString().slice(0, 7);
}
