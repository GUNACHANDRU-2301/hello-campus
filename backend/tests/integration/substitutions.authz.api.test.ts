import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { createApp } from '../../src/app';
import { signAccessToken } from '../../src/lib/jwt';
import { toUtcDate } from '../../src/modules/attendance/attendance.helpers';
import type { AttendanceRepository } from '../../src/modules/attendance/attendance.repository';
import type { SubstitutionsRepository } from '../../src/modules/substitutions/substitutions.repository';
import type { SubstitutionRecord } from '../../src/modules/substitutions/substitutions.types';
import type { TimetablesRepository } from '../../src/modules/timetables/timetables.repository';
import { buildSubstitutionsAuthzFixture } from './substitutions.authz.fixture';
import { TEST_ENV } from './testFixtures';

function bearer(userId: string, roles: string[]) {
  return `Bearer ${signAccessToken({ userId, tokenVersion: 0, roles }, TEST_ENV)}`;
}

describe('Substitutions API, Cross-Dept HOD Scope, Attendance & Timetable Integration', () => {
  it('enforces HOD/Admin creation & cancel scope, clash checks, substitute marking & original lockout, and timetables/me overlay', async () => {
    const f = buildSubstitutionsAuthzFixture();
    const todayStr = new Date().toISOString().slice(0, 10);
    const records: SubstitutionRecord[] = [];
    const submittedSessions = new Map<string, { facultyId: string; editableUntil: Date; records: { studentId: string; status: 'PRESENT' }[] }>();

    const substitutionsRepo: SubstitutionsRepository = {
      findSlotWithContext: (id) => Promise.resolve(id === f.slotAId ? f.slotA : id === f.slotBusyId ? f.slotBusy : null),
      findSubstituteCandidate: (fid) => Promise.resolve(f.candidates.get(fid) ?? null),
      resolveCalendarDayForDate: () => Promise.resolve({ dayOrder: 1, isHoliday: false }),
      hasAttendanceSessionForSlotOnDate: (sid) => Promise.resolve(submittedSessions.has(sid)),
      findSlotSubstitutionStatus: (sid, d) =>
        Promise.resolve(records.find((r) => r.timetableSlotId === sid && r.date === d.toISOString().slice(0, 10))?.status ?? null),
      findFacultyConflictWindowsOnDate: (fid, dayOrder) =>
        Promise.resolve(
          fid === f.facBusyProfId && dayOrder === 1
            ? [{ source: 'timetable', slotId: f.slotBusyId, classCode: 'CS-B', dayOrder: 1, periodNumber: 1, periodSpan: 2, facultyInitials: 'FB' }]
            : []
        ),
      listSubstitutions: (filter) =>
        Promise.resolve(
          records.filter((r) => (!filter.departmentIds || filter.departmentIds.includes(r.departmentId)) && (!filter.status || r.status === filter.status))
        ),
      findSubstitutionById: (id) => Promise.resolve(records.find((r) => r.id === id) ?? null),
      createInTransaction: (input) => {
        const sub: SubstitutionRecord = {
          id: randomUUID(),
          timetableSlotId: input.timetableSlotId,
          date: input.dateStr,
          classId: input.classId,
          classCode: input.classCode,
          departmentId: f.deptA,
          dayOrder: 1,
          periodNumber: 1,
          periodSpan: 1,
          courseTitle: input.courseTitle,
          room: 'R101',
          originalFacultyId: input.originalFacultyId,
          originalFacultyInitials: 'FO',
          originalFacultyName: 'Orig Faculty',
          substituteFacultyId: input.substituteFacultyId,
          substituteFacultyInitials: 'FS',
          substituteFacultyName: 'Sub Faculty',
          reason: input.reason,
          createdBy: input.actorUserId,
          status: 'ACTIVE',
          cancelledAtIso: null,
          createdAtIso: new Date().toISOString(),
        };
        const idx = records.findIndex((r) => r.timetableSlotId === sub.timetableSlotId && r.date === sub.date);
        if (idx >= 0) records[idx] = sub;
        else records.push(sub);
        return Promise.resolve(sub);
      },
      cancelInTransaction: (opts) => {
        const idx = records.findIndex((r) => r.id === opts.substitutionId);
        records[idx] = { ...records[idx]!, status: 'CANCELLED', cancelledAtIso: opts.cancelledAt.toISOString() };
        return Promise.resolve(records[idx]);
      },
    };

    const activeForDate = (d: Date) => records.filter((r) => r.date === d.toISOString().slice(0, 10) && r.status === 'ACTIVE');
    const attendanceRepo: Partial<AttendanceRepository> = {
      findFacultyProfileByUserId: (uid) => Promise.resolve(f.profByUser.get(uid) ? { id: f.profByUser.get(uid)! } : null),
      listFacultyPublishedSlots: (fid) => Promise.resolve(fid === f.facOrigProfId ? [f.attSlotA] : []),
      listActiveSubstitutionsForFacultyOnDate: (fid, d) =>
        Promise.resolve(
          activeForDate(d)
            .filter((r) => r.originalFacultyId === fid || r.substituteFacultyId === fid)
            .map((r) => ({ id: r.id, timetableSlotId: r.timetableSlotId, originalFacultyId: r.originalFacultyId, originalFacultyName: r.originalFacultyName, substituteFacultyId: r.substituteFacultyId, substituteFacultyName: r.substituteFacultyName }))
        ),
      listSubstitutePublishedSlotsForFacultyOnDate: (fid, d) =>
        Promise.resolve(activeForDate(d).some((r) => r.substituteFacultyId === fid && r.timetableSlotId === f.slotAId) ? [f.attSlotA] : []),
      findActiveSubstitutionForSlotOnDate: (sid, d) => {
        const r = activeForDate(d).find((x) => x.timetableSlotId === sid);
        return Promise.resolve(r ? { id: r.id, timetableSlotId: r.timetableSlotId, originalFacultyId: r.originalFacultyId, originalFacultyName: r.originalFacultyName, substituteFacultyId: r.substituteFacultyId, substituteFacultyName: r.substituteFacultyName } : null);
      },
      resolveCalendarDayForDate: () => Promise.resolve({ dayOrder: 1, isHoliday: false }),
      listSessionsForSlotsOnDate: (ids) =>
        Promise.resolve(
          ids.flatMap((id) => {
            const s = submittedSessions.get(id);
            return s ? [{ id: 'sess-1', timetableSlotId: id, editableUntil: s.editableUntil }] : [];
          })
        ),
      findSlotWithContext: (sid) => Promise.resolve(sid === f.slotAId ? f.attSlotA : null),
      listClassStudents: () => Promise.resolve([{ studentId: f.stuProfileId, rollNumber: '01', fullName: 'Student One' }]),
      findSessionBySlotAndDate: (sid) => {
        const s = submittedSessions.get(sid);
        return Promise.resolve(s ? { id: 'sess-1', facultyId: s.facultyId, editableUntil: s.editableUntil, submittedAt: new Date(), records: s.records } : null);
      },
      saveSessionInTransaction: (input) => {
        submittedSessions.set(input.slotId, { facultyId: input.facultyId, editableUntil: input.editableUntil, records: [{ studentId: f.stuProfileId, status: 'PRESENT' }] });
        return Promise.resolve({ sessionId: 'sess-1', submittedAtIso: new Date().toISOString(), editableUntilIso: input.editableUntil.toISOString(), recordCount: 1 });
      },
    };

    const timetablesRepo: Partial<TimetablesRepository> = {
      findStudentClassId: () => Promise.resolve(f.clsA),
      getConfig: () => Promise.resolve(f.ttConfig),
      getPublishedByClass: () => Promise.resolve(f.baseTimetable),
      listClassSubstitutionsOnDate: (cid, d) =>
        Promise.resolve(
          activeForDate(d)
            .filter((r) => r.classId === cid)
            .map((r) => ({ timetableSlotId: r.timetableSlotId, originalFacultyName: r.originalFacultyName, substituteFaculty: { facultyId: r.substituteFacultyId, initials: 'FS', fullName: r.substituteFacultyName } }))
        ),
    };

    const app = createApp({
      env: TEST_ENV,
      authRepo: f.authRepo,
      substitutionsRepo,
      attendanceRepo: attendanceRepo as AttendanceRepository,
      timetablesRepo: timetablesRepo as TimetablesRepository,
    });

    const tokHodA = bearer(f.hodAUser, ['DEPARTMENT_ADMIN']);
    const tokHodB = bearer(f.hodBUser, ['DEPARTMENT_ADMIN']);
    const tokOrig = bearer(f.facOrigUser, ['FACULTY']);
    const tokSub = bearer(f.facSubUser, ['FACULTY']);
    const tokIdle = bearer(f.facIdleUser, ['FACULTY']);
    const tokStu = bearer(f.stuUser, ['STUDENT']);

    // Faculty cannot create; Cross-dept HOD cannot create; Clash rejected (409); Same faculty rejected (400)
    await request(app).post('/api/v1/substitutions').set('Authorization', tokOrig).send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facSubProfId }).expect(403);
    await request(app).post('/api/v1/substitutions').set('Authorization', tokHodB).send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facSubProfId }).expect(403);
    await request(app).post('/api/v1/substitutions').set('Authorization', tokHodA).send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facBusyProfId }).expect(409);
    await request(app).post('/api/v1/substitutions').set('Authorization', tokHodA).send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facOrigProfId }).expect(400);

    // HOD A creates valid substitution -> 201; HOD B cannot list or cancel it (403)
    const createRes = await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', tokHodA)
      .send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facSubProfId, reason: 'Workshop' })
      .expect(201);
    const subId = (createRes.body as { substitution: SubstitutionRecord }).substitution.id;
    // Duplicate active substitution -> 409; HOD B cannot cancel (403)
    await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', tokHodA)
      .send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facIdleProfId })
      .expect(409);
    await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', tokHodB).expect(403);

    // Valid cancelled substitution reactivation before attendance -> 200 cancel, then 201 reactivate
    await request(app).delete(`/api/v1/substitutions/${subId}`).set('Authorization', tokHodA).expect(200);
    const reactivatedRes = await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', tokHodA)
      .send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facSubProfId, reason: 'Workshop resumed' })
      .expect(201);
    const activeSubId = (reactivatedRes.body as { substitution: SubstitutionRecord }).substitution.id;

    // Substitute sees substitute=true in today-sessions and roster, and can mark; Original sees substituted=true & gets 403 on submit; Non-substitute gets 403
    const subToday = await request(app).get(`/api/v1/attendance/today-sessions?date=${todayStr}`).set('Authorization', tokSub).expect(200);
    expect((subToday.body as { sessions: { substitute: boolean; isEditable: boolean }[] }).sessions[0]).toMatchObject({ substitute: true, isEditable: true });
    const origToday = await request(app).get(`/api/v1/attendance/today-sessions?date=${todayStr}`).set('Authorization', tokOrig).expect(200);
    expect((origToday.body as { sessions: { substituted: boolean; isEditable: boolean }[] }).sessions[0]).toMatchObject({ substituted: true, isEditable: false });

    await request(app).get(`/api/v1/attendance/slots/${f.slotAId}/roster?date=${todayStr}`).set('Authorization', tokIdle).expect(403);
    const origRoster = await request(app).get(`/api/v1/attendance/slots/${f.slotAId}/roster?date=${todayStr}`).set('Authorization', tokOrig).expect(200);
    expect((origRoster.body as { substituted: boolean; isEditable: boolean })).toMatchObject({ substituted: true, isEditable: false });

    const payload = { date: todayStr, records: [{ studentId: f.stuProfileId, status: 'present' }] };
    await request(app).post(`/api/v1/attendance/slots/${f.slotAId}/submit`).set('Authorization', tokOrig).send(payload).expect(403);
    await request(app).post(`/api/v1/attendance/slots/${f.slotAId}/submit`).set('Authorization', tokIdle).send(payload).expect(403);
    await request(app).post(`/api/v1/attendance/slots/${f.slotAId}/submit`).set('Authorization', tokSub).send(payload).expect(200);

    // After attendance exists: both cancellation and substitution creation/reassignment fail with 409
    await request(app).delete(`/api/v1/substitutions/${activeSubId}`).set('Authorization', tokHodA).expect(409);
    await request(app)
      .post('/api/v1/substitutions')
      .set('Authorization', tokHodA)
      .send({ timetableSlotId: f.slotAId, date: todayStr, substituteFacultyId: f.facIdleProfId })
      .expect(409);

    // Student timetables/me returns substitute for todayStr without altering base
    const stuTt = await request(app).get(`/api/v1/timetables/me?date=${todayStr}`).set('Authorization', tokStu).expect(200);
    const slot0 = (stuTt.body as { timetable: { slots: { substitute?: boolean; faculty: { fullName: string }[] }[] } }).timetable.slots[0]!;
    expect(slot0.substitute).toBe(true);
    expect(slot0.faculty[0]?.fullName).toBe('Sub Faculty');
    expect(f.baseTimetable.slots[0]?.faculty[0]?.fullName).toBe('Orig Faculty');
    expect(toUtcDate(todayStr)).toBeInstanceOf(Date);
  });
});
