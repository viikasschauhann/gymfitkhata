import 'dotenv/config';
import { z } from 'zod';

const optionalConfiguredString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.url().default('http://localhost:5173'),
  APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url().refine((value) => value.startsWith('postgresql://') || value.startsWith('postgres://'), 'DATABASE_URL must be a PostgreSQL connection URL'),
  SESSION_COOKIE_NAME: z.string().min(1).default('gymtrack.sid'),
  RESEND_API_KEY: optionalConfiguredString,
  AUTH_EMAIL_FROM: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().min(3).optional(),
  ),
}).superRefine((values, context) => {
  if (values.APP_ENV === 'production' && (!values.RESEND_API_KEY || !values.AUTH_EMAIL_FROM)) {
    context.addIssue({ code: 'custom', message: 'RESEND_API_KEY and AUTH_EMAIL_FROM are required in production' });
  }
  if (Boolean(values.RESEND_API_KEY) !== Boolean(values.AUTH_EMAIL_FROM)) {
    context.addIssue({ code: 'custom', message: 'Configure both RESEND_API_KEY and AUTH_EMAIL_FROM to enable email delivery' });
  }
});

export const env = environmentSchema.parse(process.env);
