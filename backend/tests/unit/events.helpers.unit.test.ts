import { ValidationError } from '../../src/errors/AppError';
import {
  computeEventLiveStatus,
  getIstDayBoundsUtc,
  mapEventToDto,
  resolveAndValidateEventSchedule,
  sortEventsByLivePriority,
} from '../../src/modules/events/events.helpers';
import { hasEventReadVisibility } from '../../src/modules/events/events.scope';
import type { EventRawRecord, EventVisibilityFilter } from '../../src/modules/events/events.types';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';

function makeRawEvent(overrides: Partial<EventRawRecord> = {}): EventRawRecord {
  return {
    id: 'evt-1',
    title: 'Annual Tech Symposium',
    description: 'Keynotes and workshops',
    category: 'ACADEMIC',
    venue: 'Main Auditorium',
    organizingDepartmentId: 'dept-a',
    organizingDepartmentName: 'CSE',
    startsAt: new Date('2026-12-14T04:00:00.000Z'), // 09:30 IST
    endsAt: new Date('2026-12-14T11:00:00.000Z'), // 16:30 IST
    isAllDay: false,
    isMultiDay: false,
    registrationUrl: null,
    workflowStatus: 'PUBLISHED',
    statusReason: null,
    publishedAt: new Date('2026-12-13T10:00:00.000Z'),
    publishedByUserId: 'admin-1',
    visibility: 'DEPARTMENT',
    targetDepartmentId: 'dept-a',
    targetDepartmentName: 'CSE',
    targetClassIds: [],
    targetClassDepartmentIds: [],
    posterFileId: null,
    posterFile: null,
    attachments: [],
    createdByUserId: 'creator-1',
    createdByName: 'Dr. Meera',
    reviewedByUserId: null,
    reviewedAt: null,
    version: 1,
    deletedAt: null,
    createdAt: new Date('2026-12-13T09:00:00.000Z'),
    updatedAt: new Date('2026-12-13T10:00:00.000Z'),
    ...overrides,
  };
}

describe('Campus Events Helpers, IST Boundaries & Visibility (Unit)', () => {
  it('computes exact Asia/Kolkata half-open day bounds regardless of device timezone', () => {
    const bounds = getIstDayBoundsUtc('2026-12-14');
    expect(bounds.dateStr).toBe('2026-12-14');
    expect(bounds.startUtc.toISOString()).toBe('2026-12-13T18:30:00.000Z');
    expect(bounds.endExclusiveUtc.toISOString()).toBe('2026-12-14T18:30:00.000Z');
  });

  it('validates schedule dates, half-open all-day bounds, multi-day spans, and end <= start rejection', () => {
    expect(() =>
      resolveAndValidateEventSchedule({
        startDate: '2026-02-30',
        startTime: '09:00',
        endTime: '10:00',
      })
    ).toThrow(ValidationError);

    expect(() =>
      resolveAndValidateEventSchedule({
        startDate: '2026-12-14',
        startTime: '14:00',
        endTime: '14:00',
      })
    ).toThrow(ValidationError);

    const singleAllDay = resolveAndValidateEventSchedule({
      startDate: '2026-12-14',
      isAllDay: true,
    });
    expect(singleAllDay.isAllDay).toBe(true);
    expect(singleAllDay.isMultiDay).toBe(false);
    expect(singleAllDay.startsAt.toISOString()).toBe('2026-12-13T18:30:00.000Z');
    expect(singleAllDay.endsAt.toISOString()).toBe('2026-12-14T18:30:00.000Z');

    const multiDay = resolveAndValidateEventSchedule({
      startDate: '2026-12-14',
      endDate: '2026-12-16',
      startTime: '09:30',
      endTime: '16:30',
      isAllDay: false,
    });
    expect(multiDay.isMultiDay).toBe(true);
  });

  it('evaluates half-open live statuses [startsAt, endsAt) and sorts Today priority cleanly', () => {
    const start = new Date('2026-12-14T04:00:00.000Z');
    const end = new Date('2026-12-14T06:00:00.000Z');

    expect(computeEventLiveStatus('PUBLISHED', start, end, new Date('2026-12-14T03:59:59.999Z'))).toBe(
      'UPCOMING'
    );
    expect(computeEventLiveStatus('PUBLISHED', start, end, start)).toBe('HAPPENING_NOW');
    expect(computeEventLiveStatus('PUBLISHED', start, end, end)).toBe('COMPLETED');
    expect(computeEventLiveStatus('CANCELLED', start, end, start)).toBe('CANCELLED');
    expect(computeEventLiveStatus('POSTPONED', start, end, start)).toBe('POSTPONED');

    const now = new Date('2026-12-14T05:00:00.000Z');
    const done = mapEventToDto(
      makeRawEvent({ id: 'done', endsAt: new Date('2026-12-14T04:30:00.000Z') }),
      now
    );
    const live = mapEventToDto(makeRawEvent({ id: 'live', startsAt: start, endsAt: end }), now);
    const upc = mapEventToDto(
      makeRawEvent({
        id: 'upc',
        startsAt: new Date('2026-12-14T07:00:00.000Z'),
        endsAt: new Date('2026-12-14T08:00:00.000Z'),
      }),
      now
    );
    expect(sortEventsByLivePriority([done, upc, live]).map((e) => e.id)).toEqual([
      'live',
      'upc',
      'done',
    ]);
  });

  it('enforces unpublished and scoped read visibility strictly per role', () => {
    const stuActor: AuthenticatedUser = {
      id: 'stu-1',
      email: 's@campus.edu',
      fullName: 'Stu',
      tokenVersion: 0,
      mustRotatePassword: false,
      isActive: true,
      roles: ['STUDENT'],
      permissions: ['event:read'],
      assignments: [],
    };
    const ctx: EventVisibilityFilter = {
      viewerUserId: 'stu-1',
      isCampusAdmin: false,
      isDepartmentAdmin: false,
      hodDepartmentIds: [],
      studentClassId: 'cls-a',
      studentDepartmentId: 'dept-a',
      facultyPublishedClassIds: [],
      facultyDepartmentIds: [],
    };

    expect(
      hasEventReadVisibility(stuActor, makeRawEvent({ workflowStatus: 'DRAFT' }), ctx)
    ).toBe(false);
    expect(
      hasEventReadVisibility(stuActor, makeRawEvent({ workflowStatus: 'PENDING_APPROVAL' }), ctx)
    ).toBe(false);
    expect(
      hasEventReadVisibility(stuActor, makeRawEvent({ targetDepartmentId: 'dept-b' }), ctx)
    ).toBe(false);
    expect(hasEventReadVisibility(stuActor, makeRawEvent(), ctx)).toBe(true);
    expect(
      hasEventReadVisibility(
        stuActor,
        makeRawEvent({ visibility: 'CLASS', targetDepartmentId: null, targetClassIds: ['cls-b'] }),
        ctx
      )
    ).toBe(false);
    expect(
      hasEventReadVisibility(
        stuActor,
        makeRawEvent({ visibility: 'CLASS', targetDepartmentId: null, targetClassIds: ['cls-a'] }),
        ctx
      )
    ).toBe(true);
  });
});
