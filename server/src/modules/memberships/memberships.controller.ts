import type { NextFunction, Request, Response } from 'express';
import type { AdminRequest } from '../auth/auth.middleware.js';
import { membershipIdSchema, renewMembershipSchema, startMembershipSchema, terminateMembershipSchema } from './memberships.schemas.js';
import { getMembership, listMemberMemberships, MembershipOperationError, renewMembership, startMembership, terminateMembership } from './memberships.service.js';

function sendMembershipError(error: unknown, response: Response, next: NextFunction): void {
  if (error instanceof MembershipOperationError) {
    response.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
    return;
  }
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (code === 'P2002' || code === '23505') {
    response.status(409).json({ success: false, error: { code: 'DUPLICATE_REQUEST', message: 'This membership or payment request has already been recorded' } });
    return;
  }
  next(error);
}

function readId(value: unknown, label: string, response: Response): string | null {
  const parsed = membershipIdSchema.safeParse(value);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_ID', message: `${label} ID is invalid` } });
    return null;
  }
  return parsed.data;
}

export async function getMemberMemberships(request: Request, response: Response, next: NextFunction): Promise<void> {
  const memberId = readId(request.params.memberId, 'Member', response);
  if (!memberId) return;
  try {
    const memberships = await listMemberMemberships(memberId);
    if (!memberships) {
      response.status(404).json({ success: false, error: { code: 'MEMBER_NOT_FOUND', message: 'Member not found' } });
      return;
    }
    response.status(200).json({ success: true, data: { memberships } });
  } catch (error) {
    next(error);
  }
}

export async function postMembership(request: Request, response: Response, next: NextFunction): Promise<void> {
  const memberId = readId(request.params.memberId, 'Member', response);
  if (!memberId) return;
  const parsed = startMembershipSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Select a plan, provide a valid start date, and pay the full amount for the three-month plan' } });
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(201).json({ success: true, data: await startMembership(memberId, parsed.data, adminId) });
  } catch (error) {
    sendMembershipError(error, response, next);
  }
}

export async function getMembershipById(request: Request, response: Response, next: NextFunction): Promise<void> {
  const membershipId = readId(request.params.membershipId, 'Membership', response);
  if (!membershipId) return;
  try {
    const membership = await getMembership(membershipId);
    if (!membership) {
      response.status(404).json({ success: false, error: { code: 'MEMBERSHIP_NOT_FOUND', message: 'Membership not found' } });
      return;
    }
    response.status(200).json({ success: true, data: { membership } });
  } catch (error) {
    next(error);
  }
}

export async function postMembershipRenewal(request: Request, response: Response, next: NextFunction): Promise<void> {
  const membershipId = readId(request.params.membershipId, 'Membership', response);
  if (!membershipId) return;
  const parsed = renewMembershipSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Select monthly or the fully paid three-month plan' } });
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(201).json({ success: true, data: await renewMembership(membershipId, parsed.data, adminId) });
  } catch (error) {
    sendMembershipError(error, response, next);
  }
}

export async function postMembershipTermination(request: Request, response: Response, next: NextFunction): Promise<void> {
  const membershipId = readId(request.params.membershipId, 'Membership', response);
  if (!membershipId) return;
  const parsed = terminateMembershipSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Provide an effective date and explicitly select the supported NO_REFUND policy' } });
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(200).json({ success: true, data: { membership: await terminateMembership(membershipId, parsed.data.effectiveDate, adminId) } });
  } catch (error) {
    sendMembershipError(error, response, next);
  }
}
