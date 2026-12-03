import { PrismaClient } from '@prisma/client';

import { loadEnvFiles } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';

export const SYSTEM_PERMISSIONS = [
  { code: 'auth:self', description: 'Read own profile and manage own sessions' },
  { code: 'roles:read', description: 'View role and permission catalog' },
  { code: 'roles:write', description: 'Create custom extensible roles' },
  { code: 'roles:assign', description: 'Assign or revoke scoped user roles' },
  { code: 'users:read', description: 'View campus or department user accounts' },
  { code: 'users:write', description: 'Create students, faculty, and department staff' },
  { code: 'departments:read', description: 'View departments' },
  { code: 'departments:write', description: 'Create and update departments' },
  { code: 'classes:read', description: 'View classes within allowed scope' },
  { code: 'classes:write', description: 'Create and manage classes within allowed scope' },
  { code: 'calendar:read', description: 'Read academic day-order calendar' },
  { code: 'calendar:write', description: 'Set academic day-order calendar dates' },
  { code: 'timetable:read_published', description: 'Read published timetables and config' },
  { code: 'timetable:manage', description: 'Draft, edit, configure, and publish timetables' },
  { code: 'attendance:read_own', description: 'Read own student attendance summary' },
  {
    code: 'attendance:mark',
    description: 'Mark and edit attendance for own timetable slots within 24h',
  },
  {
    code: 'attendance:correct',
    description: 'Audit and correct class attendance post-window (HOD/Admin)',
  },
  { code: 'audit:read', description: 'View security and authorization audit logs' },
] as const;

export const SYSTEM_ROLES = [
  {
    code: 'STUDENT',
    displayName: 'Student',
    description: 'Enrolled student mobile access',
    isSystem: true,
    isWebOnly: false,
    permissions: ['auth:self', 'calendar:read', 'timetable:read_published', 'attendance:read_own'],
  },
  {
    code: 'FACULTY',
    displayName: 'Faculty',
    description: 'Teaching faculty mobile access',
    isSystem: true,
    isWebOnly: false,
    permissions: ['auth:self', 'calendar:read', 'timetable:read_published', 'attendance:mark'],
  },
  {
    code: 'DEPARTMENT_ADMIN',
    displayName: 'Department Admin (HOD)',
    description: 'Head of Department scoped administration',
    isSystem: true,
    isWebOnly: true,
    permissions: [
      'auth:self',
      'roles:read',
      'users:read',
      'users:write',
      'departments:read',
      'classes:read',
      'classes:write',
      'calendar:read',
      'calendar:write',
      'timetable:read_published',
      'timetable:manage',
      'attendance:correct',
    ],
  },
  {
    code: 'COLLEGE_ADMIN',
    displayName: 'College Admin',
    description: 'Institution-wide administration via web portal',
    isSystem: true,
    isWebOnly: true,
    permissions: [
      'auth:self',
      'roles:read',
      'roles:assign',
      'users:read',
      'users:write',
      'departments:read',
      'departments:write',
      'classes:read',
      'classes:write',
      'calendar:read',
      'calendar:write',
      'timetable:read_published',
      'timetable:manage',
      'attendance:correct',
      'audit:read',
    ],
  },
  {
    code: 'SUPER_ADMIN',
    displayName: 'Super Admin',
    description: 'Platform-wide governance, role definitions, and bootstrapping',
    isSystem: true,
    isWebOnly: true,
    permissions: [
      'auth:self',
      'roles:read',
      'roles:write',
      'roles:assign',
      'users:read',
      'users:write',
      'departments:read',
      'departments:write',
      'classes:read',
      'classes:write',
      'calendar:read',
      'calendar:write',
      'timetable:read_published',
      'timetable:manage',
      'attendance:correct',
      'audit:read',
    ],
  },
] as const;

export interface SeedSuperAdminOptions {
  readonly email: string;
  readonly password: string;
  readonly fullName: string;
}

/** Upserts base roles/permissions and bootstraps a Super Admin account without hardcoded credentials. */
export async function seedRbacAndSuperAdmin(
  prisma: PrismaClient,
  adminInput?: SeedSuperAdminOptions
): Promise<{ readonly seededRoles: number; readonly superAdminId: string | null }> {
  await prisma.permission.createMany({
    data: SYSTEM_PERMISSIONS.map((p) => ({ code: p.code, description: p.description })),
    skipDuplicates: true,
  });

  await prisma.role.createMany({
    data: SYSTEM_ROLES.map((r) => ({
      code: r.code,
      displayName: r.displayName,
      description: r.description,
      isSystem: r.isSystem,
      isWebOnly: r.isWebOnly,
    })),
    skipDuplicates: true,
  });

  const [allPerms, allRoles] = await Promise.all([
    prisma.permission.findMany(),
    prisma.role.findMany(),
  ]);
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));
  const roleByCode = new Map(allRoles.map((r) => [r.code, r.id]));

  const rpLinks: Array<{ roleId: string; permissionId: string }> = [];
  for (const roleDef of SYSTEM_ROLES) {
    const roleId = roleByCode.get(roleDef.code);
    if (!roleId) continue;
    for (const permCode of roleDef.permissions) {
      const permissionId = permByCode.get(permCode);
      if (permissionId) rpLinks.push({ roleId, permissionId });
    }
  }
  await prisma.rolePermission.createMany({ data: rpLinks, skipDuplicates: true });

  if (!adminInput) {
    return { seededRoles: SYSTEM_ROLES.length, superAdminId: null };
  }
  if (adminInput.password.length < 12) {
    throw new Error('SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters long');
  }

  const normalizedEmail = adminInput.email.trim().toLowerCase();
  const passwordHash = await hashPassword(adminInput.password);
  const superRole = await prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });

  const user = await prisma.user.upsert({
    where: { email: normalizedEmail },
    update: { fullName: adminInput.fullName, isActive: true },
    create: {
      email: normalizedEmail,
      fullName: adminInput.fullName,
      passwordHash,
      mustRotatePassword: true,
    },
  });

  await prisma.userRoleAssignment.upsert({
    where: {
      userId_roleId_scopeType_scopeId: {
        userId: user.id,
        roleId: superRole.id,
        scopeType: 'CAMPUS',
        scopeId: '',
      },
    },
    update: {},
    create: { userId: user.id, roleId: superRole.id, scopeType: 'CAMPUS', scopeId: '' },
  });

  await prisma.authAuditLog.create({
    data: {
      actorUserId: user.id,
      action: 'BOOTSTRAP_SUPER_ADMIN',
      targetType: 'User',
      targetId: user.id,
      metadata: { email: normalizedEmail },
    },
  });

  return { seededRoles: SYSTEM_ROLES.length, superAdminId: user.id };
}

async function main() {
  loadEnvFiles();
  const email = process.env.SEED_SUPER_ADMIN_EMAIL;
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  const fullName = process.env.SEED_SUPER_ADMIN_NAME ?? 'Platform Super Admin';

  if (!email || !password) {
    throw new Error(
      'Set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD before running seed:super-admin'
    );
  }

  const prisma = new PrismaClient();
  try {
    const result = await seedRbacAndSuperAdmin(prisma, { email, password, fullName });
    console.log(
      `Seeded ${result.seededRoles} system roles and Super Admin (${result.superAdminId ?? 'none'}).`
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Super Admin seed failed:', err);
    process.exit(1);
  });
}
