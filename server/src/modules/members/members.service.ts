import { prisma } from '../../db/prisma.js';
import type { CreateMemberInput, ListMembersQuery, UpdateMemberInput } from './members.schemas.js';
import { phoneSearchDigits } from './phone.js';

export async function listMembers(query: ListMembersQuery) {
  // Phones are stored as "+91-XXXXXXXXXX"; match "+91 99225", "099225" or "99225" against the 10-digit part.
  const phoneSearch = query.search ? phoneSearchDigits(query.search) : '';
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' as const } },
            ...(phoneSearch ? [{ phone: { contains: phoneSearch } }] : []),
          ],
        }
      : {}),
  };
  const skip = (query.page - 1) * query.pageSize;
  const [members, total] = await prisma.$transaction([
    prisma.member.findMany({ where, skip, take: query.pageSize, orderBy: [{ fullName: 'asc' }, { id: 'asc' }] }),
    prisma.member.count({ where }),
  ]);
  return { members, total, page: query.page, pageSize: query.pageSize };
}

export async function createMember(input: CreateMemberInput, adminId: string) {
  return prisma.$transaction(async (transaction) => {
    const member = await transaction.member.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
    await transaction.auditLog.create({
      data: { userId: adminId, action: 'MEMBER_CREATED', entityType: 'Member', entityId: member.id, details: { changedFields: ['fullName', 'phone', ...(input.notes !== undefined ? ['notes'] : [])] } },
    });
    return member;
  });
}

export async function getMember(memberId: string) {
  return prisma.member.findUnique({
    where: { id: memberId },
    include: { memberships: { orderBy: { startDate: 'desc' }, take: 10 } },
  });
}

export async function updateMember(memberId: string, input: UpdateMemberInput, adminId: string) {
  return prisma.$transaction(async (transaction) => {
    const member = await transaction.member.update({ where: { id: memberId }, data: input });
    await transaction.auditLog.create({
      data: { userId: adminId, action: 'MEMBER_UPDATED', entityType: 'Member', entityId: member.id, details: { changedFields: Object.keys(input) } },
    });
    return member;
  });
}

export async function updateMemberStatus(memberId: string, status: 'ACTIVE' | 'INACTIVE', adminId: string) {
  return prisma.$transaction(async (transaction) => {
    const member = await transaction.member.update({ where: { id: memberId }, data: { status } });
    await transaction.auditLog.create({
      data: { userId: adminId, action: status === 'INACTIVE' ? 'MEMBER_DEACTIVATED' : 'MEMBER_REACTIVATED', entityType: 'Member', entityId: member.id, details: { status } },
    });
    return member;
  });
}
