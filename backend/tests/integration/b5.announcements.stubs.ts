import { randomUUID } from 'node:crypto';

import type { AnnouncementsRepository } from '../../src/modules/announcements/announcements.repository';
import { hasAnnouncementReadVisibility } from '../../src/modules/announcements/announcements.scope';
import type { AnnouncementRawRecord } from '../../src/modules/announcements/announcements.types';
import type { UserWithPasswordRecord } from '../../src/modules/auth/auth.types';
import type {
  FilesRepository,
  StoredFileAccessRecord,
} from '../../src/modules/files/files.repository';
import { createLocalDiskStorage } from '../../src/modules/files/localDiskStorage';
import { buildB4bAuthzTestStubs } from './b4b.authz.stubs';

export interface AuditLogEntry {
  readonly announcementId: string;
  readonly action: 'CREATED' | 'UPDATED' | 'SOFT_DELETED';
  readonly actorUserId: string;
}

const mkUser = (
  id: string,
  email: string,
  roles: string[],
  permissions: string[],
  assignments: UserWithPasswordRecord['assignments'] = []
): UserWithPasswordRecord => ({
  id,
  email,
  fullName: email.split('@')[0]!,
  passwordHash: 'x',
  isActive: true,
  tokenVersion: 0,
  mustRotatePassword: false,
  roles,
  permissions,
  assignments,
});

