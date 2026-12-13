import {
  assertCanModifyAnnouncement,
  computeAnnouncementPatchDiff,
  resolveAndValidateEventFields,
} from '../../src/modules/announcements/announcements.helpers';
import { hasAnnouncementReadVisibility } from '../../src/modules/announcements/announcements.scope';
import type { AnnouncementRawRecord } from '../../src/modules/announcements/announcements.types';
import type { AuthenticatedUser } from '../../src/modules/auth/auth.types';

const now = new Date('2026-12-03T12:00:00.000Z');
const earlier = new Date('2026-12-03T10:00:00.000Z');
const later = new Date('2026-12-04T10:00:00.000Z');

function makeUser(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'user@campus.edu',
    fullName: 'User',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: ['FACULTY'],
    permissions: ['announcement:read', 'announcement:write_class'],
    assignments: [],
    ...overrides,
  };
}

function makeRecord(overrides: Partial<AnnouncementRawRecord> = {}): AnnouncementRawRecord {
  return {
    id: 'ann-1',
    title: 'Lab Rescheduled',
    body: 'DBMS lab moves to Room 204.',
    category: 'ACADEMIC',
    priority: 'NORMAL',
    audience: 'CLASS',
    targetClassId: 'cls-a',
    targetClassIds: [],
    targetDepartmentId: null,
    targetClassDepartmentId: 'dept-a',
    targetClassDepartmentIds: [],
    isPinned: false,
    publishedAt: earlier,
    editedAt: null,
    deletedAt: null,
    deletedByUserId: null,
    eventTitle: 'Hackathon Kickoff',
    registrationUrl: 'https://events.campus.edu/register',
    registrationDeadline: new Date('2026-12-10T10:00:00.000Z'),
    eventStart: new Date('2026-12-12T09:00:00.000Z'),
    eventEnd: new Date('2026-12-12T17:00:00.000Z'),
    venue: 'Main Auditorium',
    authorUserId: 'fac-1',
    authorFacultyId: 'fac-prof-1',
    authorName: 'Prof. Sharma',
    isReadByCaller: false,
    images: [],
    attachments: [],
    ...overrides,
  };
}

