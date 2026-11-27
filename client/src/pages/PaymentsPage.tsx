import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, ReceiptIndianRupee, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getMember, memberKeys } from '../services/members';
import { listPayments, paymentKeys } from '../services/payments';
import type { PaymentMethod } from '../types/api';
import { apiErrorMessage } from '../utils/apiError';
import { formatRupees, formatTimestamp } from '../utils/format';
import { methodLabel, paymentPurpose } from '../utils/paymentText';

const pageSize = 20;
const methodFilters: Array<{ value: PaymentMethod | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
];

function readMethod(value: string | null): PaymentMethod | undefined {
  return value === 'CASH' || value === 'UPI' ? value : undefined;
}

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const memberId = searchParams.get('memberId') ?? undefined;
  const method = readMethod(searchParams.get('method'));
  const page = readPage(searchParams.get('page'));

  const member = useQuery({
    queryKey: memberKeys.detail(memberId ?? ''),
    queryFn: () => getMember(memberId!),
    enabled: Boolean(memberId),
  });

  const params = { memberId, method, page, pageSize };
  const payments = useQuery({
    queryKey: paymentKeys.list(params),
    queryFn: () => listPayments(params),
    placeholderData: keepPreviousData,
  });

  function updateParams(changes: { memberId?: string | null; method?: PaymentMethod | undefined; page?: number }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if ('memberId' in changes) {
        if (changes.memberId) next.set('memberId', changes.memberId);
        else next.delete('memberId');
      }
      if ('method' in changes) {
        if (changes.method) next.set('method', changes.method);
        else next.delete('method');
      }
      if (changes.page && changes.page > 1) next.set('page', String(changes.page));
      else next.delete('page');
      return next;
    }, { replace: true });
  }

  const total = payments.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstShown = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastShown = Math.min(page * pageSize, total);
  const recordLink = memberId ? `/payments/new?memberId=${encodeURIComponent(memberId)}` : '/payments/new';

  return (
    <section className="members-page" aria-labelledby="payments-title">
      <header className="section-header">
        <div>
          <h1 id="payments-title">Payments</h1>
          <p>{payments.data ? `${total} ${total === 1 ? 'payment' : 'payments'} recorded` : 'Cash and UPI receipts, newest first'}</p>
        </div>
        <Link to={recordLink} className="action-button primary"><Plus size={18} aria-hidden="true" /> Record payment</Link>
      </header>

      <div className="members-toolbar">
        {memberId && (
          <div className="filter-chip">
            <span>Member: <strong>{member.data?.fullName ?? (member.isError ? 'Unknown member' : 'Loading…')}</strong></span>
            <button type="button" aria-label="Show payments for all members" onClick={() => updateParams({ memberId: null, page: 1 })}><X size={16} /></button>
          </div>
        )}
        <div className="segmented" role="group" aria-label="Filter by payment method">
          {methodFilters.map((filter) => (
            <button
              key={filter.label}
              type="button"
              aria-pressed={method === filter.value}
              className={method === filter.value ? 'selected' : ''}
              onClick={() => updateParams({ method: filter.value, page: 1 })}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {payments.isPending ? (
        <div className="list-card" aria-busy="true" aria-label="Loading payments">
          {Array.from({ length: 5 }, (_, index) => <div className="member-row skeleton" key={index}><span /><span /></div>)}
        </div>
      ) : payments.isError ? (
        <div className="state-card" role="alert">
          <strong>Couldn’t load payments</strong>
          <p>{apiErrorMessage(payments.error, 'Check that the API is running and try again.')}</p>
          <button type="button" className="action-button" onClick={() => void payments.refetch()}>Try again</button>
        </div>
      ) : payments.data.payments.length === 0 ? (
        <div className="state-card">
          <span className="state-icon"><ReceiptIndianRupee size={22} aria-hidden="true" /></span>
          {page > 1 && total > 0 ? (
            <>
              <strong>No payments on this page</strong>
              <button type="button" className="action-button" onClick={() => updateParams({ page: 1 })}>Go to first page</button>
            </>
          ) : (
            <>
              <strong>{memberId || method ? 'No matching payments' : 'No payments yet'}</strong>
              <p>{memberId ? 'Nothing has been recorded for this member yet.' : 'Payments you record will appear here.'}</p>
              <Link to={recordLink} className="action-button primary"><Plus size={18} aria-hidden="true" /> Record payment</Link>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className={`list-card${payments.isPlaceholderData ? ' is-refreshing' : ''}`} aria-busy={payments.isFetching}>
            {payments.data.payments.map((payment) => (
              <li key={payment.id}>
                <Link to={`/payments/${payment.id}`} className={`member-row payment-row${payment.voidedAt ? ' voided' : ''}`}>
                  <span className={`method-badge ${payment.method === 'UPI' ? 'upi' : 'cash'}`} aria-hidden="true">{payment.method === 'UPI' ? 'UPI' : '₹'}</span>
                  <span className="member-row-main">
                    <strong>{memberId ? formatTimestamp(payment.receivedAt) : payment.member.fullName}</strong>
                    <span>{memberId ? paymentPurpose(payment) : `${formatTimestamp(payment.receivedAt)} · ${methodLabel(payment.method)}`}</span>
                  </span>
                  <span className="payment-amount">
                    <strong>{formatRupees(payment.amount)}</strong>
                    {payment.voidedAt && <span className="status-pill danger">Voided</span>}
                  </span>
                  <ChevronRight size={18} className="row-chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Payment pages">
              <button type="button" className="action-button" disabled={page <= 1} onClick={() => updateParams({ page: page - 1 })}><ChevronLeft size={18} aria-hidden="true" /> Previous</button>
              <span>{firstShown}–{lastShown} of {total}</span>
              <button type="button" className="action-button" disabled={page >= totalPages} onClick={() => updateParams({ page: page + 1 })}>Next <ChevronRight size={18} aria-hidden="true" /></button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
