import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CircleAlert, CreditCard, Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { billingKeys, listMemberDues } from '../services/billing';
import { memberKeys } from '../services/members';
import { membershipKeys, listMemberMemberships, renewMembership, startMembership, type PlanPaymentInput } from '../services/memberships';
import { paymentKeys } from '../services/payments';
import type { MemberDetail, MembershipPlan, MembershipRecord, MembershipTermSummary, PaymentMethod } from '../types/api';
import { apiErrorMessage } from '../utils/apiError';
import { formatCalendarDate, formatRupees } from '../utils/format';
import { newIdempotencyKey } from '../utils/idempotency';
import { amountToPaise, paiseToAmount } from '../utils/money';

type FormMode = 'START' | 'RENEW';
const planName: Record<MembershipPlan, string> = { MONTHLY: 'Monthly', THREE_MONTH: 'Three-month' };

function indiaToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function amountDueThrough(periods: Array<{ dueDate: string; outstandingAmount: string }>, cutoff: string, includeCutoff: boolean): number {
  return periods.reduce((total, period) => {
    const dueDate = period.dueDate.slice(0, 10);
    const included = includeCutoff ? dueDate <= cutoff : dueDate < cutoff;
    return included ? total + amountToPaise(period.outstandingAmount) : total;
  }, 0);
}

