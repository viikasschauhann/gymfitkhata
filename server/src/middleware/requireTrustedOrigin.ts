import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

const stateChangingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Cookie-authenticated browser mutations must come from the configured frontend origin. */
export function requireTrustedOrigin(request: Request, response: Response, next: NextFunction): void {
  if (!stateChangingMethods.has(request.method)) {
    next();
    return;
  }

  if (request.get('origin') !== env.CLIENT_ORIGIN) {
    response.status(403).json({
      success: false,
      error: { code: 'UNTRUSTED_ORIGIN', message: 'Request origin is not allowed' },
    });
    return;
  }

  next();
}
