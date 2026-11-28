import { env } from '../../config/env.js';
import { appBrand } from '../../config/branding.js';

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const resetUrl = new URL('/reset-password', env.CLIENT_ORIGIN);
  resetUrl.searchParams.set('token', token);

  if (!env.RESEND_API_KEY || !env.AUTH_EMAIL_FROM) {
    // Development-only delivery adapter: keeps the token out of API responses.
    console.info('Development password reset link:', resetUrl.toString());
    return;
  }

  const result = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.AUTH_EMAIL_FROM,
      to: [email],
      subject: `Reset your ${appBrand.displayName} admin password`,
      text: `A password reset was requested for your ${appBrand.displayName} admin account. Use this one-time link within 30 minutes:\n\n${resetUrl.toString()}\n\nIf you did not request this, ignore this email.`,
    }),
    signal: AbortSignal.timeout(8_000),
  });

  if (!result.ok) {
    throw new Error(`Password reset email provider returned HTTP ${result.status}`);
  }
}
