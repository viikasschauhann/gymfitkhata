import type { Response } from 'express';
import type { z } from 'zod';

/**
 * 400 response naming the first problem and listing one message per invalid field,
 * e.g. { code: 'INVALID_REQUEST', message: '...', fields: { amount: '...' } }.
 */
export function sendValidationError(response: Response, error: z.ZodError, fallback: string, code = 'INVALID_REQUEST'): void {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && !fields[field]) fields[field] = issue.message;
  }
  const message = Object.values(fields)[0] ?? error.issues[0]?.message ?? fallback;
  response.status(400).json({ success: false, error: { code, message, fields } });
}
