import type { PrismaClient } from '@prisma/client';

export const DEV_SAMPLE_PERIODS = [
  { periodNumber: 1, startTime: '09:00', endTime: '09:50' },
  { periodNumber: 2, startTime: '09:50', endTime: '10:40' },
  { periodNumber: 3, startTime: '10:40', endTime: '11:30' },
  { periodNumber: 4, startTime: '11:50', endTime: '12:40' },
  { periodNumber: 5, startTime: '12:40', endTime: '13:30' },
  { periodNumber: 6, startTime: '13:30', endTime: '14:20' },
];

export const DEV_SAMPLE_BREAKS = [
  { afterPeriod: 3, label: 'Lunch', durationLabel: '20 min', startTime: '11:30', endTime: '11:50' },
];

export async function upsertDemoAccount(
  prisma: PrismaClient,
  opts: {
    email: string;
    fullName: string;
    roleCode: string;
    scopeType: string;
    scopeId: string;
    passwordHash: string;
  }
) {
  const user = await prisma.user.upsert({
    where: { email: opts.email },
    update: { fullName: opts.fullName, passwordHash: opts.passwordHash, isActive: true },
    create: { email: opts.email, fullName: opts.fullName, passwordHash: opts.passwordHash },
  });
  const role = await prisma.role.findUniqueOrThrow({ where: { code: opts.roleCode } });
  await prisma.userRoleAssignment.upsert({
    where: {
      userId_roleId_scopeType_scopeId: {
        userId: user.id,
        roleId: role.id,
        scopeType: opts.scopeType,
        scopeId: opts.scopeId,
      },
    },
    update: {},
    create: {
      userId: user.id,
      roleId: role.id,
      scopeType: opts.scopeType,
      scopeId: opts.scopeId,
    },
  });
  return user;
}
