import { ATTENDANCE_RULES } from '../../config/attendanceRules';
import { ForbiddenError, NotFoundError } from '../../errors/AppError';
import { assertDepartmentScope, getHodDepartmentIds } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { AttendanceRepository } from './attendance.repository';
import type {
  LowAttendanceCandidate,
  LowAttendanceStudentDto,
} from './attendance.types';

export function rankLowAttendanceCandidates(
  candidates: readonly LowAttendanceCandidate[],
  limit = 20
): readonly LowAttendanceStudentDto[] {
  const thresholdPercent = ATTENDANCE_RULES.lowAttendanceThresholdPercent;
  return candidates
    .filter(
      (item) =>
        item.totalCount > 0 &&
        (item.attendedCount / item.totalCount) * 100 < thresholdPercent
    )
    .sort((a, b) => {
      const attendanceDiff =
        a.attendedCount / a.totalCount - b.attendedCount / b.totalCount;
      return (
        attendanceDiff ||
        a.classCode.localeCompare(b.classCode) ||
        a.rollNumber.localeCompare(b.rollNumber) ||
        a.subjectTitle.localeCompare(b.subjectTitle)
      );
    })
    .slice(0, limit)
    .map((item) => ({
      ...item,
      attendancePercent: Math.round((item.attendedCount / item.totalCount) * 100),
      thresholdPercent,
    }));
}

export async function getLowAttendanceForActor(
  repo: AttendanceRepository,
  actor: AuthenticatedUser
): Promise<readonly LowAttendanceStudentDto[]> {
  if (actor.roles.includes('FACULTY')) {
    const faculty = await repo.findFacultyProfileByUserId(actor.id);
    if (!faculty) throw new NotFoundError('Faculty profile not found');
    return rankLowAttendanceCandidates(await repo.listLowAttendanceCandidates({ facultyId: faculty.id }));
  }
  if (actor.roles.includes('DEPARTMENT_ADMIN')) {
    const departmentIds = getHodDepartmentIds(actor);
    departmentIds.forEach((departmentId) => assertDepartmentScope(actor, departmentId));
    return rankLowAttendanceCandidates(
      await repo.listLowAttendanceCandidates({ departmentIds })
    );
  }
  throw new ForbiddenError('Low attendance is available to faculty and HOD roles only');
}
