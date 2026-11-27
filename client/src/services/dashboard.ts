import { api } from './api';
import type { ApiSuccess, DashboardSummary } from '../types/api';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: ['dashboard', 'summary'] as const,
};

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const response = await api.get<ApiSuccess<DashboardSummary>>('/dashboard/summary');
  return response.data.data;
}
