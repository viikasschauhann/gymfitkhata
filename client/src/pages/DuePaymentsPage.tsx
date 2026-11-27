import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Clock3, CreditCard, IndianRupee } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { billingKeys, listDuePayments, type DuePaymentsWindow } from '../services/billing';
import type { DuePeriod } from '../types/api';
import { apiErrorMessage } from '../utils/apiError';
import { formatCalendarDate, formatRupees, formatToday } from '../utils/format';

const pageSize = 50;
const filters: Array<{ value: DuePaymentsWindow; label: string }> = [
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'TODAY', label: 'Due today' },
  { value: 'UPCOMING', label: 'Next 7 days' },
  { value: 'ALL', label: 'All outstanding' },
];

function readWindow(value: string | null): DuePaymentsWindow {
  return value === 'TODAY' || value === 'UPCOMING' || value === 'ALL' ? value : 'OVERDUE';
}

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function statusLabel(status: DuePeriod['status']): string {
  return status === 'OVERDUE' ? 'Overdue' : status === 'DUE_TODAY' ? 'Due today' : 'Upcoming';
}

function planLabel(plan: DuePeriod['plan']): string {
  return plan === 'THREE_MONTH' ? 'Three-month plan' : 'Monthly plan';
}

export function DuePaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const window = readWindow(searchParams.get('window'));
  const page = readPage(searchParams.get('page'));
  const due = useQuery({
    queryKey: billingKeys.dueList(window, page, pageSize),
    queryFn: () => listDuePayments({ window, page, pageSize }),
    placeholderData: keepPreviousData,
  });

  function updateParams(changes: { window?: DuePaymentsWindow; page?: number }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (changes.window) {
        if (changes.window === 'OVERDUE') next.delete('window');
        else next.set('window', changes.window);
      }
      if (changes.page && changes.page > 1) next.set('page', String(changes.page));
      else next.delete('page');
      return next;
    }, { replace: true });
  }

  const total = due.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstShown = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastShown = Math.min(page * pageSize, total);

  return (
    <section className="members-page dues-page" aria-labelledby="due-payments-title">
      <header className="section-header">
        <div>
          <h1 id="due-payments-title">Due payments</h1>
          <p>{due.data ? `${total} ${total === 1 ? 'billing period' : 'billing periods'} · ` : ''}{formatToday()} · Indian Standard Time</p>
        </div>
        <Link to="/payments/new" className="action-button primary"><IndianRupee size={17} aria-hidden="true" /> Record payment</Link>
      </header>

      <div className="dues-intro">
        <Clock3 size={17} aria-hidden="true" />
        <p>Balances stay attached to their original billing periods. Partial monthly payments remain due until cleared; three-month package months are already covered.</p>
      </div>

      <div className="dues-filters" role="group" aria-label="Filter due billing periods">
        {filters.map((filter) => (
          <button key={filter.value} type="button" aria-pressed={window === filter.value} className={window === filter.value ? 'selected' : ''} onClick={() => updateParams({ window: filter.value, page: 1 })}>
            {filter.label}{window === filter.value && due.data && <span>{total}</span>}
          </button>
        ))}
      </div>

      {due.isPending ? (
        <div className="list-card" aria-busy="true" aria-label="Loading due payments">
          {Array.from({ length: 5 }, (_, index) => <div className="member-row skeleton" key={index}><span /><span /></div>)}
        </div>
      ) : due.isError ? (
        <div className="state-card" role="alert">
          <span className="state-icon"><AlertCircle size={22} aria-hidden="true" /></span>
          <strong>Couldn’t load due payments</strong>
          <p>{apiErrorMessage(due.error, 'Check that the API and database are available, then try again.')}</p>
          <button type="button" className="action-button" onClick={() => void due.refetch()}>Try again</button>
        </div>
      ) : due.data.duePayments.length === 0 ? (
        <div className="state-card">
          <span className="state-icon"><CheckCircle2 size={22} aria-hidden="true" /></span>
          <strong>{page > 1 && total > 0 ? 'No billing periods on this page' : `No ${window === 'OVERDUE' ? 'overdue' : window === 'TODAY' ? 'payments due today' : window === 'UPCOMING' ? 'upcoming' : 'outstanding'} payments`}</strong>
          {page > 1 && total > 0 ? <button type="button" className="action-button" onClick={() => updateParams({ page: 1 })}>Go to first page</button> : <p>There are no unpaid balances in this view. Paid periods and months covered by a three-month plan are not listed.</p>}
        </div>
      ) : (
        <>
          <ul className={`list-card dues-list${due.isPlaceholderData ? ' is-refreshing' : ''}`} aria-busy={due.isFetching}>
            {due.data.duePayments.map((period) => <DuePeriodRow key={period.id} period={period} />)}
          </ul>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Due payment pages">
              <button type="button" className="action-button" disabled={page <= 1 || due.isFetching} onClick={() => updateParams({ page: page - 1 })}><ChevronLeft size={18} aria-hidden="true" /> Previous</button>
              <span>{firstShown}–{lastShown} of {total}</span>
              <button type="button" className="action-button" disabled={page >= totalPages || due.isFetching} onClick={() => updateParams({ page: page + 1 })}>Next <ChevronRight size={18} aria-hidden="true" /></button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

function DuePeriodRow({ period }: { period: DuePeriod }) {
  return (
    <li className="due-period-item">
      <div className="due-member-row">
        <span className={`due-period-icon ${period.status === 'OVERDUE' ? 'overdue' : period.status === 'DUE_TODAY' ? 'today' : ''}`} aria-hidden="true">
          {period.status === 'OVERDUE' ? <AlertCircle size={19} /> : <CalendarClock size={19} />}
        </span>
        <div className="due-member-main">
          <Link className="due-member-name" to={`/members/${encodeURIComponent(period.member.id)}`}>{period.member.fullName}</Link>
          <span>{planLabel(period.plan)} <span aria-hidden="true">·</span> {period.member.phone}</span>
        </div>
        <span className={`status-pill ${period.status === 'OVERDUE' ? 'danger' : period.status === 'DUE_TODAY' ? 'warn' : 'muted'}`}>{statusLabel(period.status)}</span>
      </div>
      <div className="due-period-meta">
        <div><span>Due date</span><strong>{formatCalendarDate(period.dueDate)}</strong></div>
        <div><span>Billing period</span><strong>{formatCalendarDate(period.periodStart)} – {formatCalendarDate(period.periodEnd)}</strong></div>
        <div className="due-balance"><span>Outstanding</span><strong>{formatRupees(period.outstandingAmount)}</strong><small>of {formatRupees(period.expectedAmount)}</small></div>
        <Link className="action-button due-record-link" to={`/payments/new?memberId=${encodeURIComponent(period.member.id)}`}><CreditCard size={15} aria-hidden="true" /> Record payment</Link>
      </div>
    </li>
  );
}
