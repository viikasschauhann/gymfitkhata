import { Router } from 'express';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getPaymentById, getPayments, postPayment, postPaymentCorrection } from './payments.controller.js';

export const paymentsRouter = Router();
paymentsRouter.use(requireAdmin);
paymentsRouter.get('/', getPayments);
paymentsRouter.post('/', postPayment);
paymentsRouter.get('/:paymentId', getPaymentById);
paymentsRouter.post('/:paymentId/corrections', postPaymentCorrection);
