import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Banknote, CheckCircle2, ChevronRight, CircleAlert, Phone, Search, Smartphone, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { billingKeys, listMemberDues } from '../services/billing';
import { getMember, listMembers, memberKeys } from '../services/members';
import { paymentKeys, recordPayment, type RecordPaymentInput } from '../services/payments';
import type { DuePeriod, PaymentMethod } from '../types/api';
import { apiErrorCode, apiErrorFields, apiErrorMessage, apiErrorStatus } from '../utils/apiError';
import { formatCalendarDate, formatRupees, initials } from '../utils/format';
import { newIdempotencyKey } from '../utils/idempotency';
import { amountToPaise, paiseToAmount, parseAmountInput, sumAmounts } from '../utils/money';

/** "YYYY-MM-DDTHH:mm" in the device's local time, the format <input type="datetime-local"> uses. */
function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function RecordPaymentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const memberId = searchParams.get('memberId');

  function selectMember(id: string | null) {
    setSearchParams(id ? { memberId: id } : {}, { replace: true });
  }

  return (
    <section className="member-form-page" aria-labelledby="record-payment-title">
      <Link to={memberId ? `/members/${memberId}` : '/payments'} className="back-nav">
        <ArrowLeft size={18} aria-hidden="true" /> {memberId ? 'Back to member' : 'Back to payments'}
      </Link>
      <header className="section-header">
        <div>
          <h1 id="record-payment-title">Record payment</h1>
          <p>Monthly fees are cleared oldest month first. Three-month plans are paid when the plan is started.</p>
        </div>
      </header>
      {memberId ? <PaymentForm key={memberId} memberId={memberId} onChangeMember={() => selectMember(null)} /> : <MemberPicker onSelect={selectMember} />}
    </section>
  );
}

