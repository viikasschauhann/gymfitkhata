import type { NextFunction, Request, Response } from 'express';
import type { AdminRequest } from '../auth/auth.middleware.js';
import { sendValidationError } from '../../utils/validation.js';
import { correctPaymentSchema, listPaymentsQuerySchema, paymentIdSchema, recordPaymentSchema } from './payments.schemas.js';
import { correctMonthlyPayment, getPayment, listPayments, PaymentOperationError, recordMonthlyPayment } from './payments.service.js';

function handlePaymentError(error: unknown, response: Response, next: NextFunction): void {
  if (error instanceof PaymentOperationError) {
    response.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  next(error);
}

function readPaymentId(request: Request, response: Response): string | null {
  const parsed = paymentIdSchema.safeParse(request.params.paymentId);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_PAYMENT_ID', message: 'Payment ID is invalid' } });
    return null;
  }
  return parsed.data;
}

export async function postPayment(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = recordPaymentSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error, 'Provide a valid member, positive amount, payment method, and idempotency key');
    return;
  }
  try {
    const result = await recordMonthlyPayment(parsed.data, (request as AdminRequest).admin.id);
    response.status(result.replayed ? 200 : 201).json({ success: true, data: result });
  } catch (error) {
    handlePaymentError(error, response, next);
  }
}

export async function getPayments(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = listPaymentsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_QUERY', message: 'Payment filters or pagination are invalid' } });
    return;
  }
  try {
    response.status(200).json({ success: true, data: await listPayments(parsed.data) });
  } catch (error) {
    next(error);
  }
}

export async function getPaymentById(request: Request, response: Response, next: NextFunction): Promise<void> {
  const paymentId = readPaymentId(request, response);
  if (!paymentId) return;
  try {
    const payment = await getPayment(paymentId);
    if (!payment) {
      response.status(404).json({ success: false, error: { code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' } });
      return;
    }
    response.status(200).json({ success: true, data: { payment } });
  } catch (error) {
    next(error);
  }
}

export async function postPaymentCorrection(request: Request, response: Response, next: NextFunction): Promise<void> {
  const paymentId = readPaymentId(request, response);
  if (!paymentId) return;
  const parsed = correctPaymentSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error, 'Provide a correction reason of at least five characters', 'INVALID_CORRECTION');
    return;
  }
  try {
    const payment = await correctMonthlyPayment(paymentId, parsed.data.reason, (request as AdminRequest).admin.id);
    response.status(200).json({ success: true, data: { payment } });
  } catch (error) {
    handlePaymentError(error, response, next);
  }
}
