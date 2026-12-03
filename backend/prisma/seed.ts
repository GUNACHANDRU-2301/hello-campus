import { PrismaClient } from '@prisma/client';

import { loadEnvFiles } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';

export const SYSTEM_PERMISSIONS = [
  { code: 'auth:self', description: 'Read own profile and manage own sessions' },
  { code: 'roles:read', description: 'View role and permission catalog' },
  { code: 'roles:write', description: 'Create custom extensible roles' },
  { code: 'roles:assign', description: 'Assign or revoke scoped user roles' },
  { code: 'users:read', description: 'View campus user accounts' },
  { code: 'audit:read', description: 'View security and authorization audit logs' },
] as const;

export const SYSTEM_ROLES = [
  {
    code: 'STUDENT',
    displayName: 'Student',
    description: 'Enrolled student mobile access',
    isSystem: true,
    isWebOnly: false,
    permissions: ['auth:self'],
  },
  {
    code: 'FACULTY',
    displayName: 'Faculty',
    description: 'Teaching faculty mobile access',
    isSystem: true,
    isWebOnly: false,
    permissions: ['auth:self'],
  },
  {
    code: 'DEPARTMENT_ADMIN',
    displayName: 'Department Admin (HOD)',
    description: 'Head of Department scoped administration',
    isSystem: true,
    isWebOnly: true,
    permissions: ['auth:self', 'roles:read', 'users:read'],
  },
  {
    code: 'COLLEGE_ADMIN',
    displayName: 'College Admin',
    description: 'Institution-wide administration via web portal',
    isSystem: true,
    isWebOnly: true,
    permissions: ['auth:self', 'roles:read', 'roles:assign', 'users:read', 'audit:read'],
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
  for (const perm of SYSTEM_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { description: perm.description },
      create: { code: perm.code, description: perm.description },
    });
  }

  for (const roleDef of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        displayName: roleDef.displayName,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        isWebOnly: roleDef.isWebOnly,
      },
      create: {
        code: roleDef.code,
        displayName: roleDef.displayName,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        isWebOnly: roleDef.isWebOnly,
      },
    });

    const perms = await prisma.permission.findMany({
      where: { code: { in: [...roleDef.permissions] } },
    });
    for (const perm of perms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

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
    create: {
      userId: user.id,
      roleId: superRole.id,
      scopeType: 'CAMPUS',
      scopeId: '',
    },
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
