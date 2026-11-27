import { api } from './api';
import type { ApiSuccess, Member, MemberDetail, MemberListResult, MemberStatus } from '../types/api';

export interface MemberListParams {
  search?: string;
  status?: MemberStatus;
  page: number;
  pageSize: number;
}

export interface MemberInput {
  fullName: string;
  phone: string;
  notes?: string | null;
}

export const memberKeys = {
  all: ['members'] as const,
  lists: () => ['members', 'list'] as const,
  list: (params: MemberListParams) => ['members', 'list', params] as const,
  detail: (memberId: string) => ['members', 'detail', memberId] as const,
};

export async function listMembers(params: MemberListParams): Promise<MemberListResult> {
  const response = await api.get<ApiSuccess<MemberListResult>>('/members', { params });
  return response.data.data;
}

export async function getMember(memberId: string): Promise<MemberDetail> {
  const response = await api.get<ApiSuccess<{ member: MemberDetail }>>(`/members/${encodeURIComponent(memberId)}`);
  return response.data.data.member;
}

export async function createMember(input: MemberInput): Promise<Member> {
  const response = await api.post<ApiSuccess<{ member: Member }>>('/members', input);
  return response.data.data.member;
}

export async function updateMember(memberId: string, input: Partial<MemberInput>): Promise<Member> {
  const response = await api.patch<ApiSuccess<{ member: Member }>>(`/members/${encodeURIComponent(memberId)}`, input);
  return response.data.data.member;
}

export async function updateMemberStatus(memberId: string, status: MemberStatus): Promise<Member> {
  const response = await api.patch<ApiSuccess<{ member: Member }>>(`/members/${encodeURIComponent(memberId)}/status`, { status });
  return response.data.data.member;
}
