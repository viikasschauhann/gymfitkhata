import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Ban, History, Plus, ReceiptIndianRupee } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { billingKeys } from '../services/billing';
import { getPayment, paymentKeys, voidPayment } from '../services/payments';
import type { AuditEntry, PaymentDetail } from '../types/api';
import { apiErrorFields, apiErrorMessage, apiErrorStatus } from '../utils/apiError';
import { formatCalendarDate, formatRupees, formatTimestamp } from '../utils/format';
import { methodLabel, paymentPurpose } from '../utils/paymentText';

const auditLabels: Record<string, string> = {
  MONTHLY_PAYMENT_RECORDED: 'Payment recorded',
  PAYMENT_RECORD_VOIDED: 'Payment voided',
  THREE_MONTH_PLAN_PAID: 'Three-month plan paid',
  MONTHLY_PLAN_PAYMENT_RECORDED: 'Paid when the monthly plan started',
};

export function PaymentDetailsPage() {
  const { paymentId = '' } = useParams();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const payment = useQuery({ queryKey: paymentKeys.detail(paymentId), queryFn: () => getPayment(paymentId) });

  if (payment.isPending) return <div className="state-card" aria-busy="true">Loading payment…</div>;
  if (payment.isError) {
    const notFound = apiErrorStatus(payment.error) === 404;
    return (
      <div className="state-card" role="alert">
        <strong>{notFound ? 'Payment not found' : 'Couldn’t load this payment'}</strong>
        <p>{notFound ? 'The link may be wrong.' : apiErrorMessage(payment.error, 'Check that the API is running and try again.')}</p>
        {notFound ? <Link to="/payments" className="action-button">Back to payments</Link> : <button type="button" className="action-button" onClick={() => void payment.refetch()}>Try again</button>}
      </div>
    );
  }

  const data = payment.data;
  const isVoided = Boolean(data.voidedAt);

  return (
    <section className="member-details-page" aria-labelledby="payment-title">
      <Link to={`/payments?memberId=${encodeURIComponent(data.member.id)}`} className="back-nav"><ArrowLeft size={18} aria-hidden="true" /> {data.member.fullName}’s payments</Link>
      {notice && <p className="notice-banner" role="status">{notice}</p>}

      <header className={`profile-card payment-hero${isVoided ? ' voided' : ''}`}>
        <span className="state-icon" aria-hidden="true"><ReceiptIndianRupee size={22} /></span>
        <div className="profile-main">
          <h1 id="payment-title">{formatRupees(data.amount)}</h1>
          <span className="muted-text">{methodLabel(data.method)} · {formatTimestamp(data.receivedAt)}</span>
          <span className={`status-pill ${isVoided ? 'danger' : 'ok'}`}>{isVoided ? 'Voided' : 'Recorded'}</span>
        </div>
      </header>

      {isVoided && (
        <p className="warning-text">
          Voided on {formatTimestamp(data.voidedAt!)}. Reason: {data.voidReason ?? 'not recorded'}. This payment no longer counts towards any fee; the record is kept for history.
        </p>
      )}

      <div className="details-grid">
        <article className="detail-card">
          <h2>Details</h2>
          <dl className="detail-list">
            <div><dt>Member</dt><dd><Link to={`/members/${data.member.id}`} className="inline-link">{data.member.fullName}</Link></dd></div>
            <div><dt>Mobile</dt><dd>{data.member.phone}</dd></div>
            <div><dt>Paid by</dt><dd>{methodLabel(data.method)}</dd></div>
            <div><dt>Reference</dt><dd>{data.reference || '—'}</dd></div>
            <div><dt>Recorded by</dt><dd>{data.recordedBy.email}</dd></div>
            <div><dt>Entered on</dt><dd><time dateTime={data.createdAt}>{formatTimestamp(data.createdAt)}</time></dd></div>
          </dl>
        </article>

        <article className="detail-card">
          <h2>What it paid for</h2>
          {data.membershipTerm ? (
            <p className="muted-text">
              Three-month plan, {formatCalendarDate(data.membershipTerm.startsOn)} – {formatCalendarDate(data.membershipTerm.endsOn)} ({formatRupees(data.membershipTerm.price)}).
            </p>
          ) : data.allocations.length === 0 ? (
            <p className="muted-text">{paymentPurpose(data)}</p>
          ) : (
            <ul className="simple-list">
              {data.allocations.map((allocation) => (
                <li key={allocation.id}>
                  <div>
                    <strong>Fee due {formatCalendarDate(allocation.billingPeriod.dueDate)}</strong>
                    <span>Monthly fee {formatRupees(allocation.billingPeriod.expectedAmount)}</span>
                  </div>
                  <strong>{formatRupees(allocation.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      <AuditHistory entries={data.auditLogs} />

      <div className="form-actions start">
        <Link to={`/payments/new?memberId=${encodeURIComponent(data.member.id)}`} className="action-button primary"><Plus size={18} aria-hidden="true" /> Record another payment</Link>
      </div>

      {!isVoided && <VoidPayment payment={data} />}
    </section>
  );
}

function AuditHistory({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <article className="detail-card">
      <h2><History size={17} aria-hidden="true" /> History</h2>
      <ul className="simple-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <div>
              <strong>{auditLabels[entry.action] ?? entry.action.replace(/_/g, ' ').toLowerCase()}</strong>
              <span>
                {formatTimestamp(entry.createdAt)}
                {typeof entry.details?.reason === 'string' ? ` · ${entry.details.reason}` : ''}
                {typeof entry.details?.remainingMemberDue === 'string' ? ` · balance left ${formatRupees(entry.details.remainingMemberDue)}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

function VoidPayment({ payment }: { payment: PaymentDetail }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();

  const mutation = useMutation({
    mutationFn: () => voidPayment(payment.id, reason.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      void queryClient.invalidateQueries({ queryKey: billingKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setOpen(false);
    },
    onError: (error) => setReasonError(apiErrorFields(error).reason),
  });

  if (payment.membershipTermId) {
    return (
      <article className="detail-card status-card">
        <h2><Ban size={17} aria-hidden="true" /> Void payment</h2>
        <p className="muted-text">Three-month plan payments can’t be voided yet, because no refund policy has been decided for packages.</p>
      </article>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setReasonError('Enter a reason of at least five characters.');
      document.getElementById('void-reason')?.focus();
      return;
    }
    mutation.mutate();
  }

  return (
    <article className="detail-card status-card">
      <h2><Ban size={17} aria-hidden="true" /> Void payment</h2>
      <p className="muted-text">
        Use this if the payment was entered by mistake (wrong member, wrong amount, or recorded twice). The fees it paid become due again.
        To fix an amount, void this payment and then record the correct one.
      </p>
      {!open ? (
        <button type="button" className="action-button danger-outline" onClick={() => setOpen(true)}>Void this payment</button>
      ) : (
        <form className="void-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="void-reason">Reason</label>
            <textarea
              id="void-reason"
              rows={3}
              maxLength={500}
              value={reason}
              placeholder="e.g. Entered ₹700 instead of ₹500"
              onChange={(event) => { setReason(event.target.value); setReasonError(undefined); }}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? 'void-reason-error' : undefined}
            />
            {reasonError && <p className="field-error" id="void-reason-error">{reasonError}</p>}
          </div>
          {mutation.isError && !reasonError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'Could not void this payment.')}</p>}
          <div className="form-actions">
            <button type="button" className="action-button" onClick={() => setOpen(false)} disabled={mutation.isPending}>Cancel</button>
            <button type="submit" className="action-button danger" disabled={mutation.isPending}>{mutation.isPending ? 'Voiding…' : `Void ${formatRupees(payment.amount)} payment`}</button>
          </div>
        </form>
      )}
    </article>
  );
}
