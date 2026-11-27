import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertCircle, ArrowUpRight, CalendarDays, CircleAlert, IndianRupee, Plus, RefreshCw, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDashboardSummary, dashboardKeys } from '../services/dashboard';
import type { MembershipPlan } from '../types/api';
import { apiErrorMessage } from '../utils/apiError';
import { formatCalendarDate, formatRupees } from '../utils/format';

const indiaTimeZone = 'Asia/Kolkata';

function getIndiaGreeting(date: Date): string {
  const hour = Number(new Intl.DateTimeFormat('en-IN', { timeZone: indiaTimeZone, hour: '2-digit', hourCycle: 'h23' }).format(date));
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function indiaCalendarToday(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: indiaTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function planPrice(plan: MembershipPlan): string {
  return plan === 'THREE_MONTH' ? '₹2,000' : '₹700';
}

export function DashboardPage() {
  const [now, setNow] = useState(() => new Date());
  const summary = useQuery({ queryKey: dashboardKeys.summary, queryFn: getDashboardSummary, refetchInterval: 60_000 });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const dateTime = now.toISOString();
  const currentDate = new Intl.DateTimeFormat('en-IN', { timeZone: indiaTimeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  const currentTime = new Intl.DateTimeFormat('en-IN', { timeZone: indiaTimeZone, hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }).format(now);
  const currentMonth = new Intl.DateTimeFormat('en-IN', { timeZone: indiaTimeZone, month: 'long' }).format(now);
  const data = summary.data;
  const renewals = data?.upcomingWithinSevenDays.renewals ?? [];
  const cards = [
    { label: 'Active members', value: data ? data.activeMembers.toLocaleString('en-IN') : '—', detail: 'With an active membership', icon: Users, tone: 'mint' },
    { label: 'Due today', value: data ? data.feesDueToday.members.toLocaleString('en-IN') : '—', detail: data ? formatRupees(data.feesDueToday.amount) : 'Loading current dues', icon: CalendarDays, tone: 'amber' },
    { label: 'Overdue', value: data ? data.overdue.members.toLocaleString('en-IN') : '—', detail: data ? `${formatRupees(data.overdue.amount)} outstanding` : 'Loading overdue fees', icon: CircleAlert, tone: 'rose' },
    { label: 'Collected this month', value: data ? formatRupees(data.paymentsReceivedThisMonth) : '—', detail: `${currentMonth} receipts`, icon: IndianRupee, tone: 'blue' },
  ];

  return (
    <div className="dashboard-page">
      <header className="page-heading dashboard-heading">
        <div className="dashboard-heading-copy">
          <div className="eyebrow">YOUR GYM AT A GLANCE</div>
          <h1>{getIndiaGreeting(now)}, Trainer <span className="wave" aria-hidden="true">✦</span></h1>
          <p>Here’s what’s happening at your gym today.</p>
        </div>
        <div className="dashboard-heading-tools">
          <div className="dashboard-clock" aria-label={`Current India time ${currentTime}, ${currentDate}`}>
            <time dateTime={dateTime}>{currentTime}</time>
            <span>{currentDate} <b>IST</b></span>
          </div>
          <Link to="/members/new" className="primary-button"><Plus size={18} aria-hidden="true" /> Add member</Link>
        </div>
      </header>

      {summary.isError && <div className="dashboard-error-alert" role="alert"><AlertCircle size={18} aria-hidden="true" /><div><strong>Couldn’t load the overview</strong><span>{apiErrorMessage(summary.error, 'Check your connection and try again.')}</span></div><button type="button" className="dashboard-retry" onClick={() => void summary.refetch()}><RefreshCw size={15} aria-hidden="true" /> Retry</button></div>}

      <section className="stats-grid dashboard-stats" aria-label="Live gym statistics" aria-busy={summary.isPending}>
        {cards.map(({ label, value, detail, icon: Icon, tone }) => (
          <article className="stat-card" key={label}>
            <div className="stat-top"><span className="stat-label">{label}</span><span className={`stat-icon ${tone}`}><Icon size={18} aria-hidden="true" /></span></div>
            <div className="stat-value">{value}</div>
            <div className="stat-foot"><span>{detail}</span></div>
          </article>
        ))}
      </section>

      <section className="lower-grid dashboard-lower-grid">
        <article className="panel renewals-panel">
          <div className="panel-heading">
            <div><h2>Upcoming renewals</h2><p>Membership terms renewing within seven days</p></div>
            <Link className="subtle-button" to="/due-payments?window=UPCOMING">View dues <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
          {summary.isPending ? (
            <div className="dashboard-empty-state" aria-busy="true"><span className="dashboard-spinner" />Loading upcoming renewals…</div>
          ) : summary.isError ? (
            <div className="dashboard-empty-state"><AlertCircle size={19} /><span>Renewals could not be loaded.</span></div>
          ) : renewals.length === 0 ? (
            <div className="dashboard-empty-state"><CalendarDays size={20} /><span>No membership renewals are scheduled in the next seven days.</span></div>
          ) : (
            <ul className="renewal-list live-renewal-list">
              {renewals.map((term) => {
                const renewsToday = term.renewalDate.slice(0, 10) === indiaCalendarToday(now);
                return (
                  <li className="renewal-row live-renewal-row" key={term.membershipId}>
                    <span className="member-avatar" aria-hidden="true">{term.memberName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                    <span className="member-info"><Link to={`/members/${encodeURIComponent(term.memberId)}`}>{term.memberName}</Link><span>{term.plan === 'THREE_MONTH' ? 'Three-month plan' : 'Monthly plan'}</span></span>
                    <span className="renewal-date">{renewsToday ? 'Today' : formatCalendarDate(term.renewalDate)}</span>
                    <span className="renewal-amount">{planPrice(term.plan)}</span>
                    <span className={`badge ${renewsToday ? 'badge-amber' : 'badge-blue'}`}>{renewsToday ? 'Due today' : 'Upcoming'}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="panel-footer"><span>{data ? `${data.upcomingWithinSevenDays.renewals.length} renewals in the next seven days` : 'Current renewal schedule'}</span><Link to="/due-payments?window=UPCOMING">Open due payments <ArrowUpRight size={14} aria-hidden="true" /></Link></div>
        </article>

        <aside className="side-panels">
          <article className="panel collection-panel">
            <div className="panel-heading compact"><div><h2>Outstanding collection</h2><p>Overdue and due today</p></div><span className="stat-icon amber"><Wallet size={17} aria-hidden="true" /></span></div>
            <div className="outstanding-value">{data ? formatRupees(data.outstandingCollection) : '—'}</div>
            <div className="collection-meta"><span>Overdue</span><strong>{data ? formatRupees(data.overdue.amount) : '—'}</strong></div>
            <div className="collection-meta"><span>Due today</span><strong>{data ? formatRupees(data.feesDueToday.amount) : '—'}</strong></div>
            <Link className="collection-link" to="/due-payments">Review outstanding fees <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </article>
          <article className="tip-card"><div className="tip-icon"><Activity size={18} aria-hidden="true" /></div><div><strong>Stay on top of renewals</strong><p>Open due payments to review balances period by period and record a receipt.</p><Link to="/due-payments">Review due payments <ArrowUpRight size={14} aria-hidden="true" /></Link></div></article>
        </aside>
      </section>
    </div>
  );
}
