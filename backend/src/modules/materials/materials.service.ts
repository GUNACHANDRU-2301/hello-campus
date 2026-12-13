import { ForbiddenError, NotFoundError, ValidationError } from '../../errors/AppError';
import { getHodDepartmentIds, isCampusAdmin } from '../../middleware/scopeHelpers';
import type { AuthenticatedUser } from '../auth/auth.types';
import { mapExtensionToMaterialFileType, sniffAndValidateFile } from '../files/fileSniffer';
import type { StorageProvider } from '../files/storage.interface';
import type { CreateMaterialBody } from './materials.schema';
import type { MaterialsRepository } from './materials.repository';
import type { MaterialDto } from './materials.types';

export interface MaterialsService {
  listMaterials(actor: AuthenticatedUser, courseCode?: string): Promise<readonly MaterialDto[]>;
  uploadMaterial(
    actor: AuthenticatedUser,
    body: CreateMaterialBody,
    file: { readonly buffer: Buffer; readonly originalname: string }
  ): Promise<MaterialDto>;
}

/** Coordinates scoped class material browsing and validated faculty uploads. */
export function createMaterialsService(
  repo: MaterialsRepository,
  storage: StorageProvider,
  maxUploadBytes: number
): MaterialsService {
  return {
    async listMaterials(actor, courseCode) {
      if (isCampusAdmin(actor)) {
        return repo.listForDepartments(null, courseCode);
      }
      if (actor.roles.includes('DEPARTMENT_ADMIN')) {
        return repo.listForDepartments(getHodDepartmentIds(actor), courseCode);
      }
      if (actor.roles.includes('FACULTY')) {
        const facultyId = await repo.findFacultyProfileId(actor.id);
        if (!facultyId) throw new NotFoundError('Faculty profile not found');
        return repo.listForFaculty(facultyId, courseCode);
      }
      if (actor.roles.includes('STUDENT')) {
        const classId = await repo.findStudentClassId(actor.id);
        if (!classId) throw new NotFoundError('Student class enrollment not found');
        return repo.listForClass(classId, courseCode);
      }
      throw new ForbiddenError('Insufficient privileges to browse learning materials');
    },

    async uploadMaterial(actor, body, file) {
      const facultyId = await repo.findFacultyProfileId(actor.id);
      if (!facultyId) {
        throw new ForbiddenError('Only teaching faculty may upload learning materials');
      }

      const targets = await repo.findFacultyTeachingTargets(
        facultyId,
        body.subjectTitle ?? body.courseTitle ?? body.courseCode!,
        body.classId
      );
      if (targets.length === 0) {
        throw new ForbiddenError(
          'Faculty may only upload materials for subjects they teach in published timetables'
        );
      }
      if (targets.length > 1) {
        throw new ValidationError(
          'Multiple classes found for this subject; specify classId explicitly'
        );
      }

      const target = targets[0]!;
      const sniffed = sniffAndValidateFile(file.buffer, file.originalname, maxUploadBytes);
      const saved = await storage.save(file.buffer, sniffed.extension);

      try {
        return await repo.createInTransaction({
          classId: target.classId,
          facultyId: target.facultyId,
          actorUserId: actor.id,
          courseCode: target.courseCode,
          courseTitle: target.courseTitle,
          title: body.title,
          fileType: mapExtensionToMaterialFileType(sniffed.extension),
          originalName: sniffed.sanitizedOriginalName,
          detectedMimeType: sniffed.detectedMimeType,
          extension: sniffed.extension,
          storageProvider: saved.storageProvider,
          storageKey: saved.storageKey,
          sizeBytes: saved.sizeBytes,
          sha256: saved.sha256,
        });
      } catch (err) {
        await storage.delete(saved.storageKey);
        throw err;
      }
    },
  };
}
