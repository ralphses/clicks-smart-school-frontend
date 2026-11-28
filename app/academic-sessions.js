'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, beginContextRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';

const emptyState = { status: 'loading', data: null, schoolName: '', userName: '', capabilities: [], message: '' };

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function statusLabel(value) {
  return value === 'completed' ? 'Completed' : value === 'active' ? 'Active' : value === 'upcoming' ? 'Upcoming' : 'Draft';
}

export default function AcademicSessions() {
  const router = useRouter();
  const [state, setState] = useState(emptyState);
  const [query, setQuery] = useState({ search: '', status: 'all', page: 1, per_page: 10 });
  const [searchInput, setSearchInput] = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const [busyId, setBusyId] = useState('');

  async function load(nextQuery = query) {
    const request = beginContextRequest();
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const params = new URLSearchParams({ page: String(nextQuery.page), per_page: String(nextQuery.per_page) });
      if (nextQuery.search) params.set('search', nextQuery.search);
      if (nextQuery.status !== 'all') params.set('status', nextQuery.status);
      const [response, meResponse, workspaceResponse] = await Promise.all([
        authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/academic-sessions?${params.toString()}`, token),
        authenticatedRequest('/auth/me', token),
        authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/admin-workspace`, token),
      ]);
      const payload = await response.json().catch(() => ({}));
      if (!request.isCurrent()) return;
      if (!response.ok) throw new Error(response.status === 403 || response.status === 404 ? 'FORBIDDEN' : payload?.error?.message || 'UNAVAILABLE');
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
      setState({ status: 'ready', data: payload.data || {}, schoolName: context.data.school_name || '', userName: me.name || '', capabilities: workspace.access?.capabilities || [], message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      if (!request.isCurrent()) return;
      const message = error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school before opening Academic Sessions.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening Academic Sessions.' : error.message === 'FORBIDDEN' ? 'Academic Sessions is not available for your current access.' : 'We could not load academic sessions. Please try again.';
      setState((current) => ({ ...current, status: 'error', message }));
    }
  }

  useEffect(() => { void load(); const unsubscribe = subscribeToContextChanges(() => { setState((current) => ({ ...current, status: 'loading', data: null })); void load(query); }); return unsubscribe; }, []);
  useEffect(() => { const timer = window.setTimeout(() => { const next = { ...query, search: searchInput.trim(), page: 1 }; setQuery(next); void load(next); }, 300); return () => window.clearTimeout(timer); }, [searchInput]);

  const data = state.data || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const meta = data.meta || { current_page: 1, last_page: 1, total: 0 };
  const metrics = data.metrics || {};
  const canManage = items.some((item) => item.available_actions?.edit || item.available_actions?.activate || item.available_actions?.close) || state.capabilities.some((capability) => (typeof capability === 'string' ? capability : capability.key) === 'academic.sessions.manage');

  async function transition(session, target) {
    if (busyId) return;
    setBusyId(session.id); setOpenMenu(null);
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') return;
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/academic-sessions/${encodeURIComponent(session.id)}/${target}`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: `Academic session ${target} from sessions workspace` }) });
      if (response.ok) void load();
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
    } finally { setBusyId(''); }
  }

  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={state.capabilities}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-academic-sessions css-academic-sessions--state" aria-busy="true"><p>Loading Academic Sessions…</p></main>);
  if (state.status === 'error') return shell(<main className="css-academic-sessions css-academic-sessions--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);

  return shell(<main className="css-academic-sessions" aria-labelledby="academic-sessions-title">
    <div className="css-academic-sessions__breadcrumb"><span>{state.schoolName || 'School'}</span><span aria-hidden="true">→</span><Link href="/dashboard/academic">Academic Management</Link><span aria-hidden="true">→</span><strong>Academic Sessions</strong></div>
    <section className="css-academic-sessions__hero"><div><h1 id="academic-sessions-title">Academic Sessions</h1><p>Create and manage academic sessions for your school.</p></div>{canManage && <Link className="css-academic-sessions__create" href="/dashboard/academic/sessions/create">＋ Create Session</Link>}</section>
    <nav className="css-academic-sessions__tabs" aria-label="Academic session sections"><Link className="is-active" href="/dashboard/academic/sessions">▣ &nbsp; Sessions</Link><Link href="/dashboard/academic/sessions/settings">⚙ &nbsp; Session Settings</Link></nav>
    <section className="css-academic-sessions__metrics" aria-label="Session statistics">{[['total_sessions', 'Total Sessions', 'purple'], ['active_sessions', 'Active Session', 'green'], ['upcoming_sessions', 'Upcoming Session', 'blue'], ['past_sessions', 'Past Session', 'yellow']].map(([key, label, tone]) => <div className={`css-academic-sessions__metric is-${tone}`} key={key}><span aria-hidden="true">{tone === 'green' ? '▶' : tone === 'blue' ? '◷' : tone === 'yellow' ? '▣' : '▱'}</span><strong>{metrics[key] ?? 0}</strong><small>{label}</small></div>)}</section>
    <section className="css-academic-sessions__panel" aria-labelledby="session-list-title"><div className="css-academic-sessions__panel-head"><h2 id="session-list-title">Academic Sessions</h2><span>{meta.total || 0} session{meta.total === 1 ? '' : 's'}</span></div><div className="css-academic-sessions__filters"><label><span className="sr-only">Search by session name</span><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="⌕  Search by session name…" /></label><select value={query.status} onChange={(event) => { const next = { ...query, status: event.target.value, page: 1 }; setQuery(next); void load(next); }} aria-label="Filter by status"><option value="all">All Status</option><option value="active">Active</option><option value="draft">Draft</option><option value="closed">Completed</option></select></div>{items.length ? <><div className="css-academic-sessions__table-wrap"><table><thead><tr><th>Session Name</th><th>Start Date</th><th>End Date</th><th>Status</th><th>Terms</th><th>Actions</th></tr></thead><tbody>{items.map((session) => <tr key={session.id}><td><strong>{session.display_status === 'active' && <span className="css-academic-sessions__active-dot" aria-label="Active session">★</span>}{session.name}</strong></td><td>{formatDate(session.start_date)}</td><td>{formatDate(session.end_date)}</td><td><span className={`css-academic-sessions__status is-${session.display_status}`}>{statusLabel(session.display_status)}</span></td><td>{session.terms_count ?? '—'}</td><td><div className="css-academic-sessions__actions"><Link href={`/dashboard/academic/sessions/${encodeURIComponent(session.id)}/edit`} aria-label={`Edit ${session.name}`} hidden={!session.available_actions?.edit}>✎</Link><button type="button" aria-label={`More actions for ${session.name}`} onClick={() => setOpenMenu(openMenu === session.id ? null : session.id)}>•••</button>{openMenu === session.id && <div className="css-academic-sessions__menu">{session.available_actions?.manage_terms && <Link href={`/dashboard/academic/terms?session=${encodeURIComponent(session.id)}`}>Manage Terms</Link>}{session.available_actions?.activate && <button type="button" disabled={busyId === session.id} onClick={() => void transition(session, 'activate')}>Activate</button>}{session.available_actions?.close && <button type="button" disabled={busyId === session.id} onClick={() => void transition(session, 'close')}>Close Session</button>}</div>}</div></td></tr>)}</tbody></table></div><div className="css-academic-sessions__mobile-list">{items.map((session) => <article key={session.id}><strong>{session.name}</strong><span>{formatDate(session.start_date)} – {formatDate(session.end_date)}</span><div><span className={`css-academic-sessions__status is-${session.display_status}`}>{statusLabel(session.display_status)}</span><span>{session.terms_count ?? '—'} terms</span><button type="button" onClick={() => setOpenMenu(openMenu === session.id ? null : session.id)} aria-label={`Actions for ${session.name}`}>•••</button></div>{openMenu === session.id && <div className="css-academic-sessions__menu">{session.available_actions?.edit && <Link href={`/dashboard/academic/sessions/${encodeURIComponent(session.id)}/edit`}>Edit Session</Link>}{session.available_actions?.manage_terms && <Link href={`/dashboard/academic/terms?session=${encodeURIComponent(session.id)}`}>Manage Terms</Link>}{session.available_actions?.activate && <button type="button" onClick={() => void transition(session, 'activate')}>Activate</button>}{session.available_actions?.close && <button type="button" onClick={() => void transition(session, 'close')}>Close Session</button>}</div>}</article>)}</div></> : <div className="css-academic-sessions__empty"><strong>{query.search || query.status !== 'all' ? 'No matching academic sessions' : 'No academic sessions configured'}</strong><p>{query.search || query.status !== 'all' ? 'Clear the filters to see all sessions.' : 'Create an academic session to begin.'}</p>{(query.search || query.status !== 'all') && <button type="button" onClick={() => { setSearchInput(''); const next = { ...query, search: '', status: 'all', page: 1 }; setQuery(next); void load(next); }}>Clear filters</button>}</div>}{meta.last_page > 1 && <div className="css-academic-sessions__pagination"><span>Showing page {meta.current_page} of {meta.last_page}</span><button type="button" disabled={meta.current_page <= 1} onClick={() => { const next = { ...query, page: meta.current_page - 1 }; setQuery(next); void load(next); }}>‹</button><button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => { const next = { ...query, page: meta.current_page + 1 }; setQuery(next); void load(next); }}>›</button></div>}</section>
    {!canManage && <p className="css-academic-sessions__readonly">You have read-only access to academic sessions.</p>}
  </main>);
}
