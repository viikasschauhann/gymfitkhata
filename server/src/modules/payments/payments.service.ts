import { prisma } from '../../db/prisma.js';
import { amountToPaise, paiseToAmount } from '../billing/money.js';
import type { ListPaymentsQuery, RecordPaymentInput } from './payments.schemas.js';

export class PaymentOperationError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'PaymentOperationError';
  }
}

function samePayment(existing: { memberId: string; amount: { toString(): string }; method: string }, input: RecordPaymentInput): boolean {
  return existing.memberId === input.memberId
    && amountToPaise(existing.amount.toString()) === amountToPaise(input.amount)
    && existing.method === input.method;
}

async function allocateToDuePeriods(
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  memberId: string,
  paymentId: string,
  amountPaise: number,
  asOf: Date,
): Promise<number> {
  const periods = await transaction.billingPeriod.findMany({
    where: {
      membership: { memberId },
      dueDate: { lte: asOf },
      status: { notIn: ['VOID', 'COVERED_BY_PACKAGE'] },
    },
    include: { allocations: { where: { payment: { voidedAt: null } }, select: { amount: true } } },
    orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
  });

  const obligations = periods.map((period) => {
    const paid = period.allocations.reduce((sum, allocation) => sum + amountToPaise(allocation.amount.toString()), 0);
    return { period, remaining: Math.max(0, amountToPaise(period.expectedAmount.toString()) - paid) };
  }).filter((item) => item.remaining > 0);
  const totalDue = obligations.reduce((sum, item) => sum + item.remaining, 0);
  if (totalDue === 0) throw new PaymentOperationError(409, 'NO_DUES', 'There are no monthly fees due for this member');
  if (amountPaise > totalDue) {
    throw new PaymentOperationError(422, 'PAYMENT_EXCEEDS_DUE', `Payment cannot exceed the current balance of ₹${paiseToAmount(totalDue)}`);
  }

  let unapplied = amountPaise;
  for (const item of obligations) {
    if (unapplied === 0) break;
    const allocated = Math.min(unapplied, item.remaining);
    await transaction.paymentAllocation.create({
      data: { paymentId, billingPeriodId: item.period.id, amount: paiseToAmount(allocated) },
    });
    const periodPaid = item.remaining - allocated === 0;
    await transaction.billingPeriod.update({
      where: { id: item.period.id },
      data: { status: periodPaid ? 'PAID' : 'PARTIALLY_PAID' },
    });
    unapplied -= allocated;
  }
  return totalDue - amountPaise;
}

async function findIdempotentPayment(input: RecordPaymentInput) {
  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { allocations: true, membershipTerm: true },
  });
  if (!existing) return null;
  if (!samePayment(existing, input)) throw new PaymentOperationError(409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different payment');
  return { payment: existing, replayed: true };
}

export async function recordMonthlyPayment(input: RecordPaymentInput, adminId: string) {
  const replay = await findIdempotentPayment(input);
  if (replay) return replay;

  const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date();
  const receivedDate = new Date(Date.UTC(receivedAt.getUTCFullYear(), receivedAt.getUTCMonth(), receivedAt.getUTCDate()));
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const member = await transaction.member.findUnique({ where: { id: input.memberId }, select: { id: true } });
      if (!member) throw new PaymentOperationError(404, 'MEMBER_NOT_FOUND', 'Member not found');

      const payment = await transaction.payment.create({
        data: {
          memberId: input.memberId,
          recordedById: adminId,
          amount: input.amount,
          method: input.method,
          idempotencyKey: input.idempotencyKey,
          receivedAt,
          reference: input.reference,
        },
      });
      const remainingPaise = await allocateToDuePeriods(transaction, input.memberId, payment.id, amountToPaise(input.amount), receivedDate);
      await transaction.auditLog.create({
        data: {
          userId: adminId,
          paymentId: payment.id,
          action: 'MONTHLY_PAYMENT_RECORDED',
          entityType: 'Payment',
          entityId: payment.id,
          details: { method: input.method, amount: input.amount, remainingMemberDue: paiseToAmount(remainingPaise) },
        },
      });
      return {
        payment: await transaction.payment.findUnique({ where: { id: payment.id }, include: { allocations: { include: { billingPeriod: true } } } }),
        replayed: false,
      };
    }, { isolationLevel: 'Serializable', maxWait: 5_000, timeout: 10_000 });
    return result;
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
    if (code === 'P2002' || code === '23505') {
      const concurrentReplay = await findIdempotentPayment(input);
      if (concurrentReplay) return concurrentReplay;
      throw new PaymentOperationError(409, 'DUPLICATE_PAYMENT', 'A payment with this idempotency key already exists');
    }
    if (code === 'P2034') throw new PaymentOperationError(409, 'PAYMENT_CONFLICT', 'Another payment was recorded at the same time. Retry this request.');
    throw error;
  }
}

