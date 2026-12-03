import type { NextFunction, Request, Response } from 'express';

import { ForbiddenError, UnauthorizedError } from '../../src/errors/AppError';
import {
  hasAllPermissions,
  hasAnyRole,
  requirePermissions,
  requireRoles,
} from '../../src/middleware/rbacMiddleware';

describe('RBAC helpers & middleware', () => {
  it('evaluates role and permission membership strictly', () => {
    expect(hasAnyRole(['STUDENT'], ['FACULTY', 'SUPER_ADMIN'])).toBe(false);
    expect(hasAnyRole(['DEPARTMENT_ADMIN', 'FACULTY'], ['DEPARTMENT_ADMIN'])).toBe(true);
    expect(hasAllPermissions(['auth:self', 'roles:read'], ['roles:read'])).toBe(true);
    expect(hasAllPermissions(['auth:self'], ['roles:write'])).toBe(false);
  });

  it('rejects unauthenticated requests with 401 and unauthorized roles with 403', () => {
    const nextUnauth = jest.fn() as jest.MockedFunction<NextFunction>;
    requireRoles('SUPER_ADMIN')({} as Request, {} as Response, nextUnauth);
    expect(nextUnauth.mock.calls[0]?.[0]).toBeInstanceOf(UnauthorizedError);

    const nextForbidden = jest.fn() as jest.MockedFunction<NextFunction>;
    const req = {
      headers: { 'x-user-role': 'SUPER_ADMIN' },
      body: { role: 'SUPER_ADMIN' },
      authUser: {
        id: 'u1',
        email: 's@campus.edu',
        fullName: 'Student User',
        isActive: true,
        tokenVersion: 0,
        mustRotatePassword: false,
        roles: ['STUDENT'],
        permissions: ['auth:self'],
        assignments: [],
      },
    } as unknown as Request;

    requirePermissions('roles:write')(req, {} as Response, nextForbidden);
    expect(nextForbidden.mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);
  });
});
