/**
 * Shapes returned by the GymFitKhata API.
 *
 * Money fields arrive as exact decimal strings (Prisma Decimal, e.g. "700" or "700.50") and must never be
 * parsed with parseFloat. Calendar dates (startDate, dueDate, ...) arrive as UTC-midnight ISO strings; only the
 * YYYY-MM-DD part is meaningful. Timestamps (createdAt, receivedAt, ...) are real instants.
 */

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string; fields?: Record<string, string> };
}

export interface Paginated {
  total: number;
  page: number;
  pageSize: number;
}

export type MemberStatus = 'ACTIVE' | 'INACTIVE';
export type MembershipStatus = 'ACTIVE' | 'TERMINATED' | 'COMPLETED';
export type PaymentMethod = 'CASH' | 'UPI';
export type MembershipPlan = 'MONTHLY' | 'THREE_MONTH';

export interface Member {
  id: string;
  fullName: string;
  phone: string;
  notes: string | null;
  status: MemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipSummary {
  id: string;
  memberId: string;
  startDate: string;
  billingAnchorDay: number;
  monthlyFee: string;
  status: MembershipStatus;
  terminationDate: string | null;
  terminationPolicy: 'NO_REFUND' | 'PRORATE_UNUSED_DAYS' | 'FULL_REFUND' | null;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipTermSummary {
  id: string;
  membershipId: string;
  plan: MembershipPlan;
  startsOn: string;
  endsOn: string;
  renewalDate: string;
  price: string;
  status: 'ACTIVE' | 'COMPLETED';
}

export interface MembershipRecord extends MembershipSummary {
  terms: MembershipTermSummary[];
}

/** GET /members/:id includes the ten most recent memberships. */
export interface MemberDetail extends Member {
  memberships: MembershipSummary[];
}

export interface MemberListResult extends Paginated {
  members: Member[];
}

export interface PaymentAllocation {
  id: string;
  amount: string;
  billingPeriod: { id: string; periodStart?: string; periodEnd?: string; dueDate: string; expectedAmount: string; status: BillingPeriodStatus };
}

export type BillingPeriodStatus = 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'COVERED_BY_PACKAGE' | 'VOID';

/** GET /payments list item. Voided payments are included; check voidedAt. */
export interface PaymentListItem {
  id: string;
  memberId: string;
  amount: string;
  method: PaymentMethod;
  receivedAt: string;
  reference: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  /** Set when this payment bought a three-month plan (it is not allocated to monthly fees). */
  membershipTermId: string | null;
  member: { id: string; fullName: string; phone: string };
  membershipTerm: { id: string; plan: MembershipPlan; startsOn: string; endsOn: string; price: string } | null;
  allocations: PaymentAllocation[];
}

export interface PaymentListResult extends Paginated {
  payments: PaymentListItem[];
}

export interface AuditEntry {
  id: string;
  action: string;
  createdAt: string;
  details: Record<string, unknown> | null;
}

/** GET /payments/:id */
export interface PaymentDetail extends Omit<PaymentListItem, 'membershipTerm'> {
  recordedBy: { id: string; email: string; role: 'ADMIN' };
  membershipTerm: { id: string; plan: MembershipPlan; startsOn: string; endsOn: string; price: string } | null;
  auditLogs: AuditEntry[];
}

/** POST /payments: 201 for a new payment, 200 with replayed=true when the same idempotency key was already recorded. */
export interface RecordPaymentResult {
  payment: { id: string; amount: string; method: PaymentMethod; receivedAt: string; allocations: PaymentAllocation[] };
  replayed: boolean;
}

/** GET /billing/due item: one unpaid (or part-paid) monthly billing period. */
export interface DuePeriod {
  id: string;
  member: { id: string; fullName: string; phone: string; status: MemberStatus };
  membershipId: string;
  plan: MembershipPlan;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  expectedAmount: string;
  outstandingAmount: string;
  status: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING';
}

export interface DuePeriodListResult extends Paginated {
  duePayments: DuePeriod[];
}

/** GET /dashboard/summary: live aggregates from billing and membership records. */
export interface DashboardSummary {
  activeMembers: number;
  feesDueToday: { members: number; amount: string };
  overdue: { members: number; amount: string };
  upcomingWithinSevenDays: {
    members: number;
    renewals: Array<{
      membershipId: string;
      memberId: string;
      memberName: string;
      plan: MembershipPlan;
      renewalDate: string;
    }>;
  };
  paymentsReceivedThisMonth: string;
  outstandingCollection: string;
}
