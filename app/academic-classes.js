'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, beginContextRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';

const emptyState = { status: 'loading', schoolName: '', userName: '', capabilities: [], sessions: [], sessionId: '', data: null, message: '' };
const statusLabel = (value) => ({ active: 'Active', inactive: 'Inactive', draft: 'Draft', closed: 'Closed' }[value] || value || 'Unknown');

export default function AcademicClasses() {
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState(emptyState);
  const [filters, setFilters] = useState({ tab: params.get('tab') || 'levels', search: '', status: 'all', level: '', class: '', page: 1, per_page: 10 });
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load(nextSession = state.sessionId, nextFilters = filters) {
    const request = beginContextRequest();
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_SCHOOL');
      const school = encodeURIComponent(context.data.school_id);
      const sessionsResponse = await authenticatedRequest(`/schools/${school}/academic-sessions?per_page=100`, token);
      if (!sessionsResponse.ok) throw new Error(sessionsResponse.status === 403 ? 'FORBIDDEN' : 'UNAVAILABLE');
      const sessions = (await sessionsResponse.json())?.data?.items || [];
      const requested = params.get('session') ? sessions.find((item) => item.id === params.get('session')) : null;
      const selected = requested || sessions.find((item) => item.id === nextSession) || sessions.find((item) => item.status === 'active') || sessions[0] || null;
      const query = new URLSearchParams({ tab: nextFilters.tab, page: String(nextFilters.page), per_page: String(nextFilters.per_page) });
      if (selected) query.set('session', selected.id);
      ['search', 'status', 'level', 'class'].forEach((key) => { if (nextFilters[key] && nextFilters[key] !== 'all') query.set(key, nextFilters[key]); });
      const [response, meResponse, workspaceResponse] = await Promise.all([
        authenticatedRequest(`/schools/${school}/academic-structure?${query}`, token),
        authenticatedRequest('/auth/me', token),
        authenticatedRequest(`/schools/${school}/admin-workspace`, token),
      ]);
      if (!request.isCurrent()) return;
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'UNAVAILABLE');
      const payload = (await response.json())?.data || {};
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
      setState({ status: 'ready', schoolName: context.data.school_name || '', userName: me.name || '', capabilities: workspace.access?.capabilities || [], sessions, sessionId: selected?.id || '', data: payload, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: error.message === 'FORBIDDEN' ? 'Classes and class arms are not available for your current access.' : 'We could not load the academic structure. Please try again.' }));
    }
  }

  useEffect(() => { void load(); return subscribeToContextChanges(() => { setState((current) => ({ ...current, status: 'loading', data: null, sessions: [] })); void load('', { ...filters, page: 1 }); }); }, [params.get('session')]);
  const data = state.data || {};
  const items = data.items || [];
  const metrics = data.metrics || {};
  const meta = data.meta || { current_page: 1, last_page: 1, total: 0 };
  const capabilities = data.capabilities || {};
  const canManageStructure = capabilities.levels_manage;
  const canManageArms = capabilities.class_arms_manage;
  const levels = useMemo(() => state.data?.items?.filter((item) => item.level) || [], [state.data]);

  function changeFilter(key, value) { const next = { ...filters, [key]: value, page: 1 }; setFilters(next); void load(state.sessionId, next); }
  function changeTab(tab) { const next = { ...filters, tab, page: 1, search: '', level: '', class: '' }; setFilters(next); router.push(`/dashboard/academic/classes?tab=${tab}${state.sessionId ? `&session=${encodeURIComponent(state.sessionId)}` : ''}`); void load(state.sessionId, next); }
  function openEditor(kind, item = null) { setEditor({ kind, item, name: item?.name || '', code: item?.code || '', sequence: item?.sequence || 1, stage: item?.stage || '', capacity: item?.capacity || 30, levelId: item?.level?.id || '', sectionId: item?.class?.id || filters.class || state.data?.class_options?.[0]?.id || '', error: '' }); }
  async function saveEditor() {
    if (!editor || busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken(); const context = await resolveSchoolContext(token); if (context.kind !== 'selected') return;
      const school = encodeURIComponent(context.data.school_id); let url; let body = { name: editor.name.trim(), code: editor.code.trim() || null };
      if (editor.kind === 'level') { url = editor.item ? `/schools/${school}/academic-levels/${editor.item.id}` : `/schools/${school}/academic-levels`; body = { ...body, sequence: Number(editor.sequence), stage: editor.stage.trim() || null }; }
      if (editor.kind === 'class') { const level = editor.levelId || editor.item?.level?.id; url = `/schools/${school}/academic-levels/${encodeURIComponent(level)}/sections${editor.item ? `/${encodeURIComponent(editor.item.id)}` : ''}`; body = { ...body, sequence: Number(editor.sequence) }; }
      if (editor.kind === 'arm') { const level = editor.levelId || editor.item?.level?.id; const section = editor.sectionId || editor.item?.class?.id; url = `/schools/${school}/academic-levels/${encodeURIComponent(level)}/sections/${encodeURIComponent(section)}/class-arms${editor.item ? `/${encodeURIComponent(editor.item.id)}` : ''}`; body = { ...body, capacity: Number(editor.capacity) }; }
      const response = await authenticatedRequest(url, token, { method: editor.item ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error(response.status === 422 ? 'Please review the highlighted values.' : 'Unable to save this record.');
      setEditor(null); void load(state.sessionId, filters);
    } catch (error) { setEditor((current) => ({ ...current, error: error.message })); } finally { setBusy(false); }
  }
  async function transition(item, target) {
    if (busy) return; setBusy(true);
    try { const token = await requireAccessToken(); const context = await resolveSchoolContext(token); if (context.kind !== 'selected') return; const school = encodeURIComponent(context.data.school_id); let url = `/schools/${school}/academic-levels/${item.id}/${target}`; if (filters.tab === 'classes') url = `/schools/${school}/academic-levels/${item.level.id}/sections/${item.id}/${target}`; if (filters.tab === 'class_arms') url = `/schools/${school}/academic-levels/${item.level.id}/sections/${item.class.id}/class-arms/${item.id}/${target}`; await authenticatedRequest(url, token, { method: 'POST' }); void load(state.sessionId, filters); } finally { setBusy(false); }
  }
  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={state.capabilities}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-academic-classes css-academic-classes--state"><p>Loading Classes &amp; Class Arms…</p></main>);
  if (state.status === 'error') return shell(<main className="css-academic-classes css-academic-classes--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);
  return shell(<main className="css-academic-classes" aria-labelledby="academic-classes-title"><div className="css-academic-classes__breadcrumb"><Link href="/dashboard/academic">{state.schoolName || 'School'}</Link><span aria-hidden="true">→</span><Link href="/dashboard/academic">Academic Management</Link><span aria-hidden="true">→</span><strong>Classes &amp; Class Arms</strong></div><header className="css-academic-classes__hero"><div className="css-academic-classes__hero-copy"><p className="css-academic-classes__eyebrow">{state.schoolName}</p><h1 id="academic-classes-title">Classes &amp; Class Arms</h1><p>Manage academic levels, classes and class arms for your school.</p></div></header><section className="css-academic-classes__session"><label>Academic Session<select value={state.sessionId} onChange={(event) => { router.push(`/dashboard/academic/classes?tab=${filters.tab}&session=${encodeURIComponent(event.target.value)}`); void load(event.target.value, { ...filters, page: 1 }); }}><option value="">All sessions</option>{state.sessions.map((session) => <option value={session.id} key={session.id}>{session.name} · {statusLabel(session.display_status || session.status)}</option>)}</select></label></section><section className="css-academic-classes__metrics">{[['levels', 'Academic Levels'], ['classes', 'Classes'], ['class_arms', 'Class Arms'], ['capacity', 'Total Capacity']].map(([key, title]) => <article key={key}><strong>{metrics[key] ?? '—'}</strong><span>{title}</span></article>)}</section><nav className="css-academic-classes__tabs" aria-label="Structure tabs">{[['levels', 'Academic Levels'], ['classes', 'Classes'], ['class_arms', 'Class Arms']].map(([key, title]) => <button key={key} type="button" className={filters.tab === key ? 'is-active' : ''} onClick={() => changeTab(key)}>{title}</button>)}</nav><section className="css-academic-classes__panel"><div className="css-academic-classes__panel-head"><div><h2>{filters.tab === 'levels' ? 'Academic Levels' : filters.tab === 'classes' ? 'Classes' : 'Class Arms'}</h2><p>{meta.total || 0} record{meta.total === 1 ? '' : 's'}</p></div>{((filters.tab === 'class_arms' && canManageArms) || (filters.tab !== 'class_arms' && canManageStructure)) && <button type="button" onClick={() => openEditor(filters.tab === 'levels' ? 'level' : filters.tab === 'classes' ? 'class' : 'arm')}>＋ Add {filters.tab === 'levels' ? 'Level' : filters.tab === 'classes' ? 'Class' : 'Class Arm'}</button>}</div><div className="css-academic-classes__filters"><input aria-label="Search structure" placeholder="⌕  Search by name or code…" value={filters.search} onChange={(event) => changeFilter('search', event.target.value)} /><select aria-label="Filter by status" value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}><option value="all">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>{filters.tab !== 'levels' && <select aria-label="Filter by academic level" value={filters.level} onChange={(event) => changeFilter('level', event.target.value)}><option value="">All Levels</option>{state.data?.level_options?.map((level) => <option value={level.id} key={level.id}>{level.name}</option>)}</select>}{filters.tab === 'class_arms' && <select aria-label="Filter by class" value={filters.class} onChange={(event) => changeFilter('class', event.target.value)}><option value="">All Classes</option>{state.data?.class_options?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>}</div>{items.length ? <div className="css-academic-classes__table"><div className="css-academic-classes__table-head"><span>Name</span><span>Code</span><span>Parent</span><span>Capacity</span><span>Status</span><span>Actions</span></div>{items.map((item) => <article key={item.id}><strong>{item.name}</strong><span>{item.code || '—'}</span><span>{filters.tab === 'levels' ? `${item.class_count} classes` : filters.tab === 'classes' ? item.level?.name : item.class?.name}</span><span>{filters.tab === 'class_arms' ? `${item.enrolled ?? '—'} / ${item.capacity}` : `${item.total_capacity} capacity`}</span><span className={`css-academic-classes__status is-${item.status}`}>{statusLabel(item.status)}</span><div><button type="button" disabled={!item.available_actions?.edit} onClick={() => openEditor(filters.tab === 'levels' ? 'level' : filters.tab === 'classes' ? 'class' : 'arm')}>Edit</button>{filters.tab === 'classes' && <button type="button" onClick={() => { setFilters({ ...filters, tab: 'class_arms', class: item.id, page: 1 }); void load(state.sessionId, { ...filters, tab: 'class_arms', class: item.id, page: 1 }); }}>Arms</button>}{item.available_actions?.deactivate && <button type="button" onClick={() => void transition(item, 'deactivate')}>Deactivate</button>}{item.available_actions?.activate && <button type="button" onClick={() => void transition(item, 'activate')}>Activate</button>}</div></article>)}</div> : <div className="css-academic-classes__empty"><h3>{filters.search || filters.status !== 'all' ? 'No matching records' : `No ${filters.tab === 'levels' ? 'academic levels' : filters.tab === 'classes' ? 'classes' : 'class arms'} configured`}</h3><p>{filters.search || filters.status !== 'all' ? 'Try clearing the filters.' : 'Create a record to start building your academic structure.'}</p></div>}{meta.last_page > 1 && <div className="css-academic-classes__pagination"><span>Page {meta.current_page} of {meta.last_page}</span><button type="button" disabled={meta.current_page <= 1} onClick={() => { const next = { ...filters, page: meta.current_page - 1 }; setFilters(next); void load(state.sessionId, next); }}>‹</button><button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => { const next = { ...filters, page: meta.current_page + 1 }; setFilters(next); void load(state.sessionId, next); }}>›</button></div>}</section>{editor && <div className="css-academic-classes__backdrop"><section className="css-academic-classes__dialog" role="dialog" aria-modal="true"><button type="button" className="css-academic-classes__close" onClick={() => setEditor(null)} aria-label="Close">×</button><h2>{editor.item ? 'Edit' : 'Add'} {editor.kind === 'level' ? 'Academic Level' : editor.kind === 'class' ? 'Class' : 'Class Arm'}</h2>{editor.kind !== 'level' && <label>Academic level<select value={editor.levelId} onChange={(event) => setEditor({ ...editor, levelId: event.target.value })}><option value="">Select level</option>{state.data?.level_options?.map((level) => <option value={level.id} key={level.id}>{level.name}</option>)}</select></label>}<label>Name<input value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></label><label>Code<input value={editor.code} onChange={(event) => setEditor({ ...editor, code: event.target.value })} /></label>{editor.kind !== 'arm' && <label>Sequence<input type="number" min="1" value={editor.sequence} onChange={(event) => setEditor({ ...editor, sequence: event.target.value })} /></label>}{editor.kind === 'arm' && <label>Capacity<input type="number" min="1" max="5000" value={editor.capacity} onChange={(event) => setEditor({ ...editor, capacity: event.target.value })} /></label>}{editor.error && <p role="alert">{editor.error}</p>}<footer><button type="button" onClick={() => setEditor(null)}>Cancel</button><button type="button" disabled={busy} onClick={() => void saveEditor()}>{busy ? 'Saving…' : 'Save'}</button></footer></section></div>}</main>);
}
