import { randomUUID } from 'node:crypto';

import type { AssignmentsRepository } from '../../src/modules/assignments/assignments.repository';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type { FilesRepository } from '../../src/modules/files/files.repository';
import type { MaterialsRepository } from '../../src/modules/materials/materials.repository';
import { makeAuthRepoStub } from './testFixtures';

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
  const briefFileId = randomUUID();
  const teachingTarget = {
    facultyId: fac1Prof,
    classId: clsA,
    classCode: 'A',
    departmentId: deptA,
    courseCode: 'CS101',
    courseTitle: 'Algo',
  };

  const teachingTargetB = {
    facultyId: fac1Prof,
    classId: clsB,
    classCode: 'B',
    departmentId: deptA,
    courseCode: 'CS101',
    courseTitle: 'Algo',
  };
  const resolveTeachingTargets = (fid: string, subjectOrCode: string, classId?: string) => {
    if (fid !== fac1Prof) return Promise.resolve([]);
    if (subjectOrCode === 'CS101') return Promise.resolve([teachingTarget]);
    if (subjectOrCode === 'Algo') {
      if (classId === clsA) return Promise.resolve([teachingTarget]);
      if (classId === clsB) return Promise.resolve([teachingTargetB]);
      if (!classId) return Promise.resolve([teachingTarget, teachingTargetB]);
    }
    return Promise.resolve([]);
  };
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

  const authRepo = makeAuthRepoStub(users);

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
    findFacultyTeachingTargets: resolveTeachingTargets,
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
    createAssignmentInTx: (input) =>
      Promise.resolve({
        id: randomUUID(),
        classId: input.classId,
        courseCode: input.courseCode,
        courseTitle: input.courseTitle,
        title: input.title,
        description: input.description,
        dueAtIso: input.dueAt.toISOString(),
        allowResubmission: input.allowResubmission,
        allowLateSubmission: input.allowLateSubmission,
        status: 'pending',
        isLate: false,
        attachment: null,
        submittedAttachment: null,
      }),
    upsertSubmissionInTx: () => Promise.reject(new Error('unused')),
    createCommentInTx: () => Promise.reject(new Error('unused')),
  };
  const materialsRepo: MaterialsRepository = {
    findStudentClassId: () => Promise.resolve(clsA),
    findFacultyProfileId: (uid) =>
      Promise.resolve(uid === fac1User ? fac1Prof : uid === fac2User ? fac2Prof : null),
    findFacultyTeachingTargets: resolveTeachingTargets,
    listForClass: () => Promise.resolve([]),
    listForFaculty: () => Promise.resolve([]),
    listForDepartments: () => Promise.resolve([]),
    createInTransaction: (input) =>
      Promise.resolve({
        id: randomUUID(),
        classId: input.classId,
        courseCode: input.courseCode,
        courseTitle: input.courseTitle,
        title: input.title,
        fileType: input.fileType,
        sizeLabel: '1 KB',
        uploadedAtIso: new Date().toISOString(),
        downloadUrl: '/api/v1/files/new-file/download',
        fileName: input.originalName,
      }),
  };
  const filesRepo: FilesRepository = {
    findStudentClassId: (uid) => Promise.resolve(uid === stu1User ? clsA : clsB),
    findStudentContext: (uid) =>
      Promise.resolve({ classId: uid === stu1User ? clsA : clsB, departmentId: deptA }),
    findFacultyProfileId: (uid) => Promise.resolve(uid === fac1User ? fac1Prof : fac2Prof),
    findFacultyDepartmentIds: () => Promise.resolve([deptA]),
    facultyTeachesClass: (fid, cid) => Promise.resolve(fid === fac1Prof && cid === clsA),
    findFileAccessContext: (fid) => {
      const base = (
        id: string,
        key: string,
        uploader: string,
        extra: Partial<{
          learningMaterial: { classId: string; departmentId: string; facultyId: string };
          assignmentBrief: { classId: string; departmentId: string; facultyId: string };
          assignmentSubmission: { studentUserId: string; classId: string; departmentId: string; facultyId: string };
        }>
      ) =>
        Promise.resolve({
          id,
          storageKey: key,
          originalName: key,
          detectedMimeType: 'application/pdf',
          sizeBytes: 10,
          uploadedByUserId: uploader,
          learningMaterial: extra.learningMaterial ?? null,
          assignmentBrief: extra.assignmentBrief ?? null,
          announcementImage: null,
          announcementAttachment: null,
          assignmentSubmission: extra.assignmentSubmission ?? null,
        });
      if (fid === subFileId) {
        return base(subFileId, 'x.pdf', stu1User, {
          assignmentSubmission: { studentUserId: stu1User, classId: clsA, departmentId: deptA, facultyId: fac1Prof },
        });
      }
      if (fid === matFileId) {
        return base(matFileId, 'm.pdf', fac1User, {
          learningMaterial: { classId: clsA, departmentId: deptA, facultyId: fac1Prof },
        });
      }
      if (fid === briefFileId) {
        return base(briefFileId, 'brief.pdf', fac1User, {
          assignmentBrief: { classId: clsA, departmentId: deptA, facultyId: fac1Prof },
        });
      }
      return Promise.resolve(null);
    },
  };

  return {
    ids: {
      asgA,
      clsA,
      clsB,
      stu1User,
      stu2User,
      fac1User,
      fac2User,
      subFileId,
      matFileId,
      briefFileId,
    },
    repos: { authRepo, assignmentsRepo, materialsRepo, filesRepo },
  };
}
