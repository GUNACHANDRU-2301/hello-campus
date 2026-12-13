import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';
import type { CalendarRepository } from '../../src/modules/calendar/calendar.repository';
import { createCalendarService } from '../../src/modules/calendar/calendar.service';

function actor(role: string): AuthenticatedUser {
  return {
    id: 'faculty-user',
    email: 'faculty@campus.test',
    fullName: 'Faculty',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [role],
    permissions: ['calendar:read'],
    assignments: [],
  };
}

describe('Faculty calendar day-order resolution', () => {
  it('resolves using faculty departments in primary-first order before campus fallback', async () => {
    const resolveForDate = jest.fn((_date: string, scope?: string | readonly string[]) =>
      Promise.resolve({
        id: 'dept-calendar',
        date: '2026-12-12',
        scopeKey: Array.isArray(scope) ? scope[0]! : 'CAMPUS',
        departmentId: 'dept-a',
        dayOrder: 3,
        isHoliday: false,
        holidayReason: null,
      })
    );
    const repo = {
      resolveForDate,
      findFacultyDepartmentIds: jest.fn(() => Promise.resolve(['dept-a', 'dept-b'])),
    } as unknown as CalendarRepository;

    await expect(
      createCalendarService(repo).getToday(actor('FACULTY'), '2026-12-12')
    ).resolves.toMatchObject({ scopeKey: 'dept-a', dayOrder: 3 });
    expect(resolveForDate).toHaveBeenCalledWith('2026-12-12', ['dept-a', 'dept-b']);
  });

  it('uses the campus calendar when the faculty has no department overrides', async () => {
    const resolveForDate = jest.fn(() =>
      Promise.resolve({
        id: 'campus-calendar',
        date: '2026-12-12',
        scopeKey: 'CAMPUS',
        departmentId: null,
        dayOrder: 2,
        isHoliday: false,
        holidayReason: null,
      })
    );
    const repo = {
      resolveForDate,
      findFacultyDepartmentIds: jest.fn(() => Promise.resolve([])),
    } as unknown as CalendarRepository;

    await expect(
      createCalendarService(repo).getToday(actor('FACULTY'), '2026-12-12')
    ).resolves.toMatchObject({ scopeKey: 'CAMPUS', dayOrder: 2 });
    expect(resolveForDate).toHaveBeenCalledWith('2026-12-12', []);
  });
});
