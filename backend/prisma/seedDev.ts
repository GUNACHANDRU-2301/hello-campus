import { PrismaClient } from '@prisma/client';

import { loadEnvFiles } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';
import { formatDobDdmmyyyy, parseIsoDateOnly } from '../src/modules/auth/auth.policy';
import { seedRbacAndSuperAdmin } from './seed';
import { seedDevB5Content } from './seedDevAnnouncements';
import { seedDevAttendanceSamples } from './seedDevAttendance';
import { seedDevB4bContent } from './seedDevContent';
import { ensureDevIiMcaTimetable } from './iiMcaDevFixture';
import {
  DEV_SAMPLE_BREAKS,
  DEV_SAMPLE_PERIODS,
  ensureDevPublishedTimetable,
  upsertDemoAccount,
} from './seedDevFixtures';
import { assertSafeDevSeedEnvironment } from './seedDevGuard';

/** Populates generic non-sensitive sample dev fixtures (dept, class, accounts, calendar, timetable, attendance, B4b). */
export async function seedDevSampleData(
  prisma: PrismaClient,
  rawPassword: string,
  uploadDir?: string
) {
  assertSafeDevSeedEnvironment(process.env.NODE_ENV, process.env.DATABASE_URL);
  if (rawPassword.length < 10) {
    throw new Error('DEV_SEED_PASSWORD must be at least 10 characters long');
  }
  await seedRbacAndSuperAdmin(prisma);
  const dob1 = parseIsoDateOnly('2004-05-14')!;
  const dob2 = parseIsoDateOnly('2004-09-22')!;
  const [passwordHash, stu1PasswordHash, stu2PasswordHash] = await Promise.all([
    hashPassword(rawPassword),
    hashPassword(formatDobDdmmyyyy(dob1)),
    hashPassword(formatDobDdmmyyyy(dob2)),
  ]);

  const dept = await prisma.department.upsert({
    where: { code: 'CS-DEMO' },
    update: { name: 'Computer Science (Demo)', isActive: true },
    create: { code: 'CS-DEMO', name: 'Computer Science (Demo)' },
  });

  const cls = await prisma.classSection.upsert({
    where: { departmentId_code: { departmentId: dept.id, code: 'CS-DEMO-A' } },
    update: { name: 'Demo Section A', academicBatch: '2026-2028', semester: 2, isActive: true },
    create: {
      departmentId: dept.id,
      code: 'CS-DEMO-A',
      name: 'Demo Section A',
      academicBatch: '2026-2028',
      semester: 2,
    },
  });

  const hod = await upsertDemoAccount(prisma, {
    email: 'hod.demo@campus.edu',
    fullName: 'Dr. Demo HOD',
    roleCode: 'DEPARTMENT_ADMIN',
    scopeType: 'DEPARTMENT',
    scopeId: dept.id,
    passwordHash,
  });
  const fac1User = await upsertDemoAccount(prisma, {
    email: 'faculty1.demo@campus.edu',
    fullName: 'Prof. Alex Rivera',
    roleCode: 'FACULTY',
    scopeType: 'CAMPUS',
    scopeId: '',
    passwordHash,
    mustRotatePassword: true,
  });
  const fac2User = await upsertDemoAccount(prisma, {
    email: 'faculty2.demo@campus.edu',
    fullName: 'Prof. Priya Nair',
    roleCode: 'FACULTY',
    scopeType: 'CAMPUS',
    scopeId: '',
    passwordHash,
    mustRotatePassword: true,
  });
  const stu1 = await upsertDemoAccount(prisma, {
    email: 'student1.demo@campus.edu',
    fullName: 'Sam Student',
    roleCode: 'STUDENT',
    scopeType: 'CLASS',
    scopeId: cls.id,
    passwordHash: stu1PasswordHash,
    mustRotatePassword: true,
  });
  const stu2 = await upsertDemoAccount(prisma, {
    email: 'student2.demo@campus.edu',
    fullName: 'Maya Student',
    roleCode: 'STUDENT',
    scopeType: 'CLASS',
    scopeId: cls.id,
    passwordHash: stu2PasswordHash,
    mustRotatePassword: true,
  });

  const fac1 = await prisma.facultyProfile.upsert({
    where: { userId: fac1User.id },
    update: { initials: 'AR', designation: 'Assistant Professor' },
    create: {
      userId: fac1User.id,
      staffId: 'FAC-DEMO-01',
      initials: 'AR',
      designation: 'Assistant Professor',
    },
  });
  const fac2 = await prisma.facultyProfile.upsert({
    where: { userId: fac2User.id },
    update: { initials: 'PN', designation: 'Associate Professor' },
    create: {
      userId: fac2User.id,
      staffId: 'FAC-DEMO-02',
      initials: 'PN',
      designation: 'Associate Professor',
    },
  });
  for (const f of [fac1, fac2]) {
    await prisma.facultyDepartment.upsert({
      where: { facultyId_departmentId: { facultyId: f.id, departmentId: dept.id } },
      update: { isPrimary: true },
      create: { facultyId: f.id, departmentId: dept.id, isPrimary: true },
    });
  }

  const studentProfiles = [];
  for (const [stu, roll, dob] of [
    [stu1, 'DEMO2601', dob1],
    [stu2, 'DEMO2602', dob2],
  ] as const) {
    const profile = await prisma.studentProfile.upsert({
      where: { userId: stu.id },
      update: { rollNumber: roll, dateOfBirth: dob, departmentId: dept.id, classId: cls.id },
      create: {
        userId: stu.id,
        rollNumber: roll,
        dateOfBirth: dob,
        departmentId: dept.id,
        classId: cls.id,
      },
    });
    studentProfiles.push(profile);
  }
  const [stu1Profile, stu2Profile] = studentProfiles;

  const configData = {
    dayOrderCycleLength: 6,
    periodsPerDay: 6,
    periodsJson: DEV_SAMPLE_PERIODS,
    breaksJson: DEV_SAMPLE_BREAKS,
  };
  await prisma.timetableConfig.upsert({
    where: { classId: cls.id },
    update: configData,
    create: { classId: cls.id, ...configData },
  });

  const today = new Date();
  for (let i = 0; i < 6; i++) {
    const dt = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i)
    );
    const calData = { dayOrder: (i % 6) + 1, isHoliday: false, updatedByUserId: hod.id };
    await prisma.academicCalendarDay.upsert({
      where: { calendarDate_scopeKey: { calendarDate: dt, scopeKey: 'CAMPUS' } },
      update: calData,
      create: { calendarDate: dt, scopeKey: 'CAMPUS', ...calData },
    });
  }

  const published = await ensureDevPublishedTimetable(prisma, {
    classId: cls.id,
    hodUserId: hod.id,
    fac1Id: fac1.id,
    fac2Id: fac2.id,
  });
  await ensureDevIiMcaTimetable(prisma, {
    departmentId: dept.id,
    hodUserId: hod.id,
  });

  const slotPick = (s: { id: string; periodNumber: number; periodSpan: number }) => ({
    id: s.id,
    periodNumber: s.periodNumber,
    periodSpan: s.periodSpan,
  });
  const cs101Slot = published.slots.find((slot) => slot.courseCode === 'CS101');
  const cs102Slot = published.slots.find((slot) => slot.courseCode === 'CS102L');
  if (cs101Slot && cs102Slot && stu1Profile && stu2Profile) {
    await seedDevAttendanceSamples(prisma, {
      classId: cls.id,
      cs101Slot: slotPick(cs101Slot),
      cs102Slot: slotPick(cs102Slot),
      fac1Id: fac1.id,
      fac1UserId: fac1User.id,
      fac2Id: fac2.id,
      fac2UserId: fac2User.id,
      stu1ProfileId: stu1Profile.id,
      stu2ProfileId: stu2Profile.id,
    });
  }
  if (stu1Profile) {
    await seedDevB4bContent(prisma, {
      classId: cls.id,
      fac1Id: fac1.id,
      fac1UserId: fac1User.id,
      fac2Id: fac2.id,
      fac2UserId: fac2User.id,
      stu1ProfileId: stu1Profile.id,
      stu1UserId: stu1.id,
      uploadDir: uploadDir ?? process.env.UPLOAD_DIR,
    });
    await seedDevB5Content(prisma, {
      departmentId: dept.id,
      classId: cls.id,
      hodUserId: hod.id,
      fac1UserId: fac1User.id,
      fac1ProfileId: fac1.id,
      stu1UserId: stu1.id,
      uploadDir: uploadDir ?? process.env.UPLOAD_DIR,
    });
  }
  return { departmentId: dept.id, classId: cls.id };
}

async function main() {
  assertSafeDevSeedEnvironment(process.env.NODE_ENV, process.env.DATABASE_URL);
  loadEnvFiles();
  assertSafeDevSeedEnvironment(process.env.NODE_ENV, process.env.DATABASE_URL);
  const pw = process.env.DEV_SEED_PASSWORD;
  if (!pw) throw new Error('Set DEV_SEED_PASSWORD before running npm run seed:dev');
  const prisma = new PrismaClient();
  try {
    const res = await seedDevSampleData(prisma, pw);
    console.log(`Dev sample seed complete (dept=${res.departmentId}, class=${res.classId}).`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Dev seed failed:', err);
    process.exit(1);
  });
}
