import { prisma } from '../../db/prisma.js';
import { amountToPaise, paiseToAmount } from './money.js';
import type { DuePaymentsQuery } from './billing.schemas.js';

const dayMs = 86_400_000;

function indiaDateParts(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
  return { year: part('year'), month: part('month'), day: part('day') };
}

/** BillingPeriod dates are PostgreSQL DATE values represented at UTC midnight. */
function indiaToday(value: Date): Date {
  const { year, month, day } = indiaDateParts(value);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Payment receivedAt is an instant, so month totals use midnight in India converted to UTC. */
function indiaMonthBoundary(value: Date, monthOffset: number): Date {
  const { year, month } = indiaDateParts(value);
  return new Date(Date.UTC(year, month - 1 + monthOffset, 1) - 330 * 60_000);
}

function remainingPaise(period: { expectedAmount: { toString(): string }; allocations: Array<{ amount: { toString(): string } }> }): number {
  const paid = period.allocations.reduce((sum, allocation) => sum + amountToPaise(allocation.amount.toString()), 0);
  return Math.max(0, amountToPaise(period.expectedAmount.toString()) - paid);
}

export async function listDuePayments(query: DuePaymentsQuery) {
  const today = indiaToday(new Date());
  const inSevenDays = new Date(today.getTime() + 7 * dayMs);
  const dueDateFilter = query.window === 'OVERDUE'
    ? { lt: today }
    : query.window === 'TODAY'
      ? { gte: today, lte: today }
      : query.window === 'UPCOMING'
        ? { gt: today, lte: inSevenDays }
        : undefined;
  const periods = await prisma.billingPeriod.findMany({
    where: {
      status: { notIn: ['VOID', 'COVERED_BY_PACKAGE'] },
      ...(dueDateFilter ? { dueDate: dueDateFilter } : {}),
      ...(query.memberId ? { membership: { memberId: query.memberId } } : {}),
    },
    include: {
      membership: { include: { member: { select: { id: true, fullName: true, phone: true, status: true } } } },
      term: { select: { plan: true } },
      allocations: { where: { payment: { voidedAt: null } }, select: { amount: true } },
    },
    orderBy: [{ dueDate: 'asc' }, { membership: { member: { fullName: 'asc' } } }],
  });
  const due = periods.map((period) => {
    const outstandingPaise = remainingPaise(period);
    const status = period.dueDate < today ? 'OVERDUE' : period.dueDate.getTime() === today.getTime() ? 'DUE_TODAY' : 'UPCOMING';
    return {
      id: period.id,
      member: period.membership.member,
      membershipId: period.membershipId,
      plan: period.term?.plan ?? 'MONTHLY',
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      dueDate: period.dueDate,
      expectedAmount: period.expectedAmount.toString(),
      outstandingAmount: paiseToAmount(outstandingPaise),
      status,
    };
  }).filter((period) => amountToPaise(period.outstandingAmount) > 0);
  const offset = (query.page - 1) * query.pageSize;
  return { duePayments: due.slice(offset, offset + query.pageSize), total: due.length, page: query.page, pageSize: query.pageSize };
}

export async function getDashboardSummary() {
  const now = new Date();
  const today = indiaToday(now);
  const sevenDays = new Date(today.getTime() + 7 * dayMs);
  const monthStart = indiaMonthBoundary(now, 0);
  const nextMonthStart = indiaMonthBoundary(now, 1);
  const [activeMembers, periods, monthlyPayments, upcomingTerms] = await Promise.all([
    prisma.member.count({ where: { status: 'ACTIVE', memberships: { some: { status: 'ACTIVE' } } } }),
    prisma.billingPeriod.findMany({
      where: { status: { notIn: ['VOID', 'COVERED_BY_PACKAGE'] }, dueDate: { lte: sevenDays } },
      include: {
        membership: { select: { memberId: true } },
        allocations: { where: { payment: { voidedAt: null } }, select: { amount: true } },
      },
    }),
    prisma.payment.aggregate({
      where: { receivedAt: { gte: monthStart, lt: nextMonthStart }, voidedAt: null },
      _sum: { amount: true },
    }),
    prisma.membershipTerm.findMany({
      where: { status: 'ACTIVE', renewalDate: { gte: today, lte: sevenDays } },
      select: { id: true, plan: true, renewalDate: true, membershipId: true, membership: { select: { memberId: true, member: { select: { fullName: true } } } } },
      orderBy: { renewalDate: 'asc' },
    }),
  ]);

  let outstandingPaise = 0;
  let overduePaise = 0;
  let dueTodayPaise = 0;
  const overdueMembers = new Set<string>();
  const dueTodayMembers = new Set<string>();
  const upcomingMembers = new Set<string>();
  for (const period of periods) {
    const balance = remainingPaise(period);
    if (!balance) continue;
    if (period.dueDate <= today) outstandingPaise += balance;
    if (period.dueDate < today) {
      overduePaise += balance;
      overdueMembers.add(period.membership.memberId);
    } else if (period.dueDate.getTime() === today.getTime()) {
      dueTodayPaise += balance;
      dueTodayMembers.add(period.membership.memberId);
    } else {
      upcomingMembers.add(period.membership.memberId);
    }
  }

  const renewals = upcomingTerms.map((term) => ({
    membershipId: term.membershipId,
    memberId: term.membership.memberId,
    memberName: term.membership.member.fullName,
    plan: term.plan,
    renewalDate: term.renewalDate,
  }));

  return {
    activeMembers,
    feesDueToday: { members: dueTodayMembers.size, amount: paiseToAmount(dueTodayPaise) },
    overdue: { members: overdueMembers.size, amount: paiseToAmount(overduePaise) },
    upcomingWithinSevenDays: { members: upcomingMembers.size, renewals },
    paymentsReceivedThisMonth: paiseToAmount(amountToPaise((monthlyPayments._sum.amount ?? 0).toString())),
    outstandingCollection: paiseToAmount(outstandingPaise),
  };
}
