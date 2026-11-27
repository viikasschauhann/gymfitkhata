import 'dotenv/config';
import { hash } from 'bcryptjs';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { billingDateForMonth } from '../src/modules/billing/billingDates.js';

const databaseUrl = process.env.DATABASE_URL;
const projectRef = process.env.SUPABASE_DEV_PROJECT_REF;
const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

function assertSafeDevelopmentTarget(): void {
  if (process.env.APP_ENV !== 'development' || process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed: set APP_ENV=development and ALLOW_DEMO_SEED=true explicitly.');
  }
  if (!databaseUrl || !projectRef) {
    throw new Error('Set DATABASE_URL and SUPABASE_DEV_PROJECT_REF for the dedicated Supabase development project.');
  }

  const url = new URL(databaseUrl);
  const directRef = url.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
  const poolerRef = decodeURIComponent(url.username).split('.').at(-1);
  if (directRef !== projectRef && poolerRef !== projectRef) {
    throw new Error('DATABASE_URL does not identify SUPABASE_DEV_PROJECT_REF; refusing to seed this database.');
  }
  if (!adminEmail || !adminPassword || adminPassword.length < 12 || Buffer.byteLength(adminPassword, 'utf8') > 72) {
    throw new Error('Set SEED_ADMIN_EMAIL and a SEED_ADMIN_PASSWORD between 12 characters and 72 UTF-8 bytes before seeding.');
  }
}

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day));
}

function addCalendarDays(date: Date, days: number): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days);
}