function MemberPicker({ onSelect }: { onSelect: (memberId: string) => void }) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 300);
  const params = { search: debounced || undefined, page: 1, pageSize: 8 };
  const members = useQuery({ queryKey: memberKeys.list(params), queryFn: () => listMembers(params) });

  return (
    <div className="form-card">
      <div className="form-field">
        <label htmlFor="payment-member-search">Who is paying?</label>
        <div className="field-search">
          <Search size={18} aria-hidden="true" />
          <input
            id="payment-member-search"
            type="search"
            inputMode="search"
            placeholder="Search by name or mobile number"
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
            autoFocus
          />
          {search && <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setSearch('')}><X size={16} /></button>}
        </div>
      </div>
      {members.isPending ? (
        <p className="muted-text" aria-busy="true">Loading members…</p>
      ) : members.isError ? (
        <p className="form-error" role="alert">{apiErrorMessage(members.error, 'Couldn’t load members.')}</p>
      ) : members.data.members.length === 0 ? (
        <p className="muted-text">{debounced ? 'No members match that search.' : 'No members yet. Add a member first.'}</p>
      ) : (
        <ul className="list-card picker-list" aria-label="Members">
          {members.data.members.map((member) => (
            <li key={member.id}>
              <button type="button" className="member-row" onClick={() => onSelect(member.id)}>
                <span className="avatar-circle" aria-hidden="true">{initials(member.fullName)}</span>
                <span className="member-row-main">
                  <strong>{member.fullName}</strong>
                  <span><Phone size={13} aria-hidden="true" /> {member.phone}</span>
                </span>
                {member.status === 'INACTIVE' && <span className="status-pill muted">Inactive</span>}
                <ChevronRight size={18} className="row-chevron" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface FormErrors {
  amount?: string;
  method?: string;
  reference?: string;
  receivedAt?: string;
}

function PaymentForm({ memberId, onChangeMember }: { memberId: string; onChangeMember: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const member = useQuery({ queryKey: memberKeys.detail(memberId), queryFn: () => getMember(memberId) });
  const dues = useQuery({ queryKey: billingKeys.memberDues(memberId), queryFn: () => listMemberDues(memberId), staleTime: 0 });

  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [reference, setReference] = useState('');
  const [receivedEarlier, setReceivedEarlier] = useState(false);
  const [receivedAtInput, setReceivedAtInput] = useState(() => toLocalInputValue(new Date()));
  const [errors, setErrors] = useState<FormErrors>({});
  // One key per payment attempt. Kept across network failures (the first try may have been saved), replaced
  // after the server definitively rejects an attempt.
  const idempotencyKey = useRef(newIdempotencyKey());

  const receivedAt = receivedEarlier ? new Date(receivedAtInput) : null;
  const receivedAtValid = !receivedAt || !Number.isNaN(receivedAt.getTime());
  // The server allocates to periods due on or before the receipt's (UTC) date; mirror it exactly.
  const cutoff = (receivedAt && receivedAtValid ? receivedAt : new Date()).toISOString().slice(0, 10);

  const { payable, upcoming } = useMemo(() => {
    const periods = dues.data?.duePayments ?? [];
    return {
      payable: periods.filter((period) => period.dueDate.slice(0, 10) <= cutoff),
      upcoming: periods.filter((period) => period.dueDate.slice(0, 10) > cutoff),
    };
  }, [dues.data, cutoff]);
  const payablePaise = sumAmounts(payable.map((period) => period.outstandingAmount));
  const amount = parseAmountInput(amountInput);
  const amountPaise = amount ? amountToPaise(amount) : 0;

  const mutation = useMutation({
    mutationFn: (input: RecordPaymentInput) => recordPayment(input),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: billingKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/payments/${result.payment.id}`, {
        replace: true,
        state: { notice: result.replayed ? 'This payment had already been recorded. Showing the saved record; nothing was added twice.' : 'Payment recorded.' },
      });
    },
    onError: (error) => {
      const status = apiErrorStatus(error);
      if (status !== undefined && status < 500) {
        // The server rejected this attempt and saved nothing, so the next attempt needs a fresh key.
        idempotencyKey.current = newIdempotencyKey();
        void dues.refetch();
      }
      const fields = apiErrorFields(error);
      const next: FormErrors = {};
      for (const field of ['amount', 'method', 'reference', 'receivedAt'] as const) if (fields[field]) next[field] = fields[field];
      if (apiErrorCode(error) === 'PAYMENT_EXCEEDS_DUE') next.amount = apiErrorMessage(error, 'Amount is more than the balance due.');
      setErrors(next);
    },
  });

  function validate(): FormErrors {
    const next: FormErrors = {};
    if (!amountInput.trim()) next.amount = 'Enter the amount received.';
    else if (!amount) next.amount = 'Enter a rupee amount like 700 or 450.50.';
    else if (amountPaise > payablePaise) next.amount = `Amount can’t be more than the ${formatRupees(paiseToAmount(payablePaise))} currently due. Advance payments aren’t supported yet.`;
    if (reference.trim().length > 191) next.reference = 'Reference must be 191 characters or fewer.';
    if (receivedEarlier) {
      if (!receivedAt || !receivedAtValid) next.receivedAt = 'Enter when the money was received.';
      else if (receivedAt.getTime() > Date.now() + 60_000) next.receivedAt = 'Received time can’t be in the future.';
    }
    return next;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    const next = validate();
    setErrors(next);
    const firstInvalid = (['amount', 'reference', 'receivedAt'] as const).find((field) => next[field]);
    if (firstInvalid) {
      document.getElementById(`payment-${firstInvalid}`)?.focus();
      return;
    }
    mutation.mutate({
      memberId,
      amount: amount!,
      method,
      idempotencyKey: idempotencyKey.current,
      ...(receivedEarlier && receivedAt ? { receivedAt: receivedAt.toISOString() } : {}),
      ...(reference.trim() ? { reference: reference.trim() } : {}),
    });
  }

  function setAmount(value: string) {
    setAmountInput(value);
    if (errors.amount) setErrors((current) => ({ ...current, amount: undefined }));
  }

  if (member.isPending || dues.isPending) return <div className="state-card" aria-busy="true">Loading member balance…</div>;
  if (member.isError || dues.isError) {
    const error = member.error ?? dues.error;
    const notFound = apiErrorStatus(error) === 404;
    return (
      <div className="state-card" role="alert">
        <strong>{notFound ? 'Member not found' : 'Couldn’t load this member’s balance'}</strong>
        <p>{apiErrorMessage(error, 'Check that the API is running and try again.')}</p>
        <div className="form-actions">
          <button type="button" className="action-button" onClick={onChangeMember}>Choose another member</button>
          {!notFound && <button type="button" className="action-button primary" onClick={() => { void member.refetch(); void dues.refetch(); }}>Try again</button>}
        </div>
      </div>
    );
  }

  const nextUpcoming = upcoming[0];
  const hasActiveMembership = member.data.memberships.some((membership) => membership.status === 'ACTIVE');
  const preview = allocationPreview(payable, amountPaise);
  const generalError = mutation.isError && !Object.values(errors).some(Boolean) ? friendlyPaymentError(mutation.error) : null;

  return (
    <>
      <div className="profile-card compact">
        <span className="avatar-circle" aria-hidden="true">{initials(member.data.fullName)}</span>
        <div className="profile-main">
          <strong className="profile-name">{member.data.fullName}</strong>
          <span className="muted-text">{member.data.phone}{member.data.status === 'INACTIVE' ? ' · Inactive member' : ''}</span>
        </div>
        <button type="button" className="action-button" onClick={onChangeMember}>Change</button>
      </div>

      <article className="detail-card" aria-labelledby="dues-title">
        <div className="balance-header">
          <h2 id="dues-title">Balance due now</h2>
          <strong className={`balance-amount${payablePaise > 0 ? ' owing' : ''}`}>{formatRupees(paiseToAmount(payablePaise))}</strong>
        </div>
        {payable.length > 0 ? (
          <ul className="simple-list">
            {payable.map((period) => (
              <li key={period.id}>
                <div>
                  <strong>{formatCalendarDate(period.dueDate)}</strong>
                  <span>{formatCalendarDate(period.periodStart)} – {formatCalendarDate(period.periodEnd)}{period.outstandingAmount !== period.expectedAmount && amountToPaise(period.outstandingAmount) < amountToPaise(period.expectedAmount) ? ` · ${formatRupees(period.outstandingAmount)} left of ${formatRupees(period.expectedAmount)}` : ''}</span>
                </div>
                <span className="due-cell">
                  <strong>{formatRupees(period.outstandingAmount)}</strong>
                  <span className={`status-pill ${period.status === 'OVERDUE' ? 'danger' : 'warn'}`}>{period.status === 'OVERDUE' ? 'Overdue' : period.status === 'DUE_TODAY' ? 'Due today' : 'Due'}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-text">
            {!hasActiveMembership && (dues.data.duePayments.length === 0)
              ? 'This member has no active membership and nothing is owed.'
              : 'Nothing is due right now.'}
            {nextUpcoming ? ` Next fee: ${formatRupees(nextUpcoming.outstandingAmount)} on ${formatCalendarDate(nextUpcoming.dueDate)}.` : ''}
          </p>
        )}
        {payable.length > 0 && nextUpcoming && (
          <p className="muted-text">Next fee after this: {formatRupees(nextUpcoming.outstandingAmount)} on {formatCalendarDate(nextUpcoming.dueDate)}.</p>
        )}
      </article>

      {payablePaise === 0 ? (
        <div className="state-card">
          <span className="state-icon"><CheckCircle2 size={22} aria-hidden="true" /></span>
          <strong>No payment needed</strong>
          <p>Payments can only be recorded against fees that are already due. Advance payments aren’t supported yet.</p>
          <div className="form-actions">
            <Link to={`/members/${memberId}`} className="action-button">View member</Link>
            <button type="button" className="action-button" onClick={onChangeMember}>Choose another member</button>
          </div>
        </div>
      ) : (
        <form className="form-card" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="payment-amount">Amount received</label>
            <div className="phone-input">
              <span className="phone-prefix" aria-hidden="true">₹</span>
              <input
                id="payment-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="700"
                value={amountInput}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'payment-amount-error' : undefined}
              />
            </div>
            <div className="quick-amounts" role="group" aria-label="Quick amounts">
              <button type="button" onClick={() => setAmount(paiseToAmount(payablePaise))}>Full balance {formatRupees(paiseToAmount(payablePaise))}</button>
              {payable.length > 1 && (
                <button type="button" onClick={() => setAmount(payable[0]!.outstandingAmount.replace(/\.00$/, ''))}>Oldest month {formatRupees(payable[0]!.outstandingAmount)}</button>
              )}
            </div>
            {errors.amount && <p className="field-error" id="payment-amount-error">{errors.amount}</p>}
          </div>

          <fieldset className="form-field method-field">
            <legend>Paid by</legend>
            <div className="segmented large">
              {([['CASH', 'Cash', Banknote], ['UPI', 'UPI', Smartphone]] as const).map(([value, label, Icon]) => (
                <label key={value} className={method === value ? 'selected' : ''}>
                  <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
                  <Icon size={18} aria-hidden="true" /> {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="form-field">
            <label htmlFor="payment-reference">{method === 'UPI' ? 'UPI transaction ID' : 'Reference'} <span className="optional">(optional)</span></label>
            <input
              id="payment-reference"
              autoComplete="off"
              value={reference}
              maxLength={191}
              placeholder={method === 'UPI' ? 'e.g. 4321 0987 6543' : 'Receipt number or note'}
              onChange={(event) => setReference(event.target.value)}
              aria-invalid={Boolean(errors.reference)}
              aria-describedby={errors.reference ? 'payment-reference-error' : undefined}
            />
            {errors.reference && <p className="field-error" id="payment-reference-error">{errors.reference}</p>}
          </div>

          <div className="form-field">
            <label className="checkbox-row">
              <input type="checkbox" checked={receivedEarlier} onChange={(event) => setReceivedEarlier(event.target.checked)} />
              Money was received earlier (not just now)
            </label>
            {receivedEarlier && (
              <>
                <label htmlFor="payment-receivedAt" className="visually-hidden">Received on</label>
                <input
                  id="payment-receivedAt"
                  type="datetime-local"
                  value={receivedAtInput}
                  max={toLocalInputValue(new Date())}
                  onChange={(event) => setReceivedAtInput(event.target.value)}
                  aria-invalid={Boolean(errors.receivedAt)}
                  aria-describedby="payment-receivedAt-hint"
                />
                <p className="field-hint" id="payment-receivedAt-hint">Only fees that were due by this date can be paid with it.</p>
                {errors.receivedAt && <p className="field-error">{errors.receivedAt}</p>}
              </>
            )}
          </div>

          {preview.length > 0 && (
            <div className="allocation-preview" aria-live="polite">
              <strong>This payment will clear</strong>
              <ul>
                {preview.map((line) => (
                  <li key={line.period.id}>
                    <span>{formatCalendarDate(line.period.dueDate)}</span>
                    <span>{formatRupees(paiseToAmount(line.appliedPaise))}{line.leftPaise > 0 ? ` (₹${paiseToAmount(line.leftPaise)} still due)` : ' · fully paid'}</span>
                  </li>
                ))}
              </ul>
              {amountPaise <= payablePaise && (
                <span className="muted-text">Balance after payment: {formatRupees(paiseToAmount(payablePaise - amountPaise))}</span>
              )}
            </div>
          )}

          {generalError && <p className="form-error" role="alert"><CircleAlert size={15} aria-hidden="true" /> {generalError}</p>}

          <div className="form-actions">
            <Link to={`/members/${memberId}`} className="action-button">Cancel</Link>
            <button type="submit" className="action-button primary" disabled={mutation.isPending}>
              {mutation.isPending ? 'Recording…' : amount && amountPaise <= payablePaise ? `Record ${formatRupees(amount)}` : 'Record payment'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

/** Mirrors the server's oldest-first allocation so the trainer can see where the money goes before saving. */
function allocationPreview(payable: DuePeriod[], amountPaise: number) {
  const lines: Array<{ period: DuePeriod; appliedPaise: number; leftPaise: number }> = [];
  let remaining = amountPaise;
  for (const period of payable) {
    if (remaining <= 0) break;
    const outstanding = amountToPaise(period.outstandingAmount);
    const applied = Math.min(remaining, outstanding);
    lines.push({ period, appliedPaise: applied, leftPaise: outstanding - applied });
    remaining -= applied;
  }
  return lines;
}

function friendlyPaymentError(error: unknown): string {
  switch (apiErrorCode(error)) {
    case 'NO_DUES':
      return 'Nothing is due for this member any more. The balance may have just been paid. It has been refreshed above.';
    case 'IDEMPOTENCY_KEY_REUSED':
    case 'DUPLICATE_PAYMENT':
      return 'An earlier attempt may already have been saved. Check this member’s payments before trying again.';
    case 'PAYMENT_CONFLICT':
      return 'Another payment for this member was saved at the same moment. The balance has been refreshed; check it and try again.';
    default:
      if (apiErrorStatus(error) === undefined) {
        return 'No response from the server. Check the connection and tap Record again; it is safe to retry, and the payment will not be saved twice.';
      }
      return apiErrorMessage(error, 'Could not record this payment. Please try again.');
  }
}