describe('announcements helpers & visibility unit tests', () => {
  it('validates event fields, registration deadline dependency, and start/end ordering', () => {
    const valid = resolveAndValidateEventFields({
      eventTitle: 'Tech Talk',
      registrationUrl: 'https://campus.edu/rsvp',
      registrationDeadlineIso: '2026-12-10T10:00:00.000Z',
      eventStartIso: '2026-12-11T09:00:00.000Z',
      eventEndIso: '2026-12-11T11:00:00.000Z',
      venue: 'Auditorium',
    });
    expect(valid.eventTitle).toBe('Tech Talk');
    expect(valid.registrationUrl).toBe('https://campus.edu/rsvp');

    expect(() =>
      resolveAndValidateEventFields({ registrationDeadlineIso: '2026-12-10T10:00:00.000Z' })
    ).toThrow(/https:\/\//i);
    expect(() =>
      resolveAndValidateEventFields({ registrationUrl: 'http://campus.edu/rsvp' })
    ).toThrow(/https/i);
    expect(() =>
      resolveAndValidateEventFields({ eventEndIso: '2026-12-11T11:00:00.000Z' })
    ).toThrow(/eventStartIso/i);
    expect(() =>
      resolveAndValidateEventFields({
        eventStartIso: '2026-12-11T11:00:00.000Z',
        eventEndIso: '2026-12-11T11:00:00.000Z',
      })
    ).toThrow(/later than/i);
  });

  it('computes patch diffs without triggering editedAt on identical no-op updates', () => {
    const existing = makeRecord();
    const noOp = computeAnnouncementPatchDiff(existing, {
      title: existing.title,
      body: existing.body,
      category: 'academic',
      priority: 'normal',
      isPinned: false,
      eventTitle: existing.eventTitle,
      registrationUrl: existing.registrationUrl,
      registrationDeadlineIso: existing.registrationDeadline!.toISOString(),
      eventStartIso: existing.eventStart!.toISOString(),
      eventEndIso: existing.eventEnd!.toISOString(),
      venue: existing.venue,
    });
    expect(noOp.changedFields).toEqual([]);
    expect(noOp.data).toEqual({});

    const real = computeAnnouncementPatchDiff(existing, {
      title: 'Updated Lab Room',
      isPinned: true,
    });
    expect(real.changedFields).toEqual(['title', 'isPinned']);
    expect(real.data).toEqual({ title: 'Updated Lab Room', isPinned: true });

    expect(() =>
      computeAnnouncementPatchDiff(existing, { eventEndIso: '2026-12-12T08:00:00.000Z' })
    ).toThrow(/later than/i);
  });

  it('enforces edit/delete authorization per author, HOD department scope, and Campus Admin', () => {
    const classAnn = makeRecord({ authorUserId: 'fac-1', targetClassDepartmentId: 'dept-a' });
    const allAnn = makeRecord({
      audience: 'ALL',
      targetClassId: null,
      targetClassDepartmentId: null,
      authorUserId: 'admin-1',
    });

    const facAuthor = makeUser({ id: 'fac-1', roles: ['FACULTY'] });
    const facOther = makeUser({ id: 'fac-2', roles: ['FACULTY'] });
    const hodA = makeUser({
      id: 'hod-a',
      roles: ['DEPARTMENT_ADMIN'],
      assignments: [
        {
          roleCode: 'DEPARTMENT_ADMIN',
          displayName: 'HOD',
          scopeType: 'DEPARTMENT',
          scopeId: 'dept-a',
          isWebOnly: true,
        },
      ],
    });
    const hodB = makeUser({
      id: 'hod-b',
      roles: ['DEPARTMENT_ADMIN'],
      assignments: [
        {
          roleCode: 'DEPARTMENT_ADMIN',
          displayName: 'HOD',
          scopeType: 'DEPARTMENT',
          scopeId: 'dept-b',
          isWebOnly: true,
        },
      ],
    });
    const superAdmin = makeUser({ id: 'sa-1', roles: ['SUPER_ADMIN'] });

    expect(() => assertCanModifyAnnouncement(facAuthor, classAnn)).not.toThrow();
    expect(() => assertCanModifyAnnouncement(facOther, classAnn)).toThrow(/not authorized/i);
    expect(() => assertCanModifyAnnouncement(hodA, classAnn)).not.toThrow();
    expect(() => assertCanModifyAnnouncement(hodB, classAnn)).toThrow(/own department/i);
    expect(() => assertCanModifyAnnouncement(hodA, allAnn)).toThrow(/own department/i);
    expect(() => assertCanModifyAnnouncement(superAdmin, allAnn)).not.toThrow();
  });

  it('enforces read visibility for soft-deleted, unpublished, student, faculty, HOD, and admins', () => {
    const stu = makeUser({ id: 'stu-1', roles: ['STUDENT'] });
    const sa = makeUser({ id: 'sa-1', roles: ['SUPER_ADMIN'] });
    const baseCtx = {
      viewerUserId: 'stu-1',
      isCampusAdmin: false,
      isDepartmentAdmin: false,
      hodDepartmentIds: [],
      studentClassId: 'cls-a',
      studentDepartmentId: 'dept-a',
      facultyPublishedClassIds: [],
      facultyDepartmentIds: [],
      now,
    };

    const deleted = makeRecord({ deletedAt: earlier });
    expect(hasAnnouncementReadVisibility(sa, deleted, { ...baseCtx, isCampusAdmin: true })).toBe(
      false
    );

    const unpublished = makeRecord({ publishedAt: later, authorUserId: 'fac-1' });
    expect(hasAnnouncementReadVisibility(stu, unpublished, baseCtx)).toBe(false);
    expect(
      hasAnnouncementReadVisibility(sa, unpublished, {
        ...baseCtx,
        viewerUserId: 'sa-1',
        isCampusAdmin: true,
      })
    ).toBe(true);

    const foreignDept = makeRecord({
      audience: 'DEPARTMENT',
      targetClassId: null,
      targetDepartmentId: 'dept-b',
    });
    expect(hasAnnouncementReadVisibility(stu, foreignDept, baseCtx)).toBe(false);

    const ownDept = makeRecord({
      audience: 'DEPARTMENT',
      targetClassId: null,
      targetDepartmentId: 'dept-a',
    });
    expect(hasAnnouncementReadVisibility(stu, ownDept, baseCtx)).toBe(true);
  });
});
