'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

const PAGE_SIZE = 12;

function Pagination({ meta, onPage }) {
  if (!meta || meta.last_page <= 1) return null;
  return <div className="css-personal-list__pagination"><span>Page {meta.current_page} of {meta.last_page} · {meta.total} total</span><div><button type="button" onClick={() => onPage(meta.current_page - 1)} disabled={meta.current_page <= 1}>Previous</button><button type="button" onClick={() => onPage(meta.current_page + 1)} disabled={meta.current_page >= meta.last_page}>Next</button></div></div>;
}

export default function PersonalRequestsScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', items: [], meta: null, pendingCount: 0, memberships: [], userName: '', message: '' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('submitted_newest');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');

  const load = useCallback(async (nextPage = page, nextQuery = query, nextSort = sort) => {
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/me/join-requests?page=${nextPage}&per_page=${PAGE_SIZE}&search=${encodeURIComponent(nextQuery)}&sort=${encodeURIComponent(nextSort)}`, token);
      const meResponse = await authenticatedRequest('/auth/me', token);
      const membershipsResponse = await authenticatedRequest('/me/memberships?per_page=100', token);
      if (!response.ok || !meResponse.ok || !membershipsResponse.ok) throw new Error('LOAD');
      const payload = (await response.json())?.data || {};
      const me = (await meResponse.json())?.data || {};
      const memberships = (await membershipsResponse.json())?.data?.memberships || [];
      if (!Array.isArray(payload.requests)) throw new Error('LOAD');
      setState({ status: 'ready', items: payload.requests, meta: payload.meta || null, pendingCount: payload.pending_count || 0, memberships: Array.isArray(memberships) ? memberships : [], userName: me.name || '', message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: 'We could not load your requests. Please try again.' }));
    }
  }, [page, query, router, sort]);

  useEffect(() => { void load(); }, [load]);

  async function cancel(request) {
    if (busy || request.status !== 'pending' || !window.confirm('Cancel this join request?')) return;
    setBusy(request.id);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/me/join-requests/${encodeURIComponent(request.id)}/cancel`, token, { method: 'POST' });
      if (!response.ok) throw new Error('CANCEL');
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setState((current) => ({ ...current, message: 'That request could not be cancelled. Please try again.' }));
    } finally { setBusy(''); }
  }

  function updateQuery(value) { setQuery(value); setPage(1); void load(1, value, sort); }
  function updateSort(value) { setSort(value); setPage(1); void load(1, query, value); }
  function changePage(nextPage) { setPage(nextPage); void load(nextPage); }

  const body = state.status === 'loading' ? <main className="css-personal-list css-dashboard--state" aria-busy="true"><p>Loading your requests…</p></main> : state.status === 'error' ? <main className="css-personal-list css-dashboard--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main> : <main className="css-personal-list" aria-labelledby="personal-requests-title"><header><p className="css-personal-list__eyebrow">Personal workspace</p><h1 id="personal-requests-title">Requests</h1><p>Track your school join requests. Approval is required before access is granted.</p></header>{state.message && <p className="css-personal-list__message" role="alert">{state.message}</p>}<div className="css-personal-list__toolbar"><label><span className="sr-only">Search requests</span><input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search requests…" /></label><label><span>Sort by</span><select value={sort} onChange={(event) => updateSort(event.target.value)}><option value="submitted_newest">Recently submitted</option><option value="submitted_oldest">Oldest submitted</option><option value="school_name">School name</option><option value="status">Status</option></select></label></div><section className="css-personal-list__panel"><p className="css-personal-list__summary">{state.pendingCount} pending request{state.pendingCount === 1 ? '' : 's'}</p>{state.items.length ? state.items.map((request) => <article className="css-personal-list__request" key={request.id}><div><strong>{request.school?.name || 'School'}</strong><span>{request.request_type} · {request.role || 'Membership request'}</span><small>{request.status}{request.created_at ? ` · Submitted ${new Date(request.created_at).toLocaleDateString()}` : ''}</small>{request.reason && <em>Reason: {request.reason}</em>}</div>{request.status === 'pending' && <button type="button" onClick={() => void cancel(request)} disabled={busy === request.id}>{busy === request.id ? 'Cancelling…' : 'Cancel request'}</button>}</article>) : <div className="css-personal-list__empty"><strong>{query ? 'No requests match your search.' : 'No join requests yet.'}</strong><p>Accepted invitations remain pending until an administrator reviews them.</p></div>}<Pagination meta={state.meta} onPage={changePage} /></section></main>;
  return <WorkspaceShell mode="personal" userName={state.userName} memberships={state.memberships} activeItem="Requests">{body}</WorkspaceShell>;
}
