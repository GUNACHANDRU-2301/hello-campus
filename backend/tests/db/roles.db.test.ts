import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { seedRbacAndSuperAdmin } from '../../prisma/seed';
import { createApp } from '../../src/app';
import {
  buildB3TestEnv,
  cleanupB3Records,
  createClass,
  createDept,
  loadSafeTestUrl,
  loginToken,
  provisionAccount,
} from './b3.db.helpers';

describe('Roles Assign & Admin Target Protection Neon DB Tests', () => {
  let prisma: PrismaClient;
  let testDbUrl = '';
  const cleanupDeptCodes: string[] = [];
  const cleanupEmails: string[] = [];

  beforeAll(async () => {
    testDbUrl = loadSafeTestUrl();
    prisma = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    await prisma.$connect();
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    await cleanupB3Records(prisma, cleanupEmails, cleanupDeptCodes);
    await prisma.$disconnect();
  }, 30_000);

  it('enforces target-role admin protection across roles/assign and user lifecycle endpoints on Neon DB', async () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    const mk = (prefix: string) => `roles-${prefix}-${tag}@campus.edu`;
    const [saEmail, caEmail, ca2Email, hodEmail, stuEmail] = [
      mk('sa'),
      mk('ca'),
      mk('ca2'),
      mk('hod'),
      mk('stu'),
    ];
    cleanupEmails.push(saEmail, caEmail, ca2Email, hodEmail, stuEmail);

    await seedRbacAndSuperAdmin(prisma, {
      email: saEmail,
      password: 'RolesSuperAdmin!123',
      fullName: 'Roles SA',
    });
    const saUser = await prisma.user.findUniqueOrThrow({ where: { email: saEmail } });
    const app = createApp({ env: buildB3TestEnv(testDbUrl) });
    const saTok = await loginToken(app, saEmail, 'RolesSuperAdmin!123');

    const deptCode = `RL${tag}`;
    cleanupDeptCodes.push(deptCode);
    const dept = await createDept(app, saTok, deptCode, 'Roles Dept');
    const cls = await createClass(app, saTok, dept.id, `RLC${tag}`, 'Roles Class');

    const [ca1, ca2, hod, stu] = await Promise.all([
      provisionAccount(app, saTok, {
        accountType: 'COLLEGE_ADMIN',
        email: caEmail,
        fullName: 'Roles CA 1',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'COLLEGE_ADMIN',
        email: ca2Email,
        fullName: 'Roles CA 2',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'DEPARTMENT_ADMIN',
        departmentId: dept.id,
        email: hodEmail,
        fullName: 'Roles HOD',
        password: 'Password123!',
      }),
      provisionAccount(app, saTok, {
        accountType: 'STUDENT',
        departmentId: dept.id,
        classId: cls.id,
        rollNumber: `RL-${tag}`,
        dateOfBirth: '2004-05-14',
        email: stuEmail,
        fullName: 'Roles Student',
      }),
    ]);

    const [caTok, hodTok] = await Promise.all([
      loginToken(app, caEmail, 'Password123!'),
      loginToken(app, hodEmail, 'Password123!'),
    ]);

    const assign = (token: string, body: Record<string, unknown>, status: number) =>
      request(app)
        .post('/api/v1/roles/assign')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(status);

    for (const targetUserId of [saUser.id, ca1.id, ca2.id, hod.id]) {
      await assign(
        caTok,
        { targetUserId, roleCode: 'FACULTY', scopeType: 'CAMPUS', scopeId: '' },
        403
      );
      await assign(
        hodTok,
        { targetUserId, roleCode: 'FACULTY', scopeType: 'CAMPUS', scopeId: '' },
        403
      );
    }

    for (const roleCode of ['SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPARTMENT_ADMIN']) {
      await assign(
        caTok,
        { targetUserId: stu.id, roleCode, scopeType: 'CAMPUS', scopeId: '' },
        403
      );
    }

    for (const action of ['unlock', 'reset-password', 'deactivate']) {
      const res = request(app)
        .post(`/api/v1/users/${saUser.id}/${action}`)
        .set('Authorization', `Bearer ${caTok}`);
      await (action === 'reset-password' ? res.send({}) : res).expect(403);
    }

    await assign(
      caTok,
      {
        targetUserId: stu.id,
        roleCode: 'FACULTY',
        scopeType: 'DEPARTMENT',
        scopeId: dept.id,
      },
      200
    );

    await assign(
      saTok,
      {
        targetUserId: hod.id,
        roleCode: 'FACULTY',
        scopeType: 'DEPARTMENT',
        scopeId: dept.id,
      },
      200
    );
  }, 30_000);
});
