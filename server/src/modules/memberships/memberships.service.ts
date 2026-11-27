import { prisma } from '../../db/prisma.js';
import { billingDateForMonth, billingPeriodForMonth } from '../billing/billingDates.js';
import { amountToPaise, paiseToAmount } from '../billing/money.js';
import type { PlanPaymentInput, RenewMembershipInput, StartMembershipInput } from './memberships.schemas.js';

const monthlyPrice = '700.00';
const threeMonthPrice = '2000.00';
const dayMs = 86_400_000;

export class MembershipOperationError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'MembershipOperationError';
  }
}

function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function indiaCalendarDate(value: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return dateOnly(`${part('year')}-${part('month')}-${part('day')}`);
}

function ensurePaymentNotBeforeTerm(payment: PlanPaymentInput | undefined, startsOn: Date): void {
  if (!payment?.receivedAt) return;
  const receivedAt = new Date(payment.receivedAt);
  const receivedDate = indiaCalendarDate(receivedAt);
  if (receivedDate < startsOn) {
    throw new MembershipOperationError(400, 'PAYMENT_BEFORE_TERM', 'A plan payment cannot be recorded before the plan starts');
  }
}

function monthOffset(anchor: Date, date: Date): number {
  return (date.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + date.getUTCMonth() - anchor.getUTCMonth();
}

async function outstandingDues(
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  memberId: string,
  asOf: Date,
  includeDate: boolean,
): Promise<number> {
  const periods = await transaction.billingPeriod.findMany({
    where: {
      membership: { memberId },
      status: { notIn: ['VOID', 'COVERED_BY_PACKAGE'] },
      dueDate: includeDate ? { lte: asOf } : { lt: asOf },
    },
    include: { allocations: { where: { payment: { voidedAt: null } }, select: { amount: true } } },
  });
  return periods.reduce((total, period) => {
    const paidPaise = period.allocations.reduce((sum, allocation) => sum + amountToPaise(allocation.amount.toString()), 0);
    return total + Math.max(0, amountToPaise(period.expectedAmount.toString()) - paidPaise);
  }, 0);
}

async function writePlanTerm(
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  input: { membershipId: string; memberId: string; anchor: Date; startsOn: Date; offset: number; plan: 'MONTHLY' | 'THREE_MONTH'; payment?: PlanPaymentInput; adminId: string },
) {
  const periodCount = input.plan === 'THREE_MONTH' ? 3 : 1;
  const renewalDate = billingDateForMonth(input.anchor, input.offset + periodCount);
  const endsOn = new Date(renewalDate.getTime() - dayMs);
  const term = await transaction.membershipTerm.create({
    data: {
      membershipId: input.membershipId,
      plan: input.plan,
      startsOn: input.startsOn,
      endsOn,
      renewalDate,
      price: input.plan === 'THREE_MONTH' ? threeMonthPrice : monthlyPrice,
    },
  });

  let monthlyPeriodId: string | undefined;
  for (let index = 0; index < periodCount + 12; index += 1) {
    const { start, end } = billingPeriodForMonth(input.anchor, input.offset + index);
    const isCovered = index < periodCount;
    const existingPeriod = await transaction.billingPeriod.findUnique({
      where: { membershipId_dueDate: { membershipId: input.membershipId, dueDate: start } },
      include: { allocations: { select: { amount: true } } },
    });
    if (isCovered && existingPeriod && input.plan === 'THREE_MONTH' && existingPeriod.allocations.some((allocation) => amountToPaise(allocation.amount.toString()) > 0)) {
      throw new MembershipOperationError(409, 'PERIOD_ALREADY_PAID', 'A monthly payment already exists for this renewal period; it cannot also be covered by the three-month plan');
    }
    if (index === 0 && existingPeriod && input.plan === 'MONTHLY' && input.payment && existingPeriod.allocations.some((allocation) => amountToPaise(allocation.amount.toString()) > 0)) {
      throw new MembershipOperationError(409, 'PERIOD_ALREADY_PAID', 'A payment already exists for this monthly period');
    }
    const period = isCovered && existingPeriod
      ? await transaction.billingPeriod.update({
          where: { id: existingPeriod.id },
          data: { termId: term.id, periodStart: start, periodEnd: end, expectedAmount: monthlyPrice, status: input.plan === 'THREE_MONTH' ? 'COVERED_BY_PACKAGE' : existingPeriod.status },
        })
      : existingPeriod
        ? existingPeriod
      : await transaction.billingPeriod.create({
          data: {
            membershipId: input.membershipId,
            ...(isCovered ? { termId: term.id } : {}),
            periodStart: start,
            periodEnd: end,
            dueDate: start,
            expectedAmount: monthlyPrice,
            status: isCovered && input.plan === 'THREE_MONTH' ? 'COVERED_BY_PACKAGE' : 'OPEN',
          },
        });
    if (isCovered && index === 0) monthlyPeriodId = period.id;
  }

  if (input.payment && (input.plan === 'THREE_MONTH' || monthlyPeriodId)) {
    const payment = await transaction.payment.create({
      data: {
        memberId: input.memberId,
        recordedById: input.adminId,
        amount: input.payment.amount,
        method: input.payment.method,
        ...(input.payment.receivedAt ? { receivedAt: new Date(input.payment.receivedAt) } : {}),
        idempotencyKey: input.payment.idempotencyKey,
        reference: input.payment.reference,
        ...(input.plan === 'THREE_MONTH' ? { membershipTermId: term.id } : {}),
        ...(input.plan === 'THREE_MONTH' ? {} : { allocations: { create: { billingPeriodId: monthlyPeriodId!, amount: input.payment.amount } } }),
      },
    });

    if (input.plan === 'MONTHLY') {
      const paid = amountToPaise(input.payment.amount);
      await transaction.billingPeriod.update({
        where: { id: monthlyPeriodId! },
        data: { status: paid === 70_000 ? 'PAID' : 'PARTIALLY_PAID' },
      });
    }
    await transaction.auditLog.create({
      data: {
        userId: input.adminId,
        paymentId: payment.id,
        action: input.plan === 'THREE_MONTH' ? 'THREE_MONTH_PLAN_PAID' : 'MONTHLY_PLAN_PAYMENT_RECORDED',
        entityType: 'MembershipTerm',
        entityId: term.id,
        details: { plan: input.plan, amount: input.payment.amount },
      },
    });
  }

  await transaction.auditLog.create({
    data: {
      userId: input.adminId,
      action: 'MEMBERSHIP_TERM_STARTED',
      entityType: 'MembershipTerm',
      entityId: term.id,
      details: { plan: input.plan, startsOn: input.startsOn.toISOString().slice(0, 10), renewalDate: renewalDate.toISOString().slice(0, 10) },
    },
  });
  return term;
}

export async function startMembership(memberId: string, input: StartMembershipInput, adminId: string) {
  const startDate = dateOnly(input.startDate);
  ensurePaymentNotBeforeTerm(input.payment, startDate);
  return prisma.$transaction(async (transaction) => {
    const member = await transaction.member.findUnique({ where: { id: memberId } });
    if (!member) throw new MembershipOperationError(404, 'MEMBER_NOT_FOUND', 'Member not found');
    if (member.status !== 'ACTIVE') throw new MembershipOperationError(409, 'MEMBER_INACTIVE', 'Reactivate this member before starting a plan');

    const activeMembership = await transaction.membership.findFirst({ where: { memberId, status: 'ACTIVE' }, select: { id: true } });
    if (activeMembership) throw new MembershipOperationError(409, 'ACTIVE_MEMBERSHIP_EXISTS', 'This member already has an active membership');
    const duePaise = await outstandingDues(transaction, memberId, startDate, true);
    if (duePaise > 0) throw new MembershipOperationError(409, 'OUTSTANDING_DUES', `Clear the existing balance of ₹${paiseToAmount(duePaise)} before starting a new plan`);

    const membership = await transaction.membership.create({
      data: { memberId, startDate, billingAnchorDay: startDate.getUTCDate(), monthlyFee: monthlyPrice },
    });
    const term = await writePlanTerm(transaction, {
      membershipId: membership.id,
      memberId,
      anchor: startDate,
      startsOn: startDate,
      offset: 0,
      plan: input.plan,
      payment: input.payment,
      adminId,
    });
    return { membership, term };
  }, { maxWait: 5_000, timeout: 10_000 });
}

export async function listMemberMemberships(memberId: string) {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: {
      id: true,
      memberships: {
        orderBy: { startDate: 'desc' },
        include: {
          terms: { orderBy: { startsOn: 'desc' }, include: { billingPeriods: { orderBy: { dueDate: 'asc' } }, packagePayment: true } },
          billingPeriods: { orderBy: { dueDate: 'asc' }, include: { allocations: true } },
        },
      },
    },
  });
  return member?.memberships ?? null;
}

