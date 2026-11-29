import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { createAdminSession, requestAdminPasswordReset, resetAdminPassword, revokeAdminSession } from './auth.service.js';
import { forgotPasswordSchema, loginSchema, resetPasswordSchema } from './auth.schemas.js';
import type { AdminRequest } from './auth.middleware.js';

const sessionCookieOptions = {
  httpOnly: true,
  secure: env.APP_ENV === 'production',
  // The frontend and API use different Vercel hosts in production. Browsers
  // require SameSite=None; Secure for credentialed cross-site API requests.
  sameSite: env.APP_ENV === 'production' ? ('none' as const) : ('lax' as const),
  path: '/api',
};

export async function login(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Enter a valid email and password' } });
    return;
  }

  try {
    const session = await createAdminSession(parsed.data);
    if (!session) {
      response.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
      return;
    }

    response.cookie(env.SESSION_COOKIE_NAME, session.token, {
      ...sessionCookieOptions,
      expires: session.expiresAt,
    });
    response.status(200).json({ success: true, data: { user: session.admin } });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = forgotPasswordSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Enter a valid email address' } });
    return;
  }

  try {
    await requestAdminPasswordReset(parsed.data.email);
    response.status(202).json({
      success: true,
      data: { message: 'If an admin account matches that email, password reset instructions will be sent.' },
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = resetPasswordSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Provide a valid reset token and a password of at least 10 characters' } });
    return;
  }

  try {
    const reset = await resetAdminPassword(parsed.data.token, parsed.data.password);
    if (!reset) {
      response.status(400).json({ success: false, error: { code: 'INVALID_RESET_TOKEN', message: 'This password reset link is invalid or expired. Request a new one.' } });
      return;
    }
    response.status(200).json({ success: true, data: { passwordReset: true } });
  } catch (error) {
    next(error);
  }
}

export function currentAdmin(request: Request, response: Response): void {
  const { id, email, role } = (request as AdminRequest).admin;
  response.status(200).json({ success: true, data: { user: { id, email, role } } });
}

export async function logout(request: Request, response: Response, next: NextFunction): Promise<void> {
  const token: unknown = request.cookies?.[env.SESSION_COOKIE_NAME];
  try {
    if (typeof token === 'string' && token.length <= 128) await revokeAdminSession(token);
    response.clearCookie(env.SESSION_COOKIE_NAME, sessionCookieOptions);
    response.status(200).json({ success: true, data: { loggedOut: true } });
  } catch (error) {
    next(error);
  }
}
