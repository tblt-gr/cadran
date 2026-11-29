import { describe, expect, it } from 'vitest';
import { isUpcomingDay, workspaceDayOf, workspaceToday } from './workspaceTime';

describe('workspaceTime', () => {
  it('resolves the workspace-local day across a UTC month boundary', () => {
    expect(workspaceToday(new Date('2026-03-31T22:30:00Z'), 'Pacific/Auckland')).toBe('2026-04-01');
  });

  it('resolves the day in the given workspace timezone', () => {
    const now = new Date('2026-03-31T20:00:00Z');
    expect(workspaceToday(now, 'Europe/Paris')).toBe('2026-03-31');
    expect(workspaceToday(now, 'Pacific/Auckland')).toBe('2026-04-01');
  });

  it.each([
    ['Pacific/Auckland', '2026-11-25'],
    ['America/Los_Angeles', '2026-11-24'],
  ])('gives the day and the day of an instant in %s', (zone, day) => {
    const instant = '2026-11-24T23:30:00Z';

    expect(workspaceToday(new Date(instant), zone)).toBe(day);
    expect(workspaceDayOf(instant, zone)).toBe(day);
  });

  it('changes day at midnight on both sides of the date line', () => {
    expect(workspaceDayOf('2026-12-31T09:59:59Z', 'Pacific/Kiritimati')).toBe('2026-12-31');
    expect(workspaceDayOf('2026-12-31T10:00:00Z', 'Pacific/Kiritimati')).toBe('2027-01-01');
    expect(workspaceDayOf('2027-01-01T10:59:59Z', 'Pacific/Pago_Pago')).toBe('2026-12-31');
    expect(workspaceDayOf('2027-01-01T11:00:00Z', 'Pacific/Pago_Pago')).toBe('2027-01-01');
  });

  it('plans only days after today and up to the end of the current month', () => {
    expect(isUpcomingDay('2026-11-10', '2026-11-10')).toBe(false);
    expect(isUpcomingDay('2026-11-11', '2026-11-10')).toBe(true);
    expect(isUpcomingDay('2026-11-30', '2026-11-10')).toBe(true);
    expect(isUpcomingDay('2026-12-01', '2026-11-10')).toBe(false);
  });
});
