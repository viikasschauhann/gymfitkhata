import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Phone, Plus, ReceiptIndianRupee, StickyNote, UserCheck, UserX } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { MembershipPlanManager } from '../components/MembershipPlanManager';
import { getMember, memberKeys, updateMemberStatus } from '../services/members';
import type { MemberDetail } from '../types/api';
import { apiErrorMessage, apiErrorStatus } from '../utils/apiError';
import { formatTimestamp, initials } from '../utils/format';
import { phoneHref } from '../utils/memberValidation';

export function MemberDetailsPage() {
  const { memberId = '' } = useParams();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const member = useQuery({ queryKey: memberKeys.detail(memberId), queryFn: () => getMember(memberId) });

  if (member.isPending) return <div className="state-card" aria-busy="true">Loading member…</div>;
  if (member.isError) {
    const notFound = apiErrorStatus(member.error) === 404;
    return (
      <div className="state-card" role="alert">
        <strong>{notFound ? 'Member not found' : 'Couldn’t load this member'}</strong>
        <p>{notFound ? 'This member may not exist or the link is wrong.' : apiErrorMessage(member.error, 'Check that the API is running and try again.')}</p>
        {notFound ? <Link to="/members" className="action-button">Back to members</Link> : <button type="button" className="action-button" onClick={() => void member.refetch()}>Try again</button>}
      </div>
    );
  }

  const data = member.data;
  const isActive = data.status === 'ACTIVE';

  return (
    <section className="member-details-page" aria-labelledby="member-name">
      <Link to="/members" className="back-nav"><ArrowLeft size={18} aria-hidden="true" /> Members</Link>
      {notice && <p className="notice-banner" role="status">{notice}</p>}

      <header className="profile-card">
        <span className="avatar-circle large" aria-hidden="true">{initials(data.fullName)}</span>
        <div className="profile-main">
          <h1 id="member-name">{data.fullName}</h1>
          <a href={phoneHref(data.phone)} className="phone-link"><Phone size={15} aria-hidden="true" /> {data.phone}</a>
          <span className={`status-pill ${isActive ? 'ok' : 'muted'}`}>{isActive ? 'Active member' : 'Inactive member'}</span>
        </div>
        <Link to={`/members/${data.id}/edit`} className="action-button"><Pencil size={17} aria-hidden="true" /> Edit</Link>
      </header>

      <div className="member-actions">
        {data.memberships.some((membership) => membership.status === 'ACTIVE') && <Link to={`/payments/new?memberId=${encodeURIComponent(data.id)}`} className="action-button primary"><Plus size={18} aria-hidden="true" /> Record payment</Link>}
        <Link to={`/payments?memberId=${encodeURIComponent(data.id)}`} className="action-button"><ReceiptIndianRupee size={18} aria-hidden="true" /> Payment history</Link>
      </div>

      <div className="details-grid">
        <article className="detail-card">
          <h2><StickyNote size={17} aria-hidden="true" /> Profile</h2>
          <dl className="detail-list">
            <div><dt>Added on</dt><dd>{formatTimestamp(data.createdAt)}</dd></div>
            <div><dt>Last updated</dt><dd>{formatTimestamp(data.updatedAt)}</dd></div>
            <div className="full"><dt>Notes</dt><dd className="notes">{data.notes || 'No notes'}</dd></div>
          </dl>
        </article>

        <MembershipPlanManager member={data} />
      </div>

      <StatusControl member={data} />
    </section>
  );
}

function StatusControl({ member }: { member: MemberDetail }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const isActive = member.status === 'ACTIVE';
  const hasActiveMembership = member.memberships.some((membership) => membership.status === 'ACTIVE');

  const mutation = useMutation({
    mutationFn: () => updateMemberStatus(member.id, isActive ? 'INACTIVE' : 'ACTIVE'),
    onSuccess: (updated) => {
      // The status endpoint returns the member without memberships; merge into the cached detail.
      queryClient.setQueryData<MemberDetail>(memberKeys.detail(member.id), (current) => (current ? { ...current, ...updated } : current));
      void queryClient.invalidateQueries({ queryKey: memberKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setConfirming(false);
    },
  });

  return (
    <article className="detail-card status-card">
      <h2>{isActive ? <UserX size={17} aria-hidden="true" /> : <UserCheck size={17} aria-hidden="true" />} Member status</h2>
      <p className="muted-text">
        {isActive
          ? 'Deactivating marks this member as inactive. Their history and payments are kept.'
          : 'Reactivate this member to start a new membership plan for them.'}
      </p>
      {isActive && hasActiveMembership && (
        <p className="warning-text">This member still has an active membership. Deactivating does not end it, and monthly fees will keep being billed until the membership is terminated.</p>
      )}
      {mutation.isError && <p className="form-error" role="alert">{apiErrorMessage(mutation.error, 'Could not update the member status.')}</p>}
      {confirming ? (
        <div className="form-actions">
          <button type="button" className="action-button" onClick={() => setConfirming(false)} disabled={mutation.isPending}>Cancel</button>
          <button type="button" className={`action-button ${isActive ? 'danger' : 'primary'}`} onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? 'Updating…' : isActive ? 'Yes, deactivate' : 'Yes, reactivate'}
          </button>
        </div>
      ) : (
        <button type="button" className={`action-button ${isActive ? 'danger-outline' : 'primary'}`} onClick={() => setConfirming(true)}>
          {isActive ? 'Deactivate member' : 'Reactivate member'}
        </button>
      )}
    </article>
  );
}
