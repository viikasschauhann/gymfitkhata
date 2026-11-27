import type { NextFunction, Request, Response } from 'express';
import { duePaymentsQuerySchema } from './billing.schemas.js';
import { getDashboardSummary, listDuePayments } from './billing.service.js';

export async function getDuePayments(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = duePaymentsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_QUERY', message: 'Due payment filter or pagination is invalid' } });
    return;
  }
  try {
    response.status(200).json({ success: true, data: await listDuePayments(parsed.data) });
  } catch (error) {
    next(error);
  }
}

export async function getDashboard(_request: Request, response: Response, next: NextFunction): Promise<void> {
  try {
    response.status(200).json({ success: true, data: await getDashboardSummary() });
  } catch (error) {
    next(error);
  }
}
