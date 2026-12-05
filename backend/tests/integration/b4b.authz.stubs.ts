import { randomUUID } from 'node:crypto';

import type { AssignmentsRepository } from '../../src/modules/assignments/assignments.repository';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { FilesRepository } from '../../src/modules/files/files.repository';
import type { MaterialsRepository } from '../../src/modules/materials/materials.repository';

function userStub(
  id: string,
  roleCode: string,
  permissions: string[],
  scopeType: string,
  scopeId: string
): UserWithPasswordRecord {
  return {
    id,
    email: `${roleCode.toLowerCase()}@campus.edu`,
    fullName: roleCode,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles: [roleCode],
    permissions,
    assignments: [
      { roleCode, displayName: roleCode, scopeType, scopeId, isWebOnly: roleCode !== 'STUDENT' },
    ],
  };
}

export function buildB4bAuthzTestStubs() {
  const clsA = randomUUID();
  const clsB = randomUUID();
  const deptA = randomUUID();
  const asgA = randomUUID();
  const stu1User = randomUUID();
  const stu2User = randomUUID();
  const stu1Prof = randomUUID();
  const fac1User = randomUUID();
  const fac2User = randomUUID();
  const fac1Prof = randomUUID();
  const fac2Prof = randomUUID();
  const subFileId = randomUUID();
  const matFileId = randomUUID();

  const stuPerms = [
    'auth:self',
    'assignment:read',
    'assignment:submit',
    'material:read',
    'file:download',
  ];
  const facPerms = [
    'auth:self',
    'assignment:read',
    'assignment:write',
    'material:read',
    'material:write',
    'file:download',
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [stu1User, userStub(stu1User, 'STUDENT', stuPerms, 'CLASS', clsA)],
    [stu2User, userStub(stu2User, 'STUDENT', stuPerms, 'CLASS', clsB)],
    [fac1User, userStub(fac1User, 'FACULTY', facPerms, 'CAMPUS', '')],
    [fac2User, userStub(fac2User, 'FACULTY', facPerms, 'CAMPUS', '')],
  ]);

  const authRepo: AuthRepository = {
    findUserByEmail: () => Promise.resolve(null),
    findUserById: (id) => Promise.resolve(users.get(id) ?? null),
    updateLastLogin: () => Promise.resolve(),
    createRefreshToken: () => Promise.reject(new Error('unused')),
    findRefreshTokenByHash: () => Promise.resolve(null),
    rotateRefreshToken: () => Promise.resolve(),
    revokeTokenById: () => Promise.resolve(),
    revokeTokenFamily: () => Promise.resolve(),
    revokeAllUserSessionsAndUpdatePassword: () => Promise.resolve(),
    revokeAllUserTokens: () => Promise.resolve(),
    recordAudit: () => Promise.resolve(),
  };

  const assignmentsRepo: AssignmentsRepository = {
    findStudentProfile: (uid) =>
      Promise.resolve(
        uid === stu1User
          ? { id: stu1Prof, classId: clsA, departmentId: deptA }
          : uid === stu2User
            ? { id: randomUUID(), classId: clsB, departmentId: deptA }
            : null
      ),
    findFacultyProfileId: (uid) =>
      Promise.resolve(uid === fac1User ? fac1Prof : uid === fac2User ? fac2Prof : null),
    findFacultyTeachingTargets: (fid, code) =>
      Promise.resolve(
        fid === fac1Prof && code === 'CS101'
          ? [
              {
                facultyId: fac1Prof,
                classId: clsA,
                classCode: 'A',
                departmentId: deptA,
                courseCode: 'CS101',
                courseTitle: 'Algo',
              },
            ]
          : []
      ),
    findAssignmentById: (id) =>
      Promise.resolve(
        id === asgA
          ? {
              id: asgA,
              classId: clsA,
              departmentId: deptA,
              facultyId: fac1Prof,
              courseCode: 'CS101',
              courseTitle: 'Algo',
              title: 'Lab 1',
              description: 'Do lab',
              dueAt: new Date(Date.now() + 86_400_000),
              allowResubmission: true,
              allowLateSubmission: true,
              attachmentFile: null,
            }
          : null
      ),
    findSubmission: () => Promise.resolve(null),
    listStudentAssignments: () => Promise.resolve([]),
    listFacultyAssignments: () => Promise.resolve([]),
    listDepartmentAssignments: () => Promise.resolve([]),
    listAssignmentSubmissions: () => Promise.resolve([]),
    listPendingReviewsForFaculty: () => Promise.resolve([]),
    isStudentEnrolledInClass: () => Promise.resolve(false),
    resolveSingleStudentForThread: () => Promise.resolve(null),
    listCommentsForThread: () => Promise.resolve([]),
    createAssignmentInTx: () => Promise.reject(new Error('unused')),
    upsertSubmissionInTx: () => Promise.reject(new Error('unused')),
    createCommentInTx: () => Promise.reject(new Error('unused')),
  };

  const materialsRepo: MaterialsRepository = {
    findStudentClassId: () => Promise.resolve(clsA),
    findFacultyProfileId: (uid) =>
      Promise.resolve(uid === fac1User ? fac1Prof : uid === fac2User ? fac2Prof : null),
    findFacultyTeachingTargets: (fid, code) =>
      Promise.resolve(
        fid === fac1Prof && code === 'CS101'
          ? [
              {
                facultyId: fac1Prof,
                classId: clsA,
                classCode: 'A',
                departmentId: deptA,
                courseCode: 'CS101',
                courseTitle: 'Algo',
              },
            ]
          : []
      ),
    listForClass: () => Promise.resolve([]),
    listForFaculty: () => Promise.resolve([]),
    listForDepartments: () => Promise.resolve([]),
    createInTransaction: () => Promise.reject(new Error('unused')),
  };

  const filesRepo: FilesRepository = {
    findStudentClassId: (uid) => Promise.resolve(uid === stu1User ? clsA : clsB),
    findStudentContext: (uid) =>
      Promise.resolve({ classId: uid === stu1User ? clsA : clsB, departmentId: deptA }),
    findFacultyProfileId: (uid) => Promise.resolve(uid === fac1User ? fac1Prof : fac2Prof),
    findFacultyDepartmentIds: () => Promise.resolve([deptA]),
    facultyTeachesClass: (fid, cid) => Promise.resolve(fid === fac1Prof && cid === clsA),
    findFileAccessContext: (fid) => {
      if (fid === subFileId) {
        return Promise.resolve({
          id: subFileId,
          storageKey: 'x.pdf',
          originalName: 'x.pdf',
          detectedMimeType: 'application/pdf',
          sizeBytes: 10,
          uploadedByUserId: stu1User,
          learningMaterial: null,
          assignmentBrief: null,
          announcementImage: null,
          assignmentSubmission: {
            studentUserId: stu1User,
            classId: clsA,
            departmentId: deptA,
            facultyId: fac1Prof,
          },
        });
      }
      if (fid === matFileId) {
        return Promise.resolve({
          id: matFileId,
          storageKey: 'm.pdf',
          originalName: 'm.pdf',
          detectedMimeType: 'application/pdf',
          sizeBytes: 10,
          uploadedByUserId: fac1User,
          learningMaterial: { classId: clsA, departmentId: deptA, facultyId: fac1Prof },
          assignmentBrief: null,
          announcementImage: null,
          assignmentSubmission: null,
        });
      }
      return Promise.resolve(null);
    },
  };

  return {
    ids: { asgA, stu1User, stu2User, fac1User, fac2User, subFileId, matFileId },
    repos: { authRepo, assignmentsRepo, materialsRepo, filesRepo },
  };
}
