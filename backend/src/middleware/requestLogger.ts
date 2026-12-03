import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import pinoHttp from 'pino-http';

import { generateUuid } from '../lib/crypto';

/** Attaches X-Request-Id correlation IDs and structured pino-http request logs. */
export function createRequestLoggerMiddleware(logger: Logger) {
  const httpLogger = pinoHttp({
    logger,
    genReqId: (req) => {
      const headerId = req.headers['x-request-id'];
      if (typeof headerId === 'string' && headerId.trim().length > 0 && headerId.length <= 128) {
        return headerId.trim();
      }
      return generateUuid();
    },
    customProps: (req) => ({ requestId: req.id }),
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    httpLogger(req, res, () => {
      const id = typeof req.id === 'string' ? req.id : generateUuid();
      req.requestId = id;
      res.setHeader('X-Request-Id', id);
      next();
    });
  };
}
