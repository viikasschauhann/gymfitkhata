
import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requireTrustedOrigin } from './middleware/requireTrustedOrigin.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { membersRouter } from './modules/members/members.routes.js';
import { memberMembershipsRouter, membershipsRouter } from './modules/memberships/memberships.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { billingRouter, dashboardRouter } from './modules/billing/billing.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(requireTrustedOrigin);

app.use('/api/auth', authRouter);
app.use('/api/members', membersRouter);
app.use('/api/members/:memberId/memberships', memberMembershipsRouter);
app.use('/api/memberships', membershipsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/billing', billingRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/health', healthRouter);

app.use((_request, response) => {
  response.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found'
    }
  });
});

app.use(errorHandler);

// Default export for Vercel deployment
export default app;
