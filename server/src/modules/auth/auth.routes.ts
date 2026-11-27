import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAdmin } from './auth.middleware.js';
import { currentAdmin, forgotPassword, login, logout, resetPassword } from './auth.controller.js';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { code: 'LOGIN_RATE_LIMITED', message: 'Too many login attempts. Try again later.' } },
});

const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RESET_RATE_LIMITED', message: 'Too many reset requests. Try again later.' } },
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RESET_RATE_LIMITED', message: 'Too many reset attempts. Try again later.' } },
});

authRouter.post('/login', loginLimiter, login);
authRouter.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
authRouter.post('/reset-password', resetPasswordLimiter, resetPassword);
authRouter.get('/me', requireAdmin, currentAdmin);
authRouter.post('/logout', requireAdmin, logout);
