import { Router } from 'express';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getDashboard, getDuePayments } from './billing.controller.js';

export const billingRouter = Router();
billingRouter.use(requireAdmin);
billingRouter.get('/due', getDuePayments);

export const dashboardRouter = Router();
dashboardRouter.use(requireAdmin);
dashboardRouter.get('/summary', getDashboard);
