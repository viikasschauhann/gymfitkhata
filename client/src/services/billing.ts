import { api } from './api';
import type { ApiSuccess, DuePeriodListResult } from '../types/api';

export const billingKeys = {
  all: ['billing'] as const,
  memberDues: (memberId: string) => ['billing', 'due', 'member', memberId] as const,
  dueList: (window: DuePaymentsWindow, page: number, pageSize: number) => ['billing', 'due', 'list', window, page, pageSize] as const,
};

export type DuePaymentsWindow = 'OVERDUE' | 'TODAY' | 'UPCOMING' | 'ALL';

export async function listDuePayments(params: { window: DuePaymentsWindow; page: number; pageSize: number }): Promise<DuePeriodListResult> {
  const response = await api.get<ApiSuccess<DuePeriodListResult>>('/billing/due', { params });
  return response.data.data;
}

/**
 * Every unpaid or part-paid billing period for one member: overdue, due today and upcoming (the server keeps
 * roughly the next year of monthly periods). Three-month package months and voided periods are excluded.
 */
export async function listMemberDues(memberId: string): Promise<DuePeriodListResult> {
  const response = await api.get<ApiSuccess<DuePeriodListResult>>('/billing/due', {
    params: { memberId, window: 'ALL', pageSize: 100 },
  });
  return response.data.data;
}
