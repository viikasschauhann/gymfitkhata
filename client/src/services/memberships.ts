import { api } from './api';
import type { ApiSuccess, MembershipPlan, MembershipRecord, MembershipSummary, MembershipTermSummary, PaymentMethod } from '../types/api';

export interface PlanPaymentInput {
  amount: string;
  method: PaymentMethod;
  idempotencyKey: string;
  receivedAt?: string;
  reference?: string;
}

export interface StartMembershipInput {
  plan: MembershipPlan;
  startDate: string;
  payment?: PlanPaymentInput;
}

export interface RenewMembershipInput {
  plan: MembershipPlan;
  payment?: PlanPaymentInput;
}

export interface StartMembershipResult {
  membership: MembershipSummary;
  term: MembershipTermSummary;
}

export interface RenewMembershipResult {
  membershipId: string;
  term: MembershipTermSummary;
}

export const membershipKeys = {
  all: ['memberships'] as const,
  member: (memberId: string) => ['memberships', 'member', memberId] as const,
};

export async function listMemberMemberships(memberId: string): Promise<MembershipRecord[]> {
  const response = await api.get<ApiSuccess<{ memberships: MembershipRecord[] }>>(`/members/${encodeURIComponent(memberId)}/memberships`);
  return response.data.data.memberships;
}

export async function startMembership(memberId: string, input: StartMembershipInput): Promise<StartMembershipResult> {
  const response = await api.post<ApiSuccess<StartMembershipResult>>(`/members/${encodeURIComponent(memberId)}/memberships`, input);
  return response.data.data;
}

export async function renewMembership(membershipId: string, input: RenewMembershipInput): Promise<RenewMembershipResult> {
  const response = await api.post<ApiSuccess<RenewMembershipResult>>(`/memberships/${encodeURIComponent(membershipId)}/renew`, input);
  return response.data.data;
}
