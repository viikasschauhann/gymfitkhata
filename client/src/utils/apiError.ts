import axios from 'axios';
import type { ApiFailure } from '../types/api';

/** The server's user-facing error message, or a fallback for network/unknown failures. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<Partial<ApiFailure>>(error)) {
    return error.response?.data?.error?.message ?? fallback;
  }
  return fallback;
}

/** The server's stable error code (e.g. MEMBER_CONFLICT), when present. */
export function apiErrorCode(error: unknown): string | undefined {
  if (axios.isAxiosError<Partial<ApiFailure>>(error)) return error.response?.data?.error?.code;
  return undefined;
}

/** Per-field validation messages from a 400 response, e.g. { phone: 'Enter a valid ...' }. */
export function apiErrorFields(error: unknown): Record<string, string> {
  if (axios.isAxiosError<Partial<ApiFailure>>(error)) return error.response?.data?.error?.fields ?? {};
  return {};
}

export function apiErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}
