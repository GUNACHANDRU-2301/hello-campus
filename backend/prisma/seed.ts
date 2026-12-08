import { PrismaClient } from '@prisma/client';

import { loadEnvFiles } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from './seedCatalog';

export { SYSTEM_PERMISSIONS, SYSTEM_ROLES };

export interface SeedSuperAdminOptions {
  readonly email: string;
  readonly password: string;
  readonly fullName: string;
}

const WEAK_SEED_MARKERS = ['change-me', 'placeholder', 'example', 'devseed', 'dev-', 'minimum-32'];

export function assertValidSuperAdminSeedInput(
  adminInput: SeedSuperAdminOptions,
  nodeEnv: string | undefined = process.env.NODE_ENV
): void {
  if (adminInput.password.length < 12) {
    throw new Error('SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters long');
  }
  if (nodeEnv === 'production') {
    const lowerEmail = adminInput.email.trim().toLowerCase();
    const lowerPass = adminInput.password.toLowerCase();
    if (
      lowerEmail.endsWith('@campus.edu') ||
      WEAK_SEED_MARKERS.some((m) => lowerPass.includes(m))
    ) {
      throw new Error('Refusing placeholder/demo Super Admin credentials when NODE_ENV=production');
    }
    if (new Set(adminInput.password).size < 8) {
      throw new Error('SEED_SUPER_ADMIN_PASSWORD is too weak for NODE_ENV=production');
    }
  }
}

/** Upserts base roles/permissions and bootstraps a Super Admin account without hardcoded credentials. */
export async function seedRbacAndSuperAdmin(
  prisma: PrismaClient,
  adminInput?: SeedSuperAdminOptions
): Promise<{ readonly seededRoles: number; readonly superAdminId: string | null }> {
  if (adminInput) {
    assertValidSuperAdminSeedInput(adminInput);
  }

  await Promise.all([
    prisma.permission.createMany({
      data: SYSTEM_PERMISSIONS.map((p) => ({ code: p.code, description: p.description })),
      skipDuplicates: true,
    }),
    prisma.role.createMany({
      data: SYSTEM_ROLES.map((r) => ({
        code: r.code,
        displayName: r.displayName,
        description: r.description,
        isSystem: r.isSystem,
        isWebOnly: r.isWebOnly,
      })),
      skipDuplicates: true,
    }),
  ]);

  const [allPerms, allRoles, passwordHash] = await Promise.all([
    prisma.permission.findMany(),
    prisma.role.findMany(),
    adminInput ? hashPassword(adminInput.password) : Promise.resolve(null),
  ]);
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));
  const roleByCode = new Map(allRoles.map((r) => [r.code, r.id]));

  const rpLinks: Array<{ roleId: string; permissionId: string }> = [];
  const systemRoleAllowedPermIds = new Map<string, string[]>();
  for (const roleDef of SYSTEM_ROLES) {
    const roleId = roleByCode.get(roleDef.code);
    if (!roleId) continue;
    const allowedIds: string[] = [];
    for (const permCode of roleDef.permissions) {
      const permissionId = permByCode.get(permCode);
      if (permissionId) {
        rpLinks.push({ roleId, permissionId });
        allowedIds.push(permissionId);
      }
    }
    if (roleDef.isSystem) systemRoleAllowedPermIds.set(roleId, allowedIds);
  }

  for (const [roleId, allowedIds] of systemRoleAllowedPermIds.entries()) {
    await prisma.rolePermission.deleteMany({
      where: { roleId, permissionId: { notIn: allowedIds } },
    });
  }

  if (!adminInput || !passwordHash) {
    await prisma.rolePermission.createMany({ data: rpLinks, skipDuplicates: true });
    return { seededRoles: SYSTEM_ROLES.length, superAdminId: null };
  }

  const normalizedEmail = adminInput.email.trim().toLowerCase();
  const superRoleId = roleByCode.get('SUPER_ADMIN');
  if (!superRoleId) throw new Error('SUPER_ADMIN role not found after seeding');

  const [, user] = await Promise.all([
    prisma.rolePermission.createMany({ data: rpLinks, skipDuplicates: true }),
    prisma.user.upsert({
      where: { email: normalizedEmail },
      update: { fullName: adminInput.fullName, isActive: true },
      create: {
        email: normalizedEmail,
        fullName: adminInput.fullName,
        passwordHash,
        mustRotatePassword: true,
      },
    }),
  ]);

  await Promise.all([
    prisma.userRoleAssignment.upsert({
      where: {
        userId_roleId_scopeType_scopeId: {
          userId: user.id,
          roleId: superRoleId,
          scopeType: 'CAMPUS',
          scopeId: '',
        },
      },
      update: {},
      create: { userId: user.id, roleId: superRoleId, scopeType: 'CAMPUS', scopeId: '' },
    }),
    prisma.authAuditLog.create({
      data: {
        actorUserId: user.id,
        action: 'BOOTSTRAP_SUPER_ADMIN',
        targetType: 'User',
        targetId: user.id,
        metadata: { email: normalizedEmail },
      },
    }),
  ]);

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
