import axios from 'axios';
import type { ApiSuccess } from '../types/api';

export type { ApiSuccess } from '../types/api';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 8_000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

let unauthorizedHandler: (() => void) | null = null;

/** Registers what to do when a protected request reports an expired or revoked session. */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    // Auth endpoints manage their own 401s (wrong password, session check in RequireAuth).
    if (axios.isAxiosError(error) && error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) {
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  },
);

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
}

export interface AuthUser {
  id: string;
  email: string;
  role: 'ADMIN';
}

export async function login(input: { email: string; password: string }): Promise<AuthUser> {
  const response = await api.post<ApiSuccess<{ user: AuthUser }>>('/auth/login', input);
  return response.data.data.user;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await api.get<ApiSuccess<{ user: AuthUser }>>('/auth/me');
  return response.data.data.user;
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

export async function requestPasswordReset(email: string): Promise<void> {
  await api.post('/auth/forgot-password', { email });
}

export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  await api.post('/auth/reset-password', input);
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await api.get<ApiSuccess<HealthResponse>>('/health');
  return response.data.data;
}
