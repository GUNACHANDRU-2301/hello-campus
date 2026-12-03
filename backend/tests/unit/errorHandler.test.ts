import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import pino from 'pino';
import { z } from 'zod';

import { ConflictError } from '../../src/errors/AppError';
import { createErrorHandler } from '../../src/errors/errorHandler';

function mockRes() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  return { res: { status } as unknown as Response, status, json };
}

describe('createErrorHandler', () => {
  const logger = pino({ level: 'silent' });
  const handler = createErrorHandler(logger);
  const req = { requestId: 'req-abc', originalUrl: '/test' } as Request;
  const next = jest.fn() as NextFunction;

  it('maps AppError cleanly with requestId', () => {
    const { res, status, json } = mockRes();
    handler(new ConflictError('Duplicate email'), req, res, next);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      error: { code: 'CONFLICT', message: 'Duplicate email', requestId: 'req-abc' },
    });
  });

  it('maps ZodError into 400 validation details', () => {
    const { res, status, json } = mockRes();
    const parsed = z.object({ email: z.string().email() }).safeParse({ email: 'bad' });
    if (parsed.success) throw new Error('Expected failure');
    handler(parsed.error, req, res, next);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'VALIDATION_ERROR', requestId: 'req-abc' }),
      })
    );
  });

  it('maps Prisma P2002 & P2025 error codes cleanly', () => {
    const { res: res1, status: s1 } = mockRes();
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
    handler(p2002, req, res1, next);
    expect(s1).toHaveBeenCalledWith(409);

    const { res: res2, status: s2 } = mockRes();
    const p2025 = new Prisma.PrismaClientKnownRequestError('Missing', {
      code: 'P2025',
      clientVersion: '6.19.3',
    });
    handler(p2025, req, res2, next);
    expect(s2).toHaveBeenCalledWith(404);
  });

  it('hides unexpected error internals behind 500 envelope', () => {
    const { res, status, json } = mockRes();
    handler(new Error('secret db string leaked'), req, res, next);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId: 'req-abc' },
    });
  });
});
