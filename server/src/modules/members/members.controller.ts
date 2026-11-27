import type { NextFunction, Request, Response } from 'express';
import type { AdminRequest } from '../auth/auth.middleware.js';
import { sendValidationError } from '../../utils/validation.js';
import { createMemberSchema, listMembersQuerySchema, memberIdSchema, memberStatusSchema, updateMemberSchema } from './members.schemas.js';
import { createMember, getMember, listMembers, updateMember, updateMemberStatus } from './members.service.js';

function handleMemberError(error: unknown, response: Response, next: NextFunction): void {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (code === 'P2002' || code === '23505') {
    response.status(409).json({ success: false, error: { code: 'MEMBER_CONFLICT', message: 'A member with that phone number already exists' } });
    return;
  }
  if (code === 'P2025') {
    response.status(404).json({ success: false, error: { code: 'MEMBER_NOT_FOUND', message: 'Member not found' } });
    return;
  }
  next(error);
}

function readMemberId(request: Request, response: Response): string | null {
  const parsed = memberIdSchema.safeParse(request.params.memberId);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_MEMBER_ID', message: 'Member ID is invalid' } });
    return null;
  }
  return parsed.data;
}

export async function getMembers(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = listMembersQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_QUERY', message: 'Member search or pagination is invalid' } });
    return;
  }
  try {
    response.status(200).json({ success: true, data: await listMembers(parsed.data) });
  } catch (error) {
    next(error);
  }
}

export async function postMember(request: Request, response: Response, next: NextFunction): Promise<void> {
  const parsed = createMemberSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error, 'Enter a name, valid phone number, and optional notes');
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(201).json({ success: true, data: { member: await createMember(parsed.data, adminId) } });
  } catch (error) {
    handleMemberError(error, response, next);
  }
}

export async function getMemberById(request: Request, response: Response, next: NextFunction): Promise<void> {
  const memberId = readMemberId(request, response);
  if (!memberId) return;
  try {
    const member = await getMember(memberId);
    if (!member) {
      response.status(404).json({ success: false, error: { code: 'MEMBER_NOT_FOUND', message: 'Member not found' } });
      return;
    }
    response.status(200).json({ success: true, data: { member } });
  } catch (error) {
    next(error);
  }
}

export async function patchMember(request: Request, response: Response, next: NextFunction): Promise<void> {
  const memberId = readMemberId(request, response);
  if (!memberId) return;
  const parsed = updateMemberSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error, 'Provide one or more valid member fields');
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(200).json({ success: true, data: { member: await updateMember(memberId, parsed.data, adminId) } });
  } catch (error) {
    handleMemberError(error, response, next);
  }
}

export async function patchMemberStatus(request: Request, response: Response, next: NextFunction): Promise<void> {
  const memberId = readMemberId(request, response);
  if (!memberId) return;
  const parsed = memberStatusSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ success: false, error: { code: 'INVALID_STATUS', message: 'Status must be ACTIVE or INACTIVE' } });
    return;
  }
  try {
    const adminId = (request as AdminRequest).admin.id;
    response.status(200).json({ success: true, data: { member: await updateMemberStatus(memberId, parsed.data.status, adminId) } });
  } catch (error) {
    handleMemberError(error, response, next);
  }
}
