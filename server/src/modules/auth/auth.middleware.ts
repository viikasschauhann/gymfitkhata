import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { findActiveAdminSession } from './auth.service.js';

export interface AdminRequest extends Request {
  admin: { id: string; email: string; role: 'ADMIN' };
}

export async function requireAdmin(request: Request, response: Response, next: NextFunction): Promise<void> {
  const token: unknown = request.cookies?.[env.SESSION_COOKIE_NAME];
  if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
    response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
    return;
  }

  try {
    const admin = await findActiveAdminSession(token);
    if (!admin) {
      response.clearCookie(env.SESSION_COOKIE_NAME, { httpOnly: true, secure: env.APP_ENV === 'production', sameSite: 'lax', path: '/api' });
      response.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
      return;
    }

    (request as AdminRequest).admin = admin;
    next();
  } catch (error) {
    next(error);
  }
}
