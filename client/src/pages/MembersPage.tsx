import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Phone, Plus, Search, Users, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { listMembers, memberKeys } from '../services/members';
import type { MemberStatus } from '../types/api';
import { apiErrorMessage } from '../utils/apiError';
import { initials } from '../utils/format';

const pageSize = 20;
const statusFilters: Array<{ value: MemberStatus | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

function readStatus(value: string | null): MemberStatus | undefined {
  return value === 'ACTIVE' || value === 'INACTIVE' ? value : undefined;
}

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function MembersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') ?? '';
  const status = readStatus(searchParams.get('status'));
  const page = readPage(searchParams.get('page'));

  const [searchInput, setSearchInput] = useState(search);
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  function updateParams(changes: { q?: string; status?: MemberStatus | undefined; page?: number }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if ('q' in changes) {
        if (changes.q) next.set('q', changes.q);
        else next.delete('q');
      }
      if ('status' in changes) {
        if (changes.status) next.set('status', changes.status);
        else next.delete('status');
      }
      if (changes.page && changes.page > 1) next.set('page', String(changes.page));
      else next.delete('page');
      return next;
    }, { replace: true });
  }

  // Push the debounced search into the URL (and back to page 1) once the trainer stops typing.
  useEffect(() => {
    if (debouncedSearch !== search) updateParams({ q: debouncedSearch, page: 1 });
    // updateParams is recreated each render; only the debounced value should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const params = { search: search || undefined, status, page, pageSize };
  const members = useQuery({
    queryKey: memberKeys.list(params),
    queryFn: () => listMembers(params),
    placeholderData: keepPreviousData,
  });

  const total = members.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstShown = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastShown = Math.min(page * pageSize, total);
  const isFiltered = Boolean(search || status);

  return (
    <section className="members-page" aria-labelledby="members-title">
      <header className="section-header">
        <div>
          <h1 id="members-title">Members</h1>
          <p>{members.data ? `${total} ${total === 1 ? 'member' : 'members'}${isFiltered ? ' found' : ''}` : 'Search, add and manage gym members'}</p>
        </div>
        <Link to="/members/new" className="action-button primary"><Plus size={18} aria-hidden="true" /> Add member</Link>
      </header>

      <div className="members-toolbar">
        <label className="field-search">
          <span className="visually-hidden">Search members by name or phone</span>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            inputMode="search"
            placeholder="Search by name or phone"
            value={searchInput}
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          {searchInput && (
            <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setSearchInput('')}><X size={16} /></button>
          )}
        </label>
        <div className="segmented" role="group" aria-label="Filter by status">
          {statusFilters.map((filter) => (
            <button
              key={filter.label}
              type="button"
              aria-pressed={status === filter.value}
              className={status === filter.value ? 'selected' : ''}
              onClick={() => updateParams({ status: filter.value, page: 1 })}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {members.isPending ? (
        <div className="list-card" aria-busy="true" aria-label="Loading members">
          {Array.from({ length: 5 }, (_, index) => <div className="member-row skeleton" key={index}><span /><span /></div>)}
        </div>
      ) : members.isError ? (
        <div className="state-card" role="alert">
          <strong>Couldn’t load members</strong>
          <p>{apiErrorMessage(members.error, 'Check that the API is running and try again.')}</p>
          <button type="button" className="action-button" onClick={() => void members.refetch()}>Try again</button>
        </div>
      ) : members.data.members.length === 0 ? (
        <div className="state-card">
          <span className="state-icon"><Users size={22} aria-hidden="true" /></span>
          {page > 1 && total > 0 ? (
            <>
              <strong>No members on this page</strong>
              <button type="button" className="action-button" onClick={() => updateParams({ page: 1 })}>Go to first page</button>
            </>
          ) : isFiltered ? (
            <>
              <strong>No members match</strong>
              <p>Try a different name or phone number, or clear the filters.</p>
              <button type="button" className="action-button" onClick={() => { setSearchInput(''); updateParams({ q: '', status: undefined, page: 1 }); }}>Clear filters</button>
            </>
          ) : (
            <>
              <strong>No members yet</strong>
              <p>Add your first member to start tracking memberships and fees.</p>
              <Link to="/members/new" className="action-button primary"><Plus size={18} aria-hidden="true" /> Add member</Link>
            </>
          )}
        </div>
      ) : (
        <>
          <ul className={`list-card${members.isPlaceholderData ? ' is-refreshing' : ''}`} aria-busy={members.isFetching}>
            {members.data.members.map((member) => (
              <li key={member.id}>
                <Link to={`/members/${member.id}`} className="member-row">
                  <span className="avatar-circle" aria-hidden="true">{initials(member.fullName)}</span>
                  <span className="member-row-main">
                    <strong>{member.fullName}</strong>
                    <span><Phone size={13} aria-hidden="true" /> {member.phone}</span>
                  </span>
                  <span className={`status-pill ${member.status === 'ACTIVE' ? 'ok' : 'muted'}`}>{member.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span>
                  <ChevronRight size={18} className="row-chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Member pages">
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