function monthOffsetBetween(start: Date, end: Date): number {
  return (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
}

function rupeesToPaise(amount: string): number {
  const [rupees, paise = ''] = amount.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0').slice(0, 2));
}

function paiseToRupees(amount: number): string {
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, '0')}`;
}

const today = new Date();
const todayDate = utcDate(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
const anchorDays = [5, 7, 10, 12, 15, 18, 21, todayDate.getUTCDate(), 27, 31];
const monthsAgo = [1, 1, 1, 1, 3, 2, 2, 0, 1, 3];
const names = Array.from({ length: 10 }, (_, index) => `Demo Member ${String(index + 1).padStart(2, '0')}`);

async function main(): Promise<void> {
  assertSafeDevelopmentTarget();

  const adapter = new PrismaPg({ connectionString: databaseUrl!, max: 3, connectionTimeoutMillis: 5_000 });
  const prisma = new PrismaClient({ adapter });

  try {
    const passwordHash = await hash(adminPassword!, 12);
    const admin = await prisma.user.upsert({
      where: { email: adminEmail! },
      update: { passwordHash, role: 'ADMIN' },
      create: { email: adminEmail!, passwordHash, role: 'ADMIN' },
    });

    for (let index = 0; index < names.length; index += 1) {
      const number = index + 1;
      const anchorDay = anchorDays[index]!;
      const startMonth = todayDate.getUTCMonth() - monthsAgo[index]!;
      const startYear = todayDate.getUTCFullYear() + Math.floor(startMonth / 12);
      const normalizedMonth = ((startMonth % 12) + 12) % 12;
      const monthEnd = new Date(Date.UTC(startYear, normalizedMonth + 1, 0)).getUTCDate();
      const startDate = utcDate(startYear, normalizedMonth, Math.min(anchorDay, monthEnd));
      const monthlyFee = '700.00';
      const memberId = `demo-member-${String(number).padStart(2, '0')}`;
      const membershipId = `demo-membership-${String(number).padStart(2, '0')}`;

      await prisma.member.upsert({
        where: { id: memberId },
        update: { fullName: names[index]!, phone: `000000${String(number).padStart(4, '0')}`, notes: 'Fictional development seed record.' },
        create: { id: memberId, fullName: names[index]!, phone: `000000${String(number).padStart(4, '0')}`, notes: 'Fictional development seed record.' },
      });
      await prisma.membership.upsert({
        where: { id: membershipId },
        update: { memberId, startDate, billingAnchorDay: anchorDay, monthlyFee, status: 'ACTIVE', terminationDate: null, terminationPolicy: null },
        create: { id: membershipId, memberId, startDate, billingAnchorDay: anchorDay, monthlyFee, status: 'ACTIVE' },
      });

      const currentOffset = monthOffsetBetween(startDate, todayDate);
      const periods = [];
      for (let offset = 0; offset <= currentOffset + 2; offset += 1) {
        const dueDate = billingDateForMonth(startDate, offset);
        const nextDueDate = billingDateForMonth(startDate, offset + 1);
        const periodId = `demo-period-${String(number).padStart(2, '0')}-${dueDate.toISOString().slice(0, 10)}`;
        const period = await prisma.billingPeriod.upsert({
          where: { membershipId_dueDate: { membershipId, dueDate } },
          update: { periodStart: dueDate, periodEnd: addCalendarDays(nextDueDate, -1), expectedAmount: monthlyFee },
          create: { id: periodId, membershipId, periodStart: dueDate, periodEnd: addCalendarDays(nextDueDate, -1), dueDate, expectedAmount: monthlyFee },
        });
        periods.push(period);
      }

      const currentPeriod = periods[currentOffset]!;
      const previousPeriod = periods[Math.max(0, currentOffset - 1)]!;
      const packagePlan = index === 3 || index === 8;
      const plan = packagePlan ? 'THREE_MONTH' : 'MONTHLY';
      const coveredMonthCount = packagePlan ? 3 : 1;
      const termId = `demo-term-${String(number).padStart(2, '0')}-${currentPeriod.dueDate.toISOString().slice(0, 10)}`;
      const renewalDate = billingDateForMonth(startDate, currentOffset + coveredMonthCount);
      await prisma.membershipTerm.updateMany({
        where: { membershipId, status: 'ACTIVE', startsOn: { lt: currentPeriod.dueDate } },
        data: { status: 'COMPLETED' },
      });
      const term = await prisma.membershipTerm.upsert({
        where: { membershipId_startsOn: { membershipId, startsOn: currentPeriod.dueDate } },
        update: { plan, endsOn: addCalendarDays(renewalDate, -1), renewalDate, price: packagePlan ? '2000.00' : '700.00', status: 'ACTIVE' },
        create: { id: termId, membershipId, plan, startsOn: currentPeriod.dueDate, endsOn: addCalendarDays(renewalDate, -1), renewalDate, price: packagePlan ? '2000.00' : '700.00' },
      });

      for (let coveredOffset = 0; coveredOffset < coveredMonthCount; coveredOffset += 1) {
        const period = periods[currentOffset + coveredOffset]!;
        await prisma.billingPeriod.update({
          where: { id: period.id },
          data: { termId: term.id, status: packagePlan ? 'COVERED_BY_PACKAGE' : period.status },
        });
        if (packagePlan) period.status = 'COVERED_BY_PACKAGE';
      }

      if (packagePlan) {
        const packagePaymentId = `demo-payment-${String(number).padStart(2, '0')}-three-month-plan`;
        await prisma.$transaction(async (transaction) => {
          const payment = await transaction.payment.upsert({
            where: { idempotencyKey: packagePaymentId },
            update: { memberId, recordedById: admin.id, amount: '2000.00', method: 'UPI', receivedAt: todayDate, membershipTermId: term.id, voidedAt: null, voidReason: null },
            create: { id: packagePaymentId, memberId, recordedById: admin.id, amount: '2000.00', method: 'UPI', receivedAt: todayDate, idempotencyKey: packagePaymentId, membershipTermId: term.id },
          });
          await transaction.auditLog.upsert({
            where: { id: `demo-audit-${packagePaymentId}` },
            update: { userId: admin.id, paymentId: payment.id, action: 'DEMO_SEED_THREE_MONTH_PLAN', entityType: 'MembershipTerm', entityId: term.id, details: { seed: true, fictional: true, plan: 'THREE_MONTH' } },
            create: { id: `demo-audit-${packagePaymentId}`, userId: admin.id, paymentId: payment.id, action: 'DEMO_SEED_THREE_MONTH_PLAN', entityType: 'MembershipTerm', entityId: term.id, details: { seed: true, fictional: true, plan: 'THREE_MONTH' } },
          });
          const obsoleteKey = index === 3 ? 'advance-three-months' : 'advance-two-months';
          const obsoleteId = `demo-payment-${String(number).padStart(2, '0')}-${obsoleteKey}`;
          const oldPayment = await transaction.payment.findUnique({ where: { idempotencyKey: obsoleteId } });
          if (oldPayment && !oldPayment.voidedAt) {
            await transaction.payment.update({ where: { id: oldPayment.id }, data: { voidedAt: today, voidReason: 'Fictional seed updated to the fixed three-month plan model.' } });
            await transaction.auditLog.upsert({
              where: { id: `demo-audit-void-${obsoleteId}` },
              update: { userId: admin.id, paymentId: oldPayment.id, action: 'DEMO_SEED_PAYMENT_VOIDED', entityType: 'Payment', entityId: oldPayment.id, details: { seed: true, fictional: true, reason: 'Seed scenario updated to current plan rules' } },
              create: { id: `demo-audit-void-${obsoleteId}`, userId: admin.id, paymentId: oldPayment.id, action: 'DEMO_SEED_PAYMENT_VOIDED', entityType: 'Payment', entityId: oldPayment.id, details: { seed: true, fictional: true, reason: 'Seed scenario updated to current plan rules' } },
            });
          }
        });
      }

      const records: Array<{ key: string; allocations: Array<{ periodId: string; amount: string }>; receivedAt: Date; method: 'CASH' | 'UPI' }> = [];
      const previousDue = previousPeriod.dueDate;

      if ([0, 1, 2, 3, 6, 8].includes(index)) {
        records.push({ key: 'settled-previous', allocations: [{ periodId: previousPeriod.id, amount: monthlyFee }], receivedAt: index === 2 || index === 6 ? addCalendarDays(previousDue, 5) : previousDue, method: 'CASH' });
      }
      if (index === 0) records.push({ key: 'paid-current', allocations: [{ periodId: currentPeriod.id, amount: monthlyFee }], receivedAt: currentPeriod.dueDate, method: 'UPI' });
      if (index === 1) records.push({ key: 'partial-current', allocations: [{ periodId: currentPeriod.id, amount: '500.00' }], receivedAt: todayDate, method: 'CASH' });
      if (index === 5) records.push({ key: 'partial-oldest-overdue', allocations: [{ periodId: periods[0]!.id, amount: '300.00' }], receivedAt: todayDate, method: 'CASH' });

      for (const record of records) {
        const paymentId = `demo-payment-${String(number).padStart(2, '0')}-${record.key}`;
        const total = paiseToRupees(record.allocations.reduce((sum, allocation) => sum + rupeesToPaise(allocation.amount), 0));
        await prisma.$transaction(async (transaction) => {
          await transaction.payment.upsert({
            where: { idempotencyKey: paymentId },
            update: { memberId, recordedById: admin.id, amount: total, method: record.method, receivedAt: record.receivedAt },
            create: { id: paymentId, memberId, recordedById: admin.id, amount: total, method: record.method, receivedAt: record.receivedAt, idempotencyKey: paymentId },
          });
          for (const allocation of record.allocations) {
            const allocationId = `${paymentId}-${allocation.periodId}`;
            await transaction.paymentAllocation.upsert({
              where: { paymentId_billingPeriodId: { paymentId, billingPeriodId: allocation.periodId } },
              update: { amount: allocation.amount },
              create: { id: allocationId, paymentId, billingPeriodId: allocation.periodId, amount: allocation.amount },
            });
          }
          await transaction.auditLog.upsert({
            where: { id: `demo-audit-${paymentId}` },
            update: { userId: admin.id, paymentId, action: 'DEMO_SEED_PAYMENT', entityType: 'Payment', entityId: paymentId, details: { seed: true, fictional: true } },
            create: { id: `demo-audit-${paymentId}`, userId: admin.id, paymentId, action: 'DEMO_SEED_PAYMENT', entityType: 'Payment', entityId: paymentId, details: { seed: true, fictional: true } },
          });
        });
      }

      for (const period of periods) {
        if (period.status === 'COVERED_BY_PACKAGE') continue;
        const allocations = await prisma.paymentAllocation.aggregate({ where: { billingPeriodId: period.id, payment: { voidedAt: null } }, _sum: { amount: true } });
        const paid = rupeesToPaise((allocations._sum.amount ?? 0).toString());
        const expected = rupeesToPaise(period.expectedAmount.toString());
        const status = paid >= expected ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'OPEN';
        await prisma.billingPeriod.update({ where: { id: period.id }, data: { status } });
      }
    }

    console.info('Inserted or refreshed 10 fictional development members and payment scenarios.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Development seed failed.');
  process.exitCode = 1;
});