export function MembershipPlanManager({ member }: { member: MemberDetail }) {
  const memberships = useQuery({
    queryKey: membershipKeys.member(member.id),
    queryFn: () => listMemberMemberships(member.id),
  });
  const dues = useQuery({
    queryKey: billingKeys.memberDues(member.id),
    queryFn: () => listMemberDues(member.id),
  });
  const activeMembership = memberships.data?.find((item) => item.status === 'ACTIVE');
  const activeTerm = activeMembership?.terms.find((term) => term.status === 'ACTIVE') ?? null;
  const [formMode, setFormMode] = useState<FormMode | null>(null);

  if (memberships.isPending || dues.isPending) {
    return <article className="detail-card" aria-busy="true"><h2><CalendarDays size={17} /> Membership plan</h2><p className="muted-text">Loading plan and balance…</p></article>;
  }
  if (memberships.isError || dues.isError) {
    const error = memberships.error ?? dues.error;
    return <article className="detail-card"><h2><CalendarDays size={17} /> Membership plan</h2><p className="form-error" role="alert">{apiErrorMessage(error, 'Could not load membership details.')}</p><button type="button" className="action-button" onClick={() => { void memberships.refetch(); void dues.refetch(); }}>Try again</button></article>;
  }

  const termHistory = memberships.data.flatMap((membership) => membership.terms.map((term) => ({ membership, term })))
    .sort((left, right) => right.term.startsOn.localeCompare(left.term.startsOn));
  const today = indiaToday();
  const renewalDate = activeTerm?.renewalDate.slice(0, 10);
  const renewalDue = Boolean(renewalDate && today >= renewalDate);
  const duesBeforeRenewal = renewalDate ? amountDueThrough(dues.data.duePayments, renewalDate, false) : 0;
  const activePlanDue = amountDueThrough(dues.data.duePayments, today, true);
  const hasActive = Boolean(activeMembership);

  return (
    <article className="detail-card membership-manager" id="membership-plan">
      <div className="membership-card-heading">
        <div><h2><CalendarDays size={17} aria-hidden="true" /> Membership plan</h2><p>Choose between the monthly and three-month plans.</p></div>
        {hasActive && <span className="status-pill ok">Active</span>}
      </div>

      {activeMembership && activeTerm ? (
        <div className="current-plan-card">
          <div className="current-plan-top"><span className="membership-plan-icon"><CreditCard size={18} /></span><div><strong>{planName[activeTerm.plan]} plan</strong><span>{activeTerm.plan === 'MONTHLY' ? '₹700 per month' : '₹2,000 paid for three months'}</span></div></div>
          <div className="current-plan-dates"><span>Current term</span><strong>{formatCalendarDate(activeTerm.startsOn)} – {formatCalendarDate(activeTerm.endsOn)}</strong></div>
          <div className="current-plan-dates"><span>Next renewal</span><strong>{formatCalendarDate(activeTerm.renewalDate)}</strong></div>
        </div>
      ) : activeMembership ? (
        <div className="membership-message" role="status"><CircleAlert size={17} /><span>This membership has no active plan term to renew. Please contact the app administrator before changing it.</span></div>
      ) : (
        <div className="membership-empty-state">
          <span className="membership-plan-icon"><CalendarDays size={18} /></span>
          <div><strong>No active membership</strong><p>Start a plan to create its billing schedule and record the joining payment.</p></div>
        </div>
      )}

      {activeMembership && activeTerm && duesBeforeRenewal > 0 && (
        <div className="membership-message warning" role="status">
          <CircleAlert size={17} />
          <span>Clear {formatRupees(paiseToAmount(duesBeforeRenewal))} in earlier dues before renewal.</span>
          <Link to={`/payments/new?memberId=${encodeURIComponent(member.id)}`}>Record payment</Link>
        </div>
      )}

      {!activeMembership && activePlanDue > 0 && (
        <div className="membership-message warning" role="status">
          <CircleAlert size={17} />
          <span>Clear {formatRupees(paiseToAmount(activePlanDue))} in existing dues before starting another plan.</span>
          <Link to={`/payments/new?memberId=${encodeURIComponent(member.id)}`}>Record payment</Link>
        </div>
      )}

      {termHistory.length > 0 && (
        <details className="membership-history">
          <summary>Plan history <span>{termHistory.length}</span></summary>
          <ul className="simple-list">
            {termHistory.map(({ term }) => (
              <li key={term.id}>
                <div><strong>{planName[term.plan]} · {formatRupees(term.price)}</strong><span>{formatCalendarDate(term.startsOn)} – {formatCalendarDate(term.endsOn)} · {membershipStatus(term.status)}</span></div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {member.status !== 'ACTIVE' ? (
        <p className="field-hint">Reactivate this member before starting or renewing a plan.</p>
      ) : !hasActive ? (
        <button type="button" className="action-button primary" onClick={() => setFormMode(formMode === 'START' ? null : 'START')} disabled={memberships.isFetching || dues.isFetching}>
          <Plus size={17} /> Start a membership plan
        </button>
      ) : activeMembership && activeTerm && renewalDue ? (
        <button type="button" className="action-button primary" onClick={() => setFormMode(formMode === 'RENEW' ? null : 'RENEW')} disabled={memberships.isFetching || dues.isFetching || duesBeforeRenewal > 0}>
          <RefreshCw size={16} /> Renew membership
        </button>
      ) : activeMembership && activeTerm ? (
        <p className="field-hint">Renewal is available on {formatCalendarDate(activeTerm.renewalDate)}.</p>
      ) : null}

      {formMode && <PlanForm key={`${formMode}-${activeMembership?.id ?? 'new'}`} mode={formMode} member={member} membership={activeMembership} duePayments={dues.data.duePayments} onCancel={() => setFormMode(null)} onComplete={() => setFormMode(null)} />}
    </article>
  );
}

function membershipStatus(status: MembershipTermSummary['status']): string {
  return status === 'ACTIVE' ? 'Current term' : 'Completed';
}

function PlanForm({ mode, member, membership, duePayments, onCancel, onComplete }: {
  mode: FormMode;
  member: MemberDetail;
  membership?: MembershipRecord;
  duePayments: Array<{ dueDate: string; outstandingAmount: string }>;
  onCancel: () => void;
  onComplete: () => void;
}) {
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState<MembershipPlan>('MONTHLY');
  const [startDate, setStartDate] = useState(indiaToday);
  const [recordMonthlyPayment, setRecordMonthlyPayment] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [receivedEarlier, setReceivedEarlier] = useState(false);
  const [receivedAt, setReceivedAt] = useState(() => toLocalInputValue(new Date()));
  const [validationError, setValidationError] = useState('');
  const [requestError, setRequestError] = useState('');
  const isPackage = plan === 'THREE_MONTH';
  const receivedDate = receivedEarlier ? new Date(receivedAt) : null;

  const priorBalance = useMemo(() => {
    const cutoff = mode === 'START' ? startDate : membership?.terms.find((term) => term.status === 'ACTIVE')?.renewalDate.slice(0, 10) ?? '';
    return amountDueThrough(duePayments, cutoff, mode === 'START');
  }, [duePayments, mode, membership, startDate]);

  const mutation = useMutation({
    mutationFn: async (payment: PlanPaymentInput | undefined) => {
      if (mode === 'START') return startMembership(member.id, { plan, startDate, ...(payment ? { payment } : {}) });
      if (!membership) throw new Error('No active membership is available to renew.');
      return renewMembership(membership.id, { plan, ...(payment ? { payment } : {}) });
    },
    onSuccess: () => {
      onComplete();
      void queryClient.invalidateQueries({ queryKey: memberKeys.detail(member.id) });
      void queryClient.invalidateQueries({ queryKey: membershipKeys.member(member.id) });
      void queryClient.invalidateQueries({ queryKey: billingKeys.memberDues(member.id) });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: memberKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => {
      setRequestError(apiErrorMessage(error, 'Could not save the plan. Refresh this member before retrying.'));
      void queryClient.invalidateQueries({ queryKey: memberKeys.detail(member.id) });
      void queryClient.invalidateQueries({ queryKey: membershipKeys.member(member.id) });
      void queryClient.invalidateQueries({ queryKey: billingKeys.memberDues(member.id) });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError('');
    setRequestError('');
    const shouldRecord = isPackage || recordMonthlyPayment || (mode === 'RENEW' && amount.trim().length > 0);
    let payment: PlanPaymentInput | undefined;
    if (shouldRecord) {
      const amountValue = isPackage ? '2000' : amount.trim();
      if (!isPackage && (!amountValue || !/^\d{1,3}(?:\.\d{1,2})?$/.test(amountValue) || amountToPaise(amountValue) > 70_000 || amountToPaise(amountValue) <= 0)) {
        setValidationError('Enter a monthly payment from ₹0.01 to ₹700.');
        return;
      }
      if (receivedEarlier && (!receivedDate || Number.isNaN(receivedDate.getTime()) || receivedDate.getTime() > Date.now())) {
        setValidationError('Enter a valid payment date and time that is not in the future.');
        return;
      }
      if (mode === 'START' && receivedEarlier && receivedAt.slice(0, 10) < startDate) {
        setValidationError('The payment date cannot be before the plan start date.');
        return;
      }
      payment = {
        amount: amountValue,
        method,
        idempotencyKey: newIdempotencyKey(),
        ...(receivedEarlier && receivedDate ? { receivedAt: receivedDate.toISOString() } : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      };
    }
    if (priorBalance > 0) {
      setValidationError(`Clear the previous balance of ${formatRupees(paiseToAmount(priorBalance))} before ${mode === 'START' ? 'starting' : 'renewing'} a plan.`);
      return;
    }
    mutation.mutate(payment);
  }

  const title = mode === 'START' ? 'Start plan' : 'Renew plan';
  return (
    <form className="membership-plan-form" onSubmit={handleSubmit}>
      <div className="plan-form-heading"><h3>{title}</h3><p>{mode === 'START' ? 'Choose the plan and enter the date the member started.' : 'Choose the next term. Earlier dues must already be paid.'}</p></div>

      <fieldset className="plan-choice-field">
        <legend>Membership plan</legend>
        <div className="plan-choice-grid">
          <label className={`plan-choice${plan === 'MONTHLY' ? ' selected' : ''}`}>
            <input type="radio" name={`plan-${mode}`} value="MONTHLY" checked={plan === 'MONTHLY'} onChange={() => setPlan('MONTHLY')} />
            <span><strong>Monthly</strong><b>₹700 / month</b><small>Partial monthly payment is allowed.</small></span>
          </label>
          <label className={`plan-choice${plan === 'THREE_MONTH' ? ' selected' : ''}`}>
            <input type="radio" name={`plan-${mode}`} value="THREE_MONTH" checked={isPackage} onChange={() => setPlan('THREE_MONTH')} />
            <span><strong>Three-month</strong><b>₹2,000 upfront</b><small>Full payment only; covers three months.</small></span>
          </label>
        </div>
      </fieldset>

      {mode === 'START' && <div className="form-field"><label htmlFor={`membership-start-date-${member.id}`}>Plan start date</label><input id={`membership-start-date-${member.id}`} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /><p className="field-hint">Billing follows this date each month, even if a payment is late.</p></div>}

      {isPackage ? (
        <div className="package-payment-box">
          <div><strong>Amount to collect</strong><span>₹2,000 in full · no installments</span></div>
          <PaymentFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} receivedEarlier={receivedEarlier} setReceivedEarlier={setReceivedEarlier} receivedAt={receivedAt} setReceivedAt={setReceivedAt} memberId={member.id} mode={mode} maxDate={toLocalInputValue(new Date())} />
        </div>
      ) : (
        <div className="monthly-initial-payment">
          {mode === 'START' && <label className="checkbox-row"><input type="checkbox" checked={recordMonthlyPayment} onChange={(event) => setRecordMonthlyPayment(event.target.checked)} /> Record a monthly payment now</label>}
          {(mode === 'RENEW' || recordMonthlyPayment) && (
            <>
              <div className="form-field"><label htmlFor={`monthly-start-amount-${member.id}`}>Amount received <span className="optional">(up to ₹700)</span></label><div className="phone-input"><span className="phone-prefix" aria-hidden="true">₹</span><input id={`monthly-start-amount-${member.id}`} inputMode="decimal" autoComplete="off" placeholder="700" value={amount} onChange={(event) => setAmount(event.target.value)} max="700" /></div></div>
              <PaymentFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} receivedEarlier={receivedEarlier} setReceivedEarlier={setReceivedEarlier} receivedAt={receivedAt} setReceivedAt={setReceivedAt} memberId={member.id} mode={mode} maxDate={toLocalInputValue(new Date())} />
            </>
          )}
          {mode === 'START' && !recordMonthlyPayment && <p className="field-hint">You can start the monthly schedule now and record payment later if no money has been received yet.</p>}
        </div>
      )}

      {priorBalance > 0 && <p className="form-error" role="alert">Clear previous dues of {formatRupees(paiseToAmount(priorBalance))} before starting or renewing a plan.</p>}
      {validationError && <p className="form-error" role="alert">{validationError}</p>}
      {requestError && <p className="form-error" role="alert">{requestError}</p>}
      <div className="form-actions start">
        <button type="button" className="action-button" onClick={onCancel} disabled={mutation.isPending}>Cancel</button>
        <button type="submit" className="action-button primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving plan…' : `${mode === 'START' ? 'Start' : 'Renew'} ${planName[plan].toLowerCase()} plan`}
        </button>
      </div>
      <p className="field-hint">If the connection drops while saving, wait for the member details to refresh before trying again.</p>
    </form>
  );
}

function PaymentFields({ method, setMethod, reference, setReference, receivedEarlier, setReceivedEarlier, receivedAt, setReceivedAt, memberId, mode, maxDate }: {
  method: PaymentMethod;
  setMethod: (method: PaymentMethod) => void;
  reference: string;
  setReference: (reference: string) => void;
  receivedEarlier: boolean;
  setReceivedEarlier: (value: boolean) => void;
  receivedAt: string;
  setReceivedAt: (value: string) => void;
  memberId: string;
  mode: FormMode;
  maxDate: string;
}) {
  return (
    <div className="plan-payment-fields">
      <fieldset className="form-field method-field"><legend>Paid by</legend><div className="segmented large">
        {([['CASH', 'Cash'], ['UPI', 'UPI']] as const).map(([value, label]) => <label key={value} className={method === value ? 'selected' : ''}><input type="radio" name={`plan-method-${mode}-${memberId}`} value={value} checked={method === value} onChange={() => setMethod(value)} />{label}</label>)}
      </div></fieldset>
      <div className="form-field"><label htmlFor={`plan-reference-${memberId}`}>Reference <span className="optional">(optional)</span></label><input id={`plan-reference-${memberId}`} value={reference} maxLength={191} onChange={(event) => setReference(event.target.value)} placeholder="UPI transaction ID or receipt note" /></div>
      <div className="form-field"><label className="checkbox-row"><input type="checkbox" checked={receivedEarlier} onChange={(event) => setReceivedEarlier(event.target.checked)} /> Money was received earlier</label>
        {receivedEarlier && <><label className="visually-hidden" htmlFor={`plan-received-at-${memberId}`}>Payment received on</label><input id={`plan-received-at-${memberId}`} type="datetime-local" value={receivedAt} max={maxDate} onChange={(event) => setReceivedAt(event.target.value)} /><p className="field-hint">Enter the actual date and time the money was received.</p></>}
      </div>
    </div>
  );
}
