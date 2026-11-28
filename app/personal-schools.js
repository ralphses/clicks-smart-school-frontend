'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, getAuthContext, publishContextChange, requireAccessToken, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

const PAGE_SIZE = 12;

function Pagination({ meta, onPage }) {
  if (!meta || meta.last_page <= 1) return null;
  return <div className="css-personal-list__pagination"><span>Page {meta.current_page} of {meta.last_page} · {meta.total} total</span><div><button type="button" onClick={() => onPage(meta.current_page - 1)} disabled={meta.current_page <= 1}>Previous</button><button type="button" onClick={() => onPage(meta.current_page + 1)} disabled={meta.current_page >= meta.last_page}>Next</button></div></div>;
}

export default function PersonalSchoolsScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', items: [], allMemberships: [], meta: null, userName: '', message: '' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('joined_newest');
  const [page, setPage] = useState(1);
  const [busySchool, setBusySchool] = useState('');

  const load = useCallback(async (nextPage = page, nextQuery = query, nextSort = sort) => {
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/me/memberships?page=${nextPage}&per_page=${PAGE_SIZE}&search=${encodeURIComponent(nextQuery)}&sort=${encodeURIComponent(nextSort)}`, token);
      const allResponse = await authenticatedRequest('/me/memberships?per_page=100', token);
      const meResponse = await authenticatedRequest('/auth/me', token);
      if (!response.ok || !allResponse.ok || !meResponse.ok) throw new Error('LOAD');
      const payload = (await response.json())?.data || {};
      const allPayload = (await allResponse.json())?.data || {};
      const me = (await meResponse.json())?.data || {};
      if (!Array.isArray(payload.memberships)) throw new Error('LOAD');
      setState({ status: 'ready', items: payload.memberships, allMemberships: Array.isArray(allPayload.memberships) ? allPayload.memberships : [], meta: payload.meta || null, userName: me.name || '', message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: 'We could not load your schools. Please try again.' }));
    }
  }, [page, query, router, sort]);

  useEffect(() => { void load(); }, [load]);

  async function openWorkspace(schoolId) {
    if (!schoolId || busySchool || !state.items.some((item) => item.school?.public_id === schoolId)) return;
    setBusySchool(schoolId);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/auth/context/switch', token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ school_id: schoolId }) });
      if (!response.ok) throw new Error('SWITCH');
      const context = await getAuthContext(token);
      if (context.kind !== 'selected' || context.data.school_id !== schoolId) throw new Error('SWITCH');
      publishContextChange(schoolId);
      router.push('/dashboard/workspace');
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setState((current) => ({ ...current, message: 'We could not open that school workspace. Please try again.' }));
    } finally { setBusySchool(''); }
  }

  function updateQuery(value) { setQuery(value); setPage(1); void load(1, value, sort); }
  function updateSort(value) { setSort(value); setPage(1); void load(1, query, value); }
  function changePage(nextPage) { setPage(nextPage); void load(nextPage); }

  const body = state.status === 'loading' ? <main className="css-personal-list css-dashboard--state" aria-busy="true"><p>Loading your schools…</p></main> : state.status === 'error' ? <main className="css-personal-list css-dashboard--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main> : <main className="css-personal-list" aria-labelledby="personal-schools-title"><header><p className="css-personal-list__eyebrow">Personal workspace</p><h1 id="personal-schools-title">My Schools</h1><p>Open a school workspace only after the server confirms your active membership.</p></header>{state.message && <p className="css-personal-list__message" role="alert">{state.message}</p>}<div className="css-personal-list__toolbar"><label><span className="sr-only">Search schools</span><input value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Search schools…" /></label><label><span>Sort by</span><select value={sort} onChange={(event) => updateSort(event.target.value)}><option value="joined_newest">Recently joined</option><option value="joined_oldest">Oldest joined</option><option value="name_asc">School name A–Z</option><option value="name_desc">School name Z–A</option></select></label></div><section className="css-personal-list__panel">{state.items.length ? state.items.map((membership) => { const school = membership.school || {}; const role = membership.roles?.[0]?.label || (membership.is_owner ? 'Owner' : 'Member'); const open = () => void openWorkspace(school.public_id); return <article className="css-personal-list__row" key={membership.public_id} tabIndex={0} onClick={open} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }}><div><span className="css-personal-list__mark" aria-hidden="true">⌂</span><span><strong>{school.name || 'School'}</strong><small>{role}{membership.joined_at ? ` · Joined ${new Date(membership.joined_at).toLocaleDateString()}` : ''}</small></span></div><button type="button" onClick={(event) => { event.stopPropagation(); open(); }} disabled={busySchool === school.public_id}>{busySchool === school.public_id ? 'Opening…' : 'Go to School'}</button></article>; }) : <div className="css-personal-list__empty"><strong>{query ? 'No schools match your search.' : 'No active schools yet.'}</strong><p>Only approved, active memberships appear here.</p></div>}<Pagination meta={state.meta} onPage={changePage} /></section></main>;
  return <WorkspaceShell mode="personal" userName={state.userName} memberships={state.allMemberships} activeItem="My Schools">{body}</WorkspaceShell>;
}