export async function getMembership(membershipId: string) {
  return prisma.membership.findUnique({
    where: { id: membershipId },
    include: {
      member: { select: { id: true, fullName: true, phone: true, status: true } },
      terms: { orderBy: { startsOn: 'desc' }, include: { billingPeriods: { orderBy: { dueDate: 'asc' }, include: { allocations: true } }, packagePayment: true } },
      billingPeriods: { orderBy: { dueDate: 'asc' }, include: { allocations: true } },
    },
  });
}

export async function renewMembership(membershipId: string, input: RenewMembershipInput, adminId: string) {
  return prisma.$transaction(async (transaction) => {
    const membership = await transaction.membership.findUnique({
      where: { id: membershipId },
      include: { member: true, terms: { where: { status: 'ACTIVE' }, orderBy: { startsOn: 'desc' }, take: 1 } },
    });
    if (!membership) throw new MembershipOperationError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    if (membership.status !== 'ACTIVE' || membership.member.status !== 'ACTIVE') throw new MembershipOperationError(409, 'MEMBERSHIP_INACTIVE', 'This membership cannot be renewed');

    let currentTerm = membership.terms[0];
    if (!currentTerm) {
      const periods = await transaction.billingPeriod.findMany({ where: { membershipId }, orderBy: { dueDate: 'asc' } });
      if (periods.length === 0) throw new MembershipOperationError(409, 'PLAN_TERM_MISSING', 'This membership has no current plan term; contact support before renewing');
      const currentDate = new Date();
      const currentPeriod = [...periods].reverse().find((period) => period.dueDate <= currentDate);
      if (!currentPeriod) throw new MembershipOperationError(409, 'RENEWAL_NOT_DUE', 'The renewal date has not arrived yet');
      const offset = monthOffset(membership.startDate, currentPeriod.dueDate);
      const renewalDate = billingDateForMonth(membership.startDate, offset + 1);
      currentTerm = await transaction.membershipTerm.create({
        data: {
          membershipId,
          plan: 'MONTHLY',
          startsOn: currentPeriod.periodStart,
          endsOn: currentPeriod.periodEnd,
          renewalDate,
          price: monthlyPrice,
          billingPeriods: { connect: { id: currentPeriod.id } },
        },
      });
    }

    // Membership dates are calendar dates for the gym's operating timezone, not UTC instants.
    const today = indiaCalendarDate(new Date());
    if (today < currentTerm.renewalDate) throw new MembershipOperationError(409, 'RENEWAL_NOT_DUE', 'The renewal date has not arrived yet');

    const duePaise = await outstandingDues(transaction, membership.memberId, currentTerm.renewalDate, false);
    if (duePaise > 0) throw new MembershipOperationError(409, 'OUTSTANDING_DUES', `Clear the existing balance of ₹${paiseToAmount(duePaise)} before renewing`);

    await transaction.membershipTerm.update({ where: { id: currentTerm.id }, data: { status: 'COMPLETED' } });
    const offset = monthOffset(membership.startDate, currentTerm.renewalDate);
    ensurePaymentNotBeforeTerm(input.payment, currentTerm.renewalDate);
    const term = await writePlanTerm(transaction, {
      membershipId,
      memberId: membership.memberId,
      anchor: membership.startDate,
      startsOn: currentTerm.renewalDate,
      offset,
      plan: input.plan,
      payment: input.payment,
      adminId,
    });
    return { membershipId, term };
  }, { maxWait: 5_000, timeout: 10_000 });
}

