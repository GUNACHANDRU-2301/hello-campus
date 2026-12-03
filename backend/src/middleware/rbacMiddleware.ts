import type { NextFunction, Request, Response } from 'express';

import { ForbiddenError, UnauthorizedError } from '../errors/AppError';

/** Checks whether authenticated user holds at least one required role code (from DB, never client). */
export function hasAnyRole(userRoles: readonly string[], allowedRoles: readonly string[]): boolean {
  if (allowedRoles.length === 0) return false;
  const set = new Set(userRoles);
  return allowedRoles.some((role) => set.has(role));
}

/** Checks whether authenticated user holds all required permission codes (from DB, never client). */
export function hasAllPermissions(
  userPermissions: readonly string[],
  requiredPermissions: readonly string[]
): boolean {
  if (requiredPermissions.length === 0) return true;
  const set = new Set(userPermissions);
  return requiredPermissions.every((perm) => set.has(perm));
}

/** Checks whether authenticated user holds at least one listed permission code. */
export function hasAnyPermission(
  userPermissions: readonly string[],
  allowedPermissions: readonly string[]
): boolean {
  if (allowedPermissions.length === 0) return false;
  const set = new Set(userPermissions);
  return allowedPermissions.some((perm) => set.has(perm));
}

/** Express guard enforcing that `req.authUser` holds at least one of the listed role codes. */
export function requireRoles(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new UnauthorizedError());
      return;
    }
    if (!hasAnyRole(req.authUser.roles, allowedRoles)) {
      next(new ForbiddenError('Insufficient role privileges'));
      return;
    }
    next();
  };
}

/** Express guard enforcing that `req.authUser` holds every specified permission code. */
export function requirePermissions(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new UnauthorizedError());
      return;
    }
    if (!hasAllPermissions(req.authUser.permissions, requiredPermissions)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }
    next();
  };
}

/** Express guard enforcing that `req.authUser` holds at least one specified permission code. */
export function requireAnyPermission(...allowedPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new UnauthorizedError());
      return;
    }
    if (!hasAnyPermission(req.authUser.permissions, allowedPermissions)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }
    next();
  };
}