export async function listPayments(query: ListPaymentsQuery) {
  const where = {
    ...(query.memberId ? { memberId: query.memberId } : {}),
    ...(query.method ? { method: query.method } : {}),
  };
  const skip = (query.page - 1) * query.pageSize;
  // Two independent reads on separate pool connections. (A batched $transaction ran them concurrently on one pg
  // client, which pg deprecates and will reject in pg@9.)
  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      include: {
        member: { select: { id: true, fullName: true, phone: true } },
        allocations: { include: { billingPeriod: { select: { id: true, dueDate: true, expectedAmount: true, status: true } } } },
        membershipTerm: { select: { id: true, plan: true, startsOn: true, endsOn: true, price: true } },
      },
    }),
    prisma.payment.count({ where }),
  ]);
  return { payments, total, page: query.page, pageSize: query.pageSize };
}

export async function getPayment(paymentId: string) {
  return prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      member: { select: { id: true, fullName: true, phone: true } },
      recordedBy: { select: { id: true, email: true, role: true } },
      allocations: { include: { billingPeriod: true } },
      membershipTerm: { include: { billingPeriods: true } },
      auditLogs: { orderBy: { createdAt: 'desc' } },
    },
  });
}

export async function correctMonthlyPayment(paymentId: string, reason: string, adminId: string) {
  return prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({ where: { id: paymentId }, include: { allocations: true } });
    if (!payment) throw new PaymentOperationError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
    if (payment.voidedAt) throw new PaymentOperationError(409, 'PAYMENT_ALREADY_VOIDED', 'This payment has already been corrected');
    if (payment.membershipTermId) throw new PaymentOperationError(409, 'PACKAGE_CORRECTION_UNSUPPORTED', 'Three-month package payments cannot be corrected until a package refund policy is defined');

    const now = new Date();
    const voided = await transaction.payment.updateMany({
      where: { id: payment.id, voidedAt: null },
      data: { voidedAt: now, voidReason: reason },
    });
    if (voided.count !== 1) throw new PaymentOperationError(409, 'PAYMENT_ALREADY_VOIDED', 'This payment has already been corrected');

    for (const allocation of payment.allocations) {
      const period = await transaction.billingPeriod.findUnique({
        where: { id: allocation.billingPeriodId },
        include: { allocations: { where: { payment: { voidedAt: null } }, select: { amount: true } } },
      });
      if (!period || period.status === 'COVERED_BY_PACKAGE' || period.status === 'VOID') continue;
      const totalPaid = period.allocations.reduce((sum, item) => sum + amountToPaise(item.amount.toString()), 0);
      const expected = amountToPaise(period.expectedAmount.toString());
      await transaction.billingPeriod.update({
        where: { id: period.id },
        data: { status: totalPaid >= expected ? 'PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'OPEN' },
      });
    }

    await transaction.auditLog.create({
      data: {
        userId: adminId,
        paymentId: payment.id,
        action: 'PAYMENT_RECORD_VOIDED',
        entityType: 'Payment',
        entityId: payment.id,
        details: { reason, priorAmount: payment.amount.toString() },
      },
    });
    return transaction.payment.findUnique({ where: { id: payment.id }, include: { allocations: { include: { billingPeriod: true } } } });
  }, { isolationLevel: 'Serializable', maxWait: 5_000, timeout: 10_000 });
}
