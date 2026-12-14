import type { Prisma } from '@prisma/client';

import { type ReferenceBlocker, formatReferenceBlockers } from '../../lib/safeDeleteGuard';

export interface ClassDependencyBreakdown {
  readonly students: number;
  readonly roleAssignments: number;
  readonly timetableConfigs: number;
  readonly timetables: number;
  readonly slots: number;
  readonly facultyLinks: number;
  readonly substitutions: number;
  readonly attendanceSessions: number;
  readonly attendanceRecords: number;
  readonly assignments: number;
  readonly assignmentSubmissions: number;
  readonly materials: number;
  readonly announcements: number;
  readonly announcementTargets: number;
  readonly eventTargets: number;
  readonly notifications: number;
  readonly auditRecords: number;
}

export interface ClassDependenciesSummary {
  readonly classId: string;
  readonly code: string;
  readonly name: string;
  readonly canDelete: boolean;
  readonly totalDependencies: number;
  readonly summaryMessage: string | null;
  readonly breakdown: ClassDependencyBreakdown;
}

/** Converts granular class dependency counts into safeDeleteGuard blockers. */
export function dependencyBlockersFromCounts(
  breakdown: ClassDependencyBreakdown
): readonly ReferenceBlocker[] {
  const hasPrimaryTimetable = breakdown.timetables > 0 || breakdown.timetableConfigs > 0;
  const hasPrimaryActivity =
    hasPrimaryTimetable ||
    breakdown.attendanceSessions > 0 ||
    breakdown.assignments > 0 ||
    breakdown.materials > 0 ||
    breakdown.substitutions > 0;
  return [
    { label: 'student', count: breakdown.students },
    { label: 'timetable', count: breakdown.timetables },
    { label: 'timetable config', count: breakdown.timetableConfigs },
    { label: 'slot', count: breakdown.slots },
    { label: 'faculty link', count: breakdown.facultyLinks },
    { label: 'substitution', count: breakdown.substitutions },
    { label: 'attendance session', count: breakdown.attendanceSessions },
    { label: 'attendance record', count: breakdown.attendanceRecords },
    { label: 'assignment', count: breakdown.assignments },
    { label: 'assignment submission', count: breakdown.assignmentSubmissions },
    { label: 'material', count: breakdown.materials },
    { label: 'announcement', count: breakdown.announcements },
    {
      label: 'announcement target',
      count: breakdown.announcementTargets,
    },
    { label: 'event target', count: breakdown.eventTargets },
    { label: 'notification', count: breakdown.notifications },
    ...(breakdown.students === 0
      ? [{ label: 'class role assignment', count: breakdown.roleAssignments }]
      : []),
    ...(!hasPrimaryActivity
      ? [{ label: 'historical audit record', count: breakdown.auditRecords }]
      : []),
  ];
}

/** Inspects every direct and indirect dependency referencing a class inside a transaction. */
export async function countClassDependenciesInTx(
  tx: Prisma.TransactionClient,
  classId: string
): Promise<ClassDependencyBreakdown> {
  const [
    students,
    roleAssignments,
    timetableConfigs,
    timetables,
    slots,
    facultyLinks,
    substitutions,
    attendanceSessions,
    attendanceRecords,
    assignments,
    assignmentSubmissions,
    materials,
    announcements,
    announcementTargets,
    eventTargets,
    timetableAudits,
    attendanceAudits,
    contentAudits,
    substitutionAudits,
  ] = await Promise.all([
    tx.studentProfile.count({ where: { classId } }),
    tx.userRoleAssignment.count({ where: { scopeType: 'CLASS', scopeId: classId } }),
    tx.timetableConfig.count({ where: { classId } }),
    tx.timetable.findMany({ where: { classId }, select: { id: true } }),
    tx.timetableSlot.count({ where: { timetable: { classId } } }),
    tx.timetableSlotFaculty.count({ where: { slot: { timetable: { classId } } } }),
    tx.facultySubstitution.count({ where: { timetableSlot: { timetable: { classId } } } }),
    tx.attendanceSession.findMany({ where: { classId }, select: { id: true } }),
    tx.attendanceRecord.count({ where: { session: { classId } } }),
    tx.assignment.findMany({ where: { classId }, select: { id: true } }),
    tx.assignmentSubmission.count({ where: { assignment: { classId } } }),
    tx.learningMaterial.count({ where: { classId } }),
    tx.announcement.findMany({ where: { targetClassId: classId }, select: { id: true } }),
    tx.announcementTargetClass.findMany({ where: { classId }, select: { announcementId: true } }),
    tx.eventTargetClass.findMany({ where: { classId }, select: { eventId: true } }),
    tx.timetableAuditLog.count({ where: { classId } }),
    tx.attendanceAuditLog.count({ where: { classId } }),
    tx.academicContentAuditLog.count({ where: { classId } }),
    tx.substitutionAuditLog.count({ where: { classId } }),
  ]);

  const notifTargetIds = [
    classId,
    ...timetables.map((t) => t.id),
    ...attendanceSessions.map((a) => a.id),
    ...assignments.map((a) => a.id),
    ...announcements.map((a) => a.id),
    ...announcementTargets.map((a) => a.announcementId),
    ...eventTargets.map((e) => e.eventId),
  ];
  const notifications = await tx.notification.count({
    where: { targetId: { in: notifTargetIds } },
  });

  return {
    students,
    roleAssignments,
    timetableConfigs,
    timetables: timetables.length,
    slots,
    facultyLinks,
    substitutions,
    attendanceSessions: attendanceSessions.length,
    attendanceRecords,
    assignments: assignments.length,
    assignmentSubmissions,
    materials,
    announcements: announcements.length,
    announcementTargets: announcementTargets.length,
    eventTargets: eventTargets.length,
    notifications,
    auditRecords: timetableAudits + attendanceAudits + contentAudits + substitutionAudits,
  };
}

/** Formats dependency summary for Admin Web pre-delete inspection dialogs. */
export function buildClassDependenciesSummary(
  cls: { readonly id: string; readonly code: string; readonly name: string },
  breakdown: ClassDependencyBreakdown
): ClassDependenciesSummary {
  const blockers = dependencyBlockersFromCounts(breakdown);
  const formatted = formatReferenceBlockers(blockers);
  const totalDependencies = blockers.reduce((acc, item) => acc + item.count, 0);
  return {
    classId: cls.id,
    code: cls.code,
    name: cls.name,
    canDelete: formatted.length === 0,
    totalDependencies,
    summaryMessage:
      formatted.length > 0
        ? `Referenced by ${formatted.join(', ')}. Deactivate it instead.`
        : null,
    breakdown,
  };
}
