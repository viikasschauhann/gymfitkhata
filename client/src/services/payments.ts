import { api } from './api';
import type { ApiSuccess, PaymentDetail, PaymentListResult, PaymentMethod, RecordPaymentResult } from '../types/api';

export interface PaymentListParams {
  memberId?: string;
  method?: PaymentMethod;
  page: number;
  pageSize: number;
}

export interface RecordPaymentInput {
  memberId: string;
  /** Exact rupee string, e.g. "700" or "450.50". */
  amount: string;
  method: PaymentMethod;
  /** Generated once per payment attempt so a retry can never record the same cash twice. */
  idempotencyKey: string;
  /** ISO instant; omit to use "now" on the server. */
  receivedAt?: string;
  reference?: string;
}

export const paymentKeys = {
  all: ['payments'] as const,
  lists: () => ['payments', 'list'] as const,
  list: (params: PaymentListParams) => ['payments', 'list', params] as const,
  detail: (paymentId: string) => ['payments', 'detail', paymentId] as const,
};

export async function listPayments(params: PaymentListParams): Promise<PaymentListResult> {
  const response = await api.get<ApiSuccess<PaymentListResult>>('/payments', { params });
  return response.data.data;
}

export async function getPayment(paymentId: string): Promise<PaymentDetail> {
  const response = await api.get<ApiSuccess<{ payment: PaymentDetail }>>(`/payments/${encodeURIComponent(paymentId)}`);
  return response.data.data.payment;
}

export async function recordPayment(input: RecordPaymentInput): Promise<RecordPaymentResult> {
  const response = await api.post<ApiSuccess<RecordPaymentResult>>('/payments', input);
  return response.data.data;
}

/** Voids a monthly payment (the record stays, marked voided, with the reason in the audit log). */
export async function voidPayment(paymentId: string, reason: string): Promise<void> {
  await api.post(`/payments/${encodeURIComponent(paymentId)}/corrections`, { reason });
}