export function buildB5AnnouncementStubs(tmpDir: string) {
  const b4b = buildB4bAuthzTestStubs();
  const storage = createLocalDiskStorage(tmpDir);
  const [deptA, deptB] = ['11111111-1111-4111-8111-111111111111', randomUUID()];
  const [clsA, clsB] = [randomUUID(), randomUUID()];
  const [hodAUser, hodBUser, collegeAdminUser, superAdminUser] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const [fac1ProfId, fac2ProfId] = [randomUUID(), randomUUID()];
  const records = new Map<string, AnnouncementRawRecord>();
  const reads = new Map<string, Set<string>>();
  const storedFiles = new Map<string, StoredFileAccessRecord>();
  const auditLogs: AuditLogEntry[] = [];

  const readOnly = ['announcement:read', 'file:download'];
  const clsPerms = [...readOnly, 'announcement:write_class'];
  const deptPerms = [...clsPerms, 'announcement:write_department'];
  const allPerms = [...deptPerms, 'announcement:write_college'];
  const hodAssign = (dId: string) => [
    {
      roleCode: 'DEPARTMENT_ADMIN',
      displayName: 'HOD',
      scopeType: 'DEPARTMENT',
      scopeId: dId,
      isWebOnly: true,
    },
  ];

  const users = new Map<string, UserWithPasswordRecord>([
    [b4b.ids.stu1User, mkUser(b4b.ids.stu1User, 'stu1@campus.edu', ['STUDENT'], readOnly)],
    [b4b.ids.stu2User, mkUser(b4b.ids.stu2User, 'stu2@campus.edu', ['STUDENT'], readOnly)],
    [b4b.ids.fac1User, mkUser(b4b.ids.fac1User, 'fac1@campus.edu', ['FACULTY'], clsPerms)],
    [b4b.ids.fac2User, mkUser(b4b.ids.fac2User, 'fac2@campus.edu', ['FACULTY'], clsPerms)],
    [
      hodAUser,
      mkUser(hodAUser, 'hoda@campus.edu', ['DEPARTMENT_ADMIN'], deptPerms, hodAssign(deptA)),
    ],
    [
      hodBUser,
      mkUser(hodBUser, 'hodb@campus.edu', ['DEPARTMENT_ADMIN'], deptPerms, hodAssign(deptB)),
    ],
    [collegeAdminUser, mkUser(collegeAdminUser, 'cadmin@campus.edu', ['COLLEGE_ADMIN'], allPerms)],
    [superAdminUser, mkUser(superAdminUser, 'sadmin@campus.edu', ['SUPER_ADMIN'], allPerms)],
  ]);

  const toViewer = (r: AnnouncementRawRecord, uid: string): AnnouncementRawRecord => ({
    ...r,
    isReadByCaller: reads.get(r.id)?.has(uid) ?? false,
  });

  const announcementsRepo: AnnouncementsRepository = {
    findStudentScope: (uid) =>
      Promise.resolve(
        uid === b4b.ids.stu1User
          ? { classId: clsA, departmentId: deptA }
          : { classId: clsB, departmentId: deptB }
      ),
    findFacultyScope: (uid) =>
      Promise.resolve(
        uid === b4b.ids.fac1User
          ? { facultyId: fac1ProfId, departmentIds: [deptA], publishedClassIds: [clsA] }
          : { facultyId: fac2ProfId, departmentIds: [deptB], publishedClassIds: [clsB] }
      ),
    findClassDepartmentId: (cid) =>
      Promise.resolve(cid === clsA ? deptA : cid === clsB ? deptB : null),
    departmentExists: (did) => Promise.resolve(did === deptA || did === deptB),
    listVisibleAnnouncements: (filter) => {
      const actor = users.get(filter.viewerUserId)!;
      const list = [...records.values()]
        .filter((r) => hasAnnouncementReadVisibility(actor, r, filter))
        .sort(
          (a, b) =>
            Number(b.isPinned) - Number(a.isPinned) ||
            b.publishedAt.getTime() - a.publishedAt.getTime()
        )
        .map((r) => toViewer(r, filter.viewerUserId));
      return Promise.resolve(list);
    },
    findAnnouncementById: (id, uid) =>
      Promise.resolve(records.has(id) ? toViewer(records.get(id)!, uid) : null),
    markAnnouncementRead: (id, uid) => {
      if (!reads.has(id)) reads.set(id, new Set());
      reads.get(id)!.add(uid);
      return Promise.resolve();
    },
    createInTransaction: (input) => {
      const id = randomUUID();
      const registerStored = (f: {
        storageKey: string;
        originalName: string;
        detectedMimeType: string;
        sizeBytes: number;
      }) => {
        const fileId = randomUUID();
        storedFiles.set(fileId, {
          id: fileId,
          storageKey: f.storageKey,
          originalName: f.originalName,
          detectedMimeType: f.detectedMimeType,
          sizeBytes: f.sizeBytes,
          uploadedByUserId: input.authorUserId,
          learningMaterial: null,
          assignmentBrief: null,
          assignmentSubmission: null,
          announcementImage: null,
          announcementAttachment: null,
        });
        return fileId;
      };
      const images = input.images.map((img) => ({ ...img, id: randomUUID(), fileId: registerStored(img) }));
      const attachments = input.attachments.map((att) => ({
        ...att,
        id: randomUUID(),
        fileId: registerStored(att),
      }));
      const targetClassDepartmentIds = input.targetClassIds
        .map((cid) => (cid === clsA ? deptA : cid === clsB ? deptB : null))
        .filter((d): d is string => d !== null);
      const rec: AnnouncementRawRecord = {
        ...input,
        id,
        targetClassDepartmentId:
          input.targetClassId === clsA
            ? deptA
            : input.targetClassId === clsB
              ? deptB
              : (targetClassDepartmentIds[0] ?? null),
        targetClassDepartmentIds,
        editedAt: null,
        deletedAt: null,
        deletedByUserId: null,
        authorName: users.get(input.authorUserId)?.fullName ?? 'Author',
        isReadByCaller: false,
        images,
        attachments,
      };
      records.set(id, rec);
      auditLogs.push({ announcementId: id, action: 'CREATED', actorUserId: input.authorUserId });
      return Promise.resolve(rec);
    },
    updateInTransaction: (input) => {
      const next: AnnouncementRawRecord = {
        ...records.get(input.announcementId)!,
        ...input.data,
        editedAt: input.editedAt,
      };
      records.set(next.id, next);
      auditLogs.push({
        announcementId: next.id,
        action: 'UPDATED',
        actorUserId: input.actorUserId,
      });
      return Promise.resolve(toViewer(next, input.actorUserId));
    },
    softDeleteInTransaction: (opts) => {
      const cur = records.get(opts.announcementId)!;
      records.set(cur.id, { ...cur, deletedAt: opts.deletedAt, deletedByUserId: opts.actorUserId });
      auditLogs.push({
        announcementId: cur.id,
        action: 'SOFT_DELETED',
        actorUserId: opts.actorUserId,
      });
      return Promise.resolve();
    },
  };

  const filesRepo: FilesRepository = {
    ...b4b.repos.filesRepo,
    findStudentContext: (uid) => announcementsRepo.findStudentScope(uid),
    findFacultyDepartmentIds: async (uid) =>
      (await announcementsRepo.findFacultyScope(uid))?.departmentIds ?? [],
    facultyTeachesClass: (fid, cid) =>
      Promise.resolve((fid === fac1ProfId && cid === clsA) || (fid === fac2ProfId && cid === clsB)),
    findFileAccessContext: (fileId) => {
      const base = storedFiles.get(fileId);
      if (!base) return Promise.resolve(null);
      const imgOwner = [...records.values()].find((r) => r.images.some((i) => i.fileId === fileId));
      if (imgOwner) {
        return Promise.resolve({
          ...base,
          announcementImage: { ...imgOwner, announcementId: imgOwner.id },
        });
      }
      const attOwner = [...records.values()].find((r) =>
        r.attachments.some((a) => a.fileId === fileId)
      );
      return Promise.resolve(
        attOwner ? { ...base, announcementAttachment: { ...attOwner, announcementId: attOwner.id } } : base
      );
    },
  };

  return {
    storage,
    authRepo: {
      ...b4b.repos.authRepo,
      findUserById: (id: string) => Promise.resolve(users.get(id) ?? null),
    },
    announcementsRepo,
    filesRepo,
    auditLogs,
    ids: {
      stu1User: b4b.ids.stu1User,
      stu2User: b4b.ids.stu2User,
      fac1User: b4b.ids.fac1User,
      fac2User: b4b.ids.fac2User,
      hodAUser,
      hodBUser,
      collegeAdminUser,
      superAdminUser,
      clsA,
      clsB,
      deptA,
      deptB,
    },
  };
}
