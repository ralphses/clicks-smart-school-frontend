'use client';

import { useEffect, useRef, useState } from 'react';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

function dateValue(date) {
  return date.toISOString().slice(0, 10);
}

function defaultWindow() {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 30);
  return { from: dateValue(from), to: dateValue(to) };
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function buildQuery(filters, page = 1) {
  const params = new URLSearchParams({ page: String(page), per_page: '10', from: filters.from, to: filters.to });
  Object.entries(filters).forEach(([key, value]) => { if (value && !['from', 'to'].includes(key)) params.set(key, value); });
  return params.toString();
}

function EventDetails({ event, schoolId, onClose }) {
  const panel = useRef(null);
  const trigger = useRef(null);
  const [detail, setDetail] = useState(event);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    trigger.current = document.activeElement;
    panel.current?.focus();
    const close = (keyEvent) => { if (keyEvent.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = previous; trigger.current?.focus?.(); };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await requireAccessToken();
        const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/audit-explorer/${encodeURIComponent(event.id)}`, token);
        if (!response.ok) throw new Error('LOAD');
        const payload = await response.json();
        if (!cancelled) { setDetail(payload?.data || event); setStatus('ready'); }
      } catch { if (!cancelled) setStatus('error'); }
    }
    void load();
    return () => { cancelled = true; };
  }, [event, schoolId]);

  return <div className="audit-detail-backdrop" role="presentation" onMouseDown={(mouseEvent) => { if (mouseEvent.target === mouseEvent.currentTarget) onClose(); }}><aside className="audit-detail" role="dialog" aria-modal="true" aria-labelledby="audit-detail-title" tabIndex={-1} ref={panel}><header><div><span className="roles-detail-badge">Read-only audit record</span><h2 id="audit-detail-title">{detail.event_type || detail.action || 'Audit event'}</h2><p>{detail.summary || 'No summary recorded.'}</p></div><button type="button" onClick={onClose} aria-label="Close audit details">×</button></header>{status === 'loading' && <p className="audit-detail-loading">Loading event details…</p>}{status === 'error' && <p className="audit-detail-loading">Event details are unavailable.</p>}<dl className="audit-detail-meta"><div><dt>Event ID</dt><dd>{detail.id || 'Unavailable'}</dd></div><div><dt>Date &amp; time</dt><dd>{formatDate(detail.created_at)} ({detail.timezone || 'Timezone unavailable'})</dd></div><div><dt>Actor</dt><dd>{detail.actor?.label || 'System or unavailable'}</dd></div><div><dt>Actor type</dt><dd>{detail.actor?.type || 'Unavailable'}</dd></div><div><dt>Target</dt><dd>{detail.target?.label || detail.subject_type || 'Unavailable'}</dd></div><div><dt>Source</dt><dd>{detail.source || 'Unavailable'}</dd></div><div><dt>Correlation ID</dt><dd>{detail.request_id || 'Not recorded'}</dd></div><div><dt>Outcome</dt><dd>{detail.outcome || 'Recorded'}</dd></div><div><dt>Reason</dt><dd>{detail.reason || 'Not recorded'}</dd></div></dl><section><h3>Safe state transition</h3>{Object.keys(detail.state_transition || {}).length ? <pre>{JSON.stringify(detail.state_transition, null, 2)}</pre> : <p>Not recorded.</p>}</section><footer><button type="button" onClick={onClose}>Close</button></footer></aside></div>;
}

export default function AuditLogsScreen() {
  const requestRef = useRef(0);
  const [filters, setFilters] = useState(defaultWindow);
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', items: [], meta: {}, metrics: {}, message: '' });
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  async function load(nextPage = 1, nextFilters = filters) {
    const requestId = ++requestRef.current;
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/audit-explorer?${buildQuery(nextFilters, nextPage)}`, token);
      if (!response.ok) throw new Error(response.status === 403 || response.status === 404 ? 'FORBIDDEN' : 'LOAD');
      const payload = await response.json();
      if (requestId !== requestRef.current) return;
      setState({ status: 'ready', schoolId: context.data.school_id, schoolName: context.data.school_name || '', items: payload?.data || [], meta: payload?.meta || {}, metrics: payload?.metrics || {}, message: '' });
      setPage(nextPage);
    } catch (error) {
      if (error instanceof SessionExpiredError) { window.location.assign('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: error.message === 'FORBIDDEN' ? 'forbidden' : 'error', message: error.message === 'FORBIDDEN' ? 'You do not have access to administration audit logs.' : 'We could not load audit logs.' }));
    }
  }

  useEffect(() => { void load(1); }, [filters.from, filters.to, filters.activity, filters.actor, filters.target, filters.sort]);
  useEffect(() => { const timer = setTimeout(() => void load(1), 300); return () => clearTimeout(timer); }, [filters.search]);

  function updateFilter(key, value) { setFilters((current) => ({ ...current, [key]: value })); }
  function reset() { setFilters(defaultWindow()); setSelected(null); }

  async function exportLogs() {
    if (exporting || !state.schoolId) return;
    setExporting(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/audit-explorer/export?${buildQuery({ ...filters, per_page: undefined }, 1)}`, token);
      if (!response.ok) throw new Error(response.status === 422 ? 'LARGE' : 'EXPORT');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'school-audit-logs.csv'; link.click(); URL.revokeObjectURL(url);
    } catch (error) { setState((current) => ({ ...current, message: error instanceof SessionExpiredError ? 'Your session has expired.' : error.message === 'LARGE' ? 'The export is too large. Narrow the filters and try again.' : 'The audit export could not be generated.' })); }
    finally { setExporting(false); }
  }

  const content = state.status === 'loading' ? <main className="audit-page audit-state">Loading audit logs…</main> : state.status !== 'ready' ? <main className="audit-page audit-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load(page)}>Try again</button></main> : <main className="audit-page"><nav className="roles-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => window.location.assign('/dashboard/staff')}>{state.schoolName || 'School'}</button><span>→</span><span>Staff Management</span><span>→</span><button type="button" onClick={() => window.location.assign('/dashboard/staff/roles')}>Roles &amp; Permissions</button><span>→</span><strong>Audit Logs</strong></nav><header className="audit-header"><div><p className="adm002-eyebrow">{state.schoolName}</p><h1>Administration Audit Logs</h1><p>Track and review role, permission and access related activities.</p></div><button type="button" className="roles-create audit-export" onClick={() => void exportLogs()} disabled={exporting}>{exporting ? 'Exporting…' : '⇩ Export Logs'}</button></header>{state.message && <p className="audit-notice" role="status">{state.message}</p>}<section className="audit-metrics"><article><strong>{state.metrics.total_activities ?? 0}</strong><span>Total Activities</span></article><article><strong>{state.metrics.role_changes ?? 0}</strong><span>Role Changes</span></article><article><strong>{state.metrics.permission_updates ?? 0}</strong><span>Permission Updates</span></article><article><strong>{state.metrics.access_changes ?? 0}</strong><span>Access Changes</span></article></section><section className="audit-toolbar"><label>From<input type="date" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} /></label><label>To<input type="date" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} /></label><select value={filters.activity} onChange={(event) => updateFilter('activity', event.target.value)} aria-label="Filter by activity"><option value="">All activities</option><option value="role_changes">Role changes</option><option value="permission_updates">Permission updates</option><option value="access_changes">Access changes</option></select><input value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Search activity…" aria-label="Search audit activity" /><input value={filters.actor} onChange={(event) => updateFilter('actor', event.target.value)} placeholder="Actor public ID" aria-label="Filter by actor" /><input value={filters.target} onChange={(event) => updateFilter('target', event.target.value)} placeholder="Target public ID" aria-label="Filter by target" /><button type="button" onClick={reset}>↻ Reset</button></section><section className="audit-card"><div className="audit-card-head"><h2>Audit Log Entries</h2><span>{state.meta.total ?? 0} results</span></div>{state.items.length ? <div className="audit-table"><div className="audit-table-head"><span>Date &amp; Time</span><span>Actor</span><span>Activity</span><span>Target</span><span>Details</span><span>Actions</span></div>{state.items.map((event) => <article className="audit-row" key={event.id}><span>{formatDate(event.created_at)}</span><span>{event.actor?.label || 'System'}</span><span><strong>{event.event_type || event.action}</strong><small>{event.activity || 'other'}</small></span><span>{event.target?.label || event.subject_type || 'Unavailable'}</span><span>{event.summary || 'No summary recorded.'}</span><button type="button" onClick={() => setSelected(event)}>View details</button></article>)}</div> : <p className="audit-empty">No audit events match the selected filters.</p>}<div className="adm002-pagination"><button type="button" disabled={page <= 1} onClick={() => void load(page - 1)}>Previous</button><span>Page {state.meta.current_page || page} of {state.meta.last_page || 1}</span><button type="button" disabled={page >= (state.meta.last_page || 1)} onClick={() => void load(page + 1)}>Next</button></div></section>{selected && <EventDetails event={selected} schoolId={state.schoolId} onClose={() => setSelected(null)} />}</main>;
  return <WorkspaceShell schoolName={state.schoolName} activeItem="Audit Logs">{content}</WorkspaceShell>;
}
