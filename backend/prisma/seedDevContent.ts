import path from 'node:path';

import type { PrismaClient } from '@prisma/client';

import { createLocalDiskStorage } from '../src/modules/files/localDiskStorage';

const DEMO_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer <<>>\n%%EOF\n',
  'utf-8'
);

/** Seeds idempotent sample assignments, private comment thread, and stored PDF materials for dev testing. */
export async function seedDevB4bContent(
  prisma: PrismaClient,
  opts: {
    readonly classId: string;
    readonly fac1Id: string;
    readonly fac1UserId: string;
    readonly fac2Id: string;
    readonly fac2UserId: string;
    readonly stu1ProfileId: string;
    readonly stu1UserId: string;
    readonly uploadDir?: string;
  }
) {
  const storage = createLocalDiskStorage(path.resolve(opts.uploadDir ?? './uploads'));

  const existingAssignment = await prisma.assignment.findFirst({
    where: { classId: opts.classId, courseCode: 'CS101', title: 'Graph Traversal Lab' },
    select: { id: true },
  });

  if (!existingAssignment) {
    const briefBlob = await storage.save(DEMO_PDF_BUFFER, 'pdf');
    const dueSoon = new Date(Date.now() + 3 * 24 * 3600_000);
    await prisma.$transaction(async (tx) => {
      const briefFile = await tx.storedFile.create({
        data: {
          storageProvider: briefBlob.storageProvider,
          storageKey: briefBlob.storageKey,
          originalName: 'CS101_Graph_Lab_Brief.pdf',
          detectedMimeType: 'application/pdf',
          extension: 'pdf',
          sizeBytes: briefBlob.sizeBytes,
          sha256: briefBlob.sha256,
          uploadedByUserId: opts.fac1UserId,
        },
      });
      const assignment = await tx.assignment.create({
        data: {
          classId: opts.classId,
          facultyId: opts.fac1Id,
          courseCode: 'CS101',
          courseTitle: 'Algorithms & Data Structures',
          title: 'Graph Traversal Lab',
          description: 'Implement BFS and DFS and submit complexity analysis as PDF.',
          dueAt: dueSoon,
          allowResubmission: true,
          allowLateSubmission: true,
          attachmentFileId: briefFile.id,
        },
      });
      await tx.assignmentComment.create({
        data: {
          assignmentId: assignment.id,
          threadStudentId: opts.stu1ProfileId,
          authorUserId: opts.stu1UserId,
          authorRole: 'student',
          visibility: 'private',
          body: 'Should we include adjacency matrix benchmarks alongside the list implementation?',
        },
      });
    });
  }

  const secondAssignment = await prisma.assignment.findFirst({
    where: { classId: opts.classId, courseCode: 'CS102L', title: 'Kernel Scheduling Report' },
    select: { id: true },
  });
  if (!secondAssignment) {
    const subBlob = await storage.save(DEMO_PDF_BUFFER, 'pdf');
    await prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          classId: opts.classId,
          facultyId: opts.fac2Id,
          courseCode: 'CS102L',
          courseTitle: 'Systems Lab',
          title: 'Kernel Scheduling Report',
          description: 'Compare round-robin and MLFQ latency measurements.',
          dueAt: new Date(Date.now() + 5 * 24 * 3600_000),
          allowResubmission: true,
          allowLateSubmission: true,
        },
      });
      const subFile = await tx.storedFile.create({
        data: {
          storageProvider: subBlob.storageProvider,
          storageKey: subBlob.storageKey,
          originalName: 'DEMO2601_Scheduling_Report.pdf',
          detectedMimeType: 'application/pdf',
          extension: 'pdf',
          sizeBytes: subBlob.sizeBytes,
          sha256: subBlob.sha256,
          uploadedByUserId: opts.stu1UserId,
        },
      });
      await tx.assignmentSubmission.create({
        data: {
          assignmentId: assignment.id,
          studentId: opts.stu1ProfileId,
          attachmentFileId: subFile.id,
          isLate: false,
          status: 'SUBMITTED',
        },
      });
    });
  }

  const existingMaterial = await prisma.learningMaterial.findFirst({
    where: { classId: opts.classId, courseCode: 'CS101', title: 'Unit 2 Graph Algorithms Notes' },
    select: { id: true },
  });
  if (!existingMaterial) {
    const matBlob = await storage.save(DEMO_PDF_BUFFER, 'pdf');
    await prisma.$transaction(async (tx) => {
      const stored = await tx.storedFile.create({
        data: {
          storageProvider: matBlob.storageProvider,
          storageKey: matBlob.storageKey,
          originalName: 'CS101_Unit2_Graphs.pdf',
          detectedMimeType: 'application/pdf',
          extension: 'pdf',
          sizeBytes: matBlob.sizeBytes,
          sha256: matBlob.sha256,
          uploadedByUserId: opts.fac1UserId,
        },
      });
      await tx.learningMaterial.create({
        data: {
          classId: opts.classId,
          facultyId: opts.fac1Id,
          courseCode: 'CS101',
          courseTitle: 'Algorithms & Data Structures',
          title: 'Unit 2 Graph Algorithms Notes',
          fileType: 'pdf',
          fileId: stored.id,
        },
      });
    });
  }
}
