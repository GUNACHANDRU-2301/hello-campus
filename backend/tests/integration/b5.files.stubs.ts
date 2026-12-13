import { randomUUID } from 'node:crypto';

import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type {
  FilesRepository,
  StoredFileAccessRecord,
} from '../../src/modules/files/files.repository';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';
import { buildB4bAuthzTestStubs } from './b4b.authz.stubs';

export function buildTinyPngBuffer(): Buffer {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(10, 16);
  buf.writeUInt32BE(10, 20);
  buf[24] = 8;
  buf[25] = 6;
  return buf;
}

export async function buildB5FileDownloadStubs(tmpDir: string) {
  const stubs = buildB4bAuthzTestStubs();
  const storage = createLocalDiskStorage(tmpDir);
  const pngHandle = await storage.save(buildTinyPngBuffer(), 'png');

  const deptA = '11111111-1111-4111-8111-111111111111';
  const deptB = randomUUID();
  const clsA = randomUUID();
  const clsB = randomUUID();
  const hodAUser = randomUUID();
  const hodBUser = randomUUID();
  const noAnnReadUser = randomUUID();
  const imgClassAId = randomUUID();
  const imgDeptAId = randomUUID();
  const imgAllId = randomUUID();
  const imgDeletedId = randomUUID();
  const imgUnpublishedId = randomUUID();
  const superAdminUser = randomUUID();
  const collegeAdminUser = randomUUID();
  const pastPublished = new Date(Date.now() - 60_000);

  const makeFileRecord = (
    id: string,
    img: NonNullable<StoredFileAccessRecord['announcementImage']>
  ): StoredFileAccessRecord => ({
    id,
    storageKey: pngHandle.storageKey,
    originalName: 'poster.png',
    detectedMimeType: 'image/png',
    sizeBytes: pngHandle.sizeBytes,
    uploadedByUserId: stubs.ids.fac1User,
    learningMaterial: null,
    assignmentBrief: null,
    assignmentSubmission: null,
    announcementImage: img,
    announcementAttachment: null,
  });

  const filesMap = new Map<string, StoredFileAccessRecord>([
    [
      imgClassAId,
      makeFileRecord(imgClassAId, {
        announcementId: randomUUID(),
        audience: 'CLASS',
        publishedAt: pastPublished,
        deletedAt: null,
        targetClassId: clsA,
        targetDepartmentId: null,
        targetClassDepartmentId: deptA,
        authorUserId: stubs.ids.fac1User,
      }),
    ],
    [
      imgDeptAId,
      makeFileRecord(imgDeptAId, {
        announcementId: randomUUID(),
        audience: 'DEPARTMENT',
        publishedAt: pastPublished,
        deletedAt: null,
        targetClassId: null,
        targetDepartmentId: deptA,
        targetClassDepartmentId: null,
        authorUserId: hodAUser,
      }),
    ],
    [
      imgAllId,
      makeFileRecord(imgAllId, {
        announcementId: randomUUID(),
        audience: 'ALL',
        publishedAt: pastPublished,
        deletedAt: null,
        targetClassId: null,
        targetDepartmentId: null,
        targetClassDepartmentId: null,
        authorUserId: hodAUser,
      }),
    ],
    [
      imgDeletedId,
      makeFileRecord(imgDeletedId, {
        announcementId: randomUUID(),
        audience: 'ALL',
        publishedAt: pastPublished,
        deletedAt: new Date(),
        targetClassId: null,
        targetDepartmentId: null,
        targetClassDepartmentId: null,
        authorUserId: hodAUser,
      }),
    ],
    [
      imgUnpublishedId,
      makeFileRecord(imgUnpublishedId, {
        announcementId: randomUUID(),
        audience: 'ALL',
        publishedAt: new Date(Date.now() + 3_600_000),
        deletedAt: null,
        targetClassId: null,
        targetDepartmentId: null,
        targetClassDepartmentId: null,
        authorUserId: superAdminUser,
      }),
    ],
  ]);

  const makeUser = (
    id: string,
    email: string,
    roles: string[],
    permissions = ['file:download', 'announcement:read'],
    assignments: UserWithPasswordRecord['assignments'] = []
  ): UserWithPasswordRecord => ({
    id,
    email,
    fullName: email,
    passwordHash: 'x',
    isActive: true,
    tokenVersion: 0,
    mustRotatePassword: false,
    roles,
    permissions,
    assignments,
  });

  const hodAssign = (deptId: string) => [
    {
      roleCode: 'DEPARTMENT_ADMIN',
      displayName: 'HOD',
      scopeType: 'DEPARTMENT',
      scopeId: deptId,
      isWebOnly: true,
    },
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [
      hodAUser,
      makeUser(hodAUser, 'hoda@campus.edu', ['DEPARTMENT_ADMIN'], undefined, hodAssign(deptA)),
    ],
    [
      hodBUser,
      makeUser(hodBUser, 'hodb@campus.edu', ['DEPARTMENT_ADMIN'], undefined, hodAssign(deptB)),
    ],
    [superAdminUser, makeUser(superAdminUser, 'superadmin@campus.edu', ['SUPER_ADMIN'])],
    [collegeAdminUser, makeUser(collegeAdminUser, 'collegeadmin@campus.edu', ['COLLEGE_ADMIN'])],
    [noAnnReadUser, makeUser(noAnnReadUser, 'limited@campus.edu', ['STUDENT'], ['file:download'])],
  ]);

  for (const uid of [
    stubs.ids.stu1User,
    stubs.ids.stu2User,
    stubs.ids.fac1User,
    stubs.ids.fac2User,
  ]) {
    const baseUser = await stubs.repos.authRepo.findUserById(uid);
    if (baseUser) {
      users.set(uid, { ...baseUser, permissions: [...baseUser.permissions, 'announcement:read'] });
    }
  }

  const fac1ProfId = await stubs.repos.filesRepo.findFacultyProfileId(stubs.ids.fac1User);
  const filesRepo: FilesRepository = {
    ...stubs.repos.filesRepo,
    findStudentContext: (uid) =>
      Promise.resolve(
        uid === stubs.ids.stu1User
          ? { classId: clsA, departmentId: deptA }
          : { classId: clsB, departmentId: deptB }
      ),
    findFacultyDepartmentIds: (uid) =>
      Promise.resolve(uid === stubs.ids.fac1User ? [deptA] : [deptB]),
    facultyTeachesClass: (fid, cid) => Promise.resolve(fid === fac1ProfId && cid === clsA),
    findFileAccessContext: (fid) => Promise.resolve(filesMap.get(fid) ?? null),
  };

  return {
    storage,
    filesRepo,
    authRepo: {
      ...stubs.repos.authRepo,
      findUserById: (id: string) => Promise.resolve(users.get(id) ?? null),
    },
    assignmentsRepo: stubs.repos.assignmentsRepo,
    materialsRepo: stubs.repos.materialsRepo,
    ids: {
      stu1User: stubs.ids.stu1User,
      stu2User: stubs.ids.stu2User,
      fac1User: stubs.ids.fac1User,
      fac2User: stubs.ids.fac2User,
      hodAUser,
      hodBUser,
      superAdminUser,
      collegeAdminUser,
      noAnnReadUser,
      imgClassAId,
      imgDeptAId,
      imgAllId,
      imgDeletedId,
      imgUnpublishedId,
    },
  };
}