export async function terminateMembership(membershipId: string, effectiveDateString: string, adminId: string) {
  const effectiveDate = dateOnly(effectiveDateString);
  return prisma.$transaction(async (transaction) => {
    const membership = await transaction.membership.findUnique({ where: { id: membershipId }, include: { terms: { where: { status: 'ACTIVE' } } } });
    if (!membership) throw new MembershipOperationError(404, 'MEMBERSHIP_NOT_FOUND', 'Membership not found');
    if (membership.status !== 'ACTIVE') throw new MembershipOperationError(409, 'MEMBERSHIP_INACTIVE', 'Membership is already ended');
    if (effectiveDate < membership.startDate) throw new MembershipOperationError(400, 'INVALID_TERMINATION_DATE', 'Termination date cannot be before this membership started');

    await transaction.membership.update({ where: { id: membershipId }, data: { status: 'TERMINATED', terminationDate: effectiveDate, terminationPolicy: 'NO_REFUND' } });
    await transaction.membershipTerm.updateMany({ where: { membershipId, status: 'ACTIVE' }, data: { status: 'TERMINATED', endsOn: effectiveDate } });
    await transaction.billingPeriod.updateMany({
      where: { membershipId, dueDate: { gt: effectiveDate }, status: { notIn: ['PAID', 'COVERED_BY_PACKAGE', 'VOID'] } },
      data: { status: 'VOID' },
    });
    await transaction.auditLog.create({
      data: { userId: adminId, action: 'MEMBERSHIP_TERMINATED', entityType: 'Membership', entityId: membershipId, details: { effectiveDate: effectiveDateString, policy: 'NO_REFUND' } },
    });
    return transaction.membership.findUnique({ where: { id: membershipId }, include: { terms: true, billingPeriods: true } });
  });
}
