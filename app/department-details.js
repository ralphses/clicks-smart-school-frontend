'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';
import { WorkspaceShell } from './setup';

const tabs = ['overview', 'staff', 'leadership', 'activity'];

function formatActivityDate(value) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function tabLabel(item) {
  return item === 'staff' ? 'Staff Assignment' : item === 'activity' ? 'Activity & History' : item[0].toUpperCase() + item.slice(1);
}

export default function DepartmentDetailsScreen({ departmentId }) {
  const router = useRouter();
  const requestVersion = useRef(0);
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', department: null, staff: null, candidates: [], events: [], activityMeta: null, activityMetrics: null, activityCoverage: null, message: '' });
  const [tab, setTab] = useState('overview');
  const [filters, setFilters] = useState({ search: '', activity: '', from: '', to: '', page: 1, per_page: 10 });
  const [dialog, setDialog] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', code: '', description: '', display_order: '' });
  const [busy, setBusy] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [activityExporting, setActivityExporting] = useState(false);

  async function exportActivity() {
    if (activityExporting) return;
    setActivityExporting(true);
    try {
      const token = await requireAccessToken();
      const params = new URLSearchParams();
      ['search', 'activity', 'from', 'to'].forEach((key) => { if (filters[key]) params.set(key, filters[key]); });
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(departmentId)}/activity/export?${params}`, token);
      if (!response.ok) throw new Error(response.status === 422 ? 'TOO_LARGE' : 'EXPORT');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'department-activity.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'TOO_LARGE' ? 'Export is too large. Narrow the filters and try again.' : 'Activity export could not be downloaded.' }));
    } finally { setActivityExporting(false); }
  }

  async function openActivity(event) {
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(departmentId)}/activity/${encodeURIComponent(event.id)}`, token);
      if (response.ok) setSelectedActivity((await response.json())?.data || event);
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
    }
  }

  async function load(nextFilters = filters) {
    const version = ++requestVersion.current;
    setState((current) => ({ ...current, status: current.department ? 'refreshing' : 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const schoolId = context.data.school_id;
      const base = `/schools/${encodeURIComponent(schoolId)}/departments/${encodeURIComponent(departmentId)}`;
      const detailResponse = await authenticatedRequest(base, token);
      if (!detailResponse.ok) throw new Error(detailResponse.status === 403 ? 'FORBIDDEN' : detailResponse.status === 404 ? 'NOT_FOUND' : 'LOAD');
      const detail = (await detailResponse.json())?.data || null;
      let staff = null;
      if (tab === 'staff') {
        const params = new URLSearchParams({ page: String(nextFilters.page), per_page: String(nextFilters.per_page) });
        if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
        const response = await authenticatedRequest(`${base}/staff?${params}`, token);
        if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
        staff = (await response.json())?.data || null;
      }
      let events = [];
      let activityMeta = null;
      let activityMetrics = null;
      let activityCoverage = null;
      if (tab === 'activity') {
        const params = new URLSearchParams({ page: String(nextFilters.page || 1), per_page: String(nextFilters.per_page || 10) });
        ['search', 'activity', 'from', 'to'].forEach((key) => { if (nextFilters[key]) params.set(key, nextFilters[key]); });
        const response = await authenticatedRequest(`${base}/activity?${params}`, token);
        if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : response.status === 404 ? 'NOT_FOUND' : response.status === 422 ? 'VALIDATION' : 'LOAD');
        const payload = await response.json();
        events = payload?.data || [];
        activityMeta = payload?.meta || null;
        activityMetrics = payload?.metrics || null;
        activityCoverage = payload?.coverage || null;
      }
      if (version !== requestVersion.current) return;
      setState({ status: 'ready', schoolId, schoolName: context.data.school_name || '', department: detail, staff, candidates: state.candidates, events, activityMeta, activityMetrics, activityCoverage, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      if (version !== requestVersion.current) return;
      setState((current) => ({ ...current, status: error.message === 'FORBIDDEN' ? 'forbidden' : error.message === 'NOT_FOUND' ? 'not-found' : 'error', message: error.message === 'FORBIDDEN' ? 'You do not have permission to view this department.' : error.message === 'NOT_FOUND' ? 'This department is not available in the selected school.' : error.message === 'VALIDATION' ? 'Choose a valid activity date range.' : 'We could not load this department.' }));
    }
  }

  useEffect(() => { void load(); }, [tab]);
  useEffect(() => subscribeToContextChanges(() => { requestVersion.current += 1; setDialog(null); setSelectedActivity(null); void load({ ...filters, page: 1 }); }), [tab, filters]);
  useEffect(() => {
    if (!selectedActivity) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setSelectedActivity(null); };
    document.addEventListener('keydown', closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', closeOnEscape); document.body.style.overflow = previousOverflow; };
  }, [selectedActivity]);

  async function loadCandidates() {
    const token = await requireAccessToken();
    const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(departmentId)}/staff-candidates?per_page=50`, token);
    if (!response.ok) throw new Error('CANDIDATES');
    const payload = (await response.json())?.data || {};
    setState((current) => ({ ...current, candidates: payload.items || [] }));
  }

  async function mutate(path, method, body = {}) {
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(path, token, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error(response.status === 409 ? 'CONFLICT' : response.status === 422 ? 'VALIDATION' : 'MUTATION');
      setDialog(null);
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'CONFLICT' ? 'This department changed. Reload and try again.' : 'The department change could not be saved.' }));
    } finally { setBusy(false); }
  }

  function openEditDepartment() {
    setEditForm({ name: departmentId && state.department?.name ? state.department.name : '', code: state.department?.code || '', description: state.department?.description || '', display_order: state.department?.display_order ?? '' });
    setEditOpen(true);
  }

  async function submitEditDepartment(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(departmentId)}`, token, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editForm) });
      if (!response.ok) throw new Error(response.status === 409 ? 'CONFLICT' : response.status === 422 ? 'VALIDATION' : 'MUTATION');
      setEditOpen(false);
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'CONFLICT' ? 'This department changed. Reload and try again.' : error.message === 'VALIDATION' ? 'Check the department details and try again.' : 'The department could not be updated.' }));
    } finally { setBusy(false); }
  }

  function submitCandidate(candidate) {
    const path = dialog === 'head' ? `/schools/${state.schoolId}/departments/${departmentId}/head` : `/schools/${state.schoolId}/departments/${departmentId}/staff/${candidate.id}`;
    const body = dialog === 'head' ? { staff_id: candidate.id, expected_version: state.department?.version } : { expected_department_id: candidate.department?.id || null, expected_version: state.department?.version, confirm_transfer: Boolean(candidate.department) };
    void mutate(path, 'PUT', body);
  }

  function submitLeadership(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { staff_id: form.get('staff_id'), designation: form.get('designation'), title: form.get('title') || null };
    void mutate(`/schools/${state.schoolId}/departments/${departmentId}/leadership`, 'POST', body);
  }

  function submitResponsibility(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { title: form.get('title'), description: form.get('description') || null, display_order: Number(form.get('display_order') || 0) };
    void mutate(`/schools/${state.schoolId}/departments/${departmentId}/responsibilities`, 'POST', body);
  }

  function openAssign(mode = 'assign') { void loadCandidates().then(() => setDialog(mode)).catch(() => setState((current) => ({ ...current, message: 'Eligible staff could not be loaded.' }))); }
  if (state.status === 'loading') return <WorkspaceShell activeItem="Departments"><main className="department-details-page departments-state">Loading department…</main></WorkspaceShell>;
  if (state.status !== 'ready' && state.status !== 'refreshing') return <WorkspaceShell activeItem="Departments"><main className="department-details-page departments-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main></WorkspaceShell>;
  const department = state.department;
  const actions = department?.available_actions || {};
  const canManage = Boolean(actions.edit || actions.assign_staff || actions.assign_head || actions.change_head);
  const metrics = [
    { key: 'assigned_staff_count', label: 'Assigned staff', value: department.assigned_staff_count ?? 0 },
    { key: 'head_count', label: 'Department head', value: department.head_count ?? 0 },
  ];
  return <WorkspaceShell schoolName={state.schoolName} activeItem="Departments"><main className="department-details-page">
    <nav className="roles-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => router.push('/dashboard/workspace')}>{state.schoolName || 'School'}</button><span>→</span><button type="button" onClick={() => router.push('/dashboard/departments')}>Departments</button><span>→</span><strong>{department.name}</strong></nav>
    <header className="department-details-header department-details-header--enhanced"><div className="department-title-block"><div><div className="department-title-line"><h1>{department.name}</h1></div><p>{department.description || 'No description recorded.'}</p></div></div><div className="department-detail-actions"><button type="button" onClick={() => router.push('/dashboard/departments')}>← Back to Departments</button>{actions.edit && <button type="button" className="roles-create" onClick={openEditDepartment}>Edit department</button>}</div></header>
    <nav className="department-detail-tabs" aria-label="Department sections">{tabs.map((item) => <button key={item} type="button" className={tab === item ? 'active' : ''} aria-current={tab === item ? 'page' : undefined} onClick={() => { setTab(item); setFilters({ ...filters, page: 1 }); }}>{tabLabel(item)}</button>)}</nav>
    {state.message && <p className="adm002-notice" role="status">{state.message}</p>}
    {tab === 'overview' && <section className="department-overview"><div className="department-detail-grid"><article className="roles-card department-info-card"><div className="department-card-kicker">Department information</div><h2>{department.name}</h2><p>{department.description || 'No description recorded.'}</p><dl><div><dt>Code</dt><dd>{department.code}</dd></div><div><dt>Source</dt><dd>{department.source === 'system' ? 'System department' : 'Custom department'}</dd></div><div><dt>Status</dt><dd><span className={`departments-status ${department.status}`}>{department.status}</span></dd></div></dl></article><article className="roles-card department-statistics-card"><div className="department-card-kicker">Key statistics</div><div className="department-stat-grid">{metrics.map((metric) => <div className="department-stat" key={metric.key}><span className="department-stat-icon" aria-hidden="true">{metric.icon}</span><strong>{metric.value}</strong><span>{metric.label}</span></div>)}</div></article><article className="roles-card department-head-card"><div className="department-card-kicker">Department head</div>{department.department_head ? <><div className="department-person"><span className="department-avatar" aria-hidden="true">{department.department_head.name?.slice(0, 1) || '?'}</span><div><strong>{department.department_head.name}</strong><p>{department.department_head.job_title || 'Staff member'}</p></div></div><button type="button" onClick={() => router.push(`/dashboard/staff/${department.department_head.id}`)}>View profile →</button></> : <div className="department-empty-inline"><span className="department-empty-icon" aria-hidden="true">◇</span><p>No department head assigned.</p>{actions.assign_head && <button type="button" onClick={() => openAssign('head')}>Assign head</button>}</div>}</article></div><article className="roles-card department-setup-panel"><div><div className="department-card-kicker">Department setup</div><h2>Keep this department organized</h2><p>Manage staff, leadership and responsibilities using the authorized workflows.</p></div><div className="department-setup-actions">{actions.assign_staff && <button type="button" onClick={openAssign}>＋ Assign staff</button>}{actions.assign_head && <button type="button" onClick={() => openAssign('head')}>◇ Assign head</button>}{canManage && <button type="button" onClick={() => { setTab('leadership'); setDialog('responsibility'); }}>＋ Add responsibility</button>}</div></article></section>}
    {tab === 'leadership' && <section className="department-leadership-layout"><article className="roles-card department-panel"><div className="roles-card-head"><h2>Department head</h2>{actions.change_head !== false && <button type="button" className="roles-create" onClick={() => openAssign('head')}>Change head</button>}</div>{department.department_head ? <div className="department-head-row"><div><strong>{department.department_head.name}</strong><span>{department.department_head.job_title || 'Staff member'}</span></div><button type="button" onClick={() => void mutate(`/schools/${state.schoolId}/departments/${department.id}/head`, 'DELETE', { expected_version: department.version })}>Clear head</button></div> : <p>No department head assigned.</p>}</article><article className="roles-card department-panel"><div className="roles-card-head"><h2>Leadership team</h2>{actions.change_head !== false && <button type="button" className="roles-create" onClick={() => openAssign('leadership')}>＋ Add leader</button>}</div>{department.leadership?.items?.length ? <div className="department-leadership-list">{department.leadership.items.map((item) => <div className="department-leader-row" key={item.id}><div><strong>{item.staff?.name}</strong><span>{item.designation === 'deputy_head' ? 'Deputy head' : 'Coordinator'}{item.title ? ` · ${item.title}` : ''}</span></div><div className="department-leader-access"><small>{item.staff?.access?.permission_count ?? 0} effective permissions</small><button type="button" onClick={() => router.push(`/dashboard/staff/${item.staff.id}?view=access`)}>View access</button></div><button type="button" onClick={() => void mutate(`/schools/${state.schoolId}/departments/${department.id}/leadership/${item.id}`, 'DELETE', { expected_version: item.version })}>Remove</button></div>)}</div> : <p className="roles-empty">No deputy heads or coordinators assigned.</p>}</article><article className="roles-card department-panel"><div className="roles-card-head"><h2>Responsibilities</h2>{actions.change_head !== false && <button type="button" className="roles-create" onClick={() => setDialog('responsibility')}>＋ Add responsibility</button>}</div>{department.responsibilities?.items?.length ? <div className="department-responsibility-list">{department.responsibilities.items.map((item) => <div className="department-responsibility-row" key={item.id}><div><strong>{item.title}</strong><p>{item.description || 'No description recorded.'}</p></div><button type="button" onClick={() => void mutate(`/schools/${state.schoolId}/departments/${department.id}/responsibilities/${item.id}`, 'DELETE', { expected_version: item.version })}>Remove</button></div>)}</div> : <p className="roles-empty">No responsibilities recorded.</p>}</article><article className="roles-card department-panel"><h2>Authority &amp; permissions</h2><p className="roles-muted">Leadership designations do not grant school permissions. Access below is resolved per person.</p>{[department.department_head ? { ...department.department_head, label: 'Department head' } : null, ...(department.leadership?.items || []).map((item) => item.staff ? { ...item.staff, label: item.designation === 'deputy_head' ? 'Deputy head' : 'Coordinator' } : null)].filter(Boolean).map((person) => <div className="department-authority-row" key={`${person.label}-${person.id}`}><div><strong>{person.name}</strong><span>{person.label}</span></div><span>{person.access?.permission_count ?? 0} effective permissions</span></div>)}</article></section>}
    {tab === 'staff' && <section className="department-staff-workspace"><div className="department-tab-heading"><div><div className="department-card-kicker">Staff assignment</div><h2>Assigned staff</h2><p>People currently assigned to {department.name}.</p></div>{actions.assign_staff && <button type="button" className="roles-create" onClick={openAssign}>＋ Assign staff</button>}</div><div className="department-staff-metric"><strong>{department.assigned_staff_count ?? 0}</strong><span>Assigned staff</span></div><div className="departments-toolbar department-staff-toolbar"><label>Search staff<input value={filters.search} onChange={(event) => { const next = { ...filters, search: event.target.value, page: 1 }; setFilters(next); void load(next); }} placeholder="Search by name, staff number or job title…" /></label></div><article className="roles-card department-panel">{state.staff?.items?.length ? <div className="department-staff-list"><div className="department-staff-list-head"><span>Staff member</span><span>Employment</span><span>Access</span><span>Actions</span></div>{state.staff.items.map((staff) => <article key={staff.id}><div><strong>{staff.name}</strong><small>{staff.staff_number || 'Staff number unavailable'} · {staff.job_title || 'Staff member'}</small></div><span className="department-pill">{staff.employment_status}</span><span className="department-pill">{staff.access_status}</span><div className="department-row-actions"><button type="button" onClick={() => router.push(`/dashboard/staff/${staff.id}`)}>View profile</button>{actions.assign_staff && <button type="button" onClick={() => void mutate(`/schools/${state.schoolId}/departments/${department.id}/staff/${staff.id}`, 'DELETE')}>Remove</button>}</div></article>)}</div> : <div className="department-empty-state"><span className="department-empty-icon" aria-hidden="true">♙</span><h3>No staff assigned</h3><p>Staff assigned to this department will appear here.</p>{actions.assign_staff && <button type="button" className="roles-create" onClick={openAssign}>Assign staff</button>}</div>}<footer className="departments-pagination"><button type="button" disabled={!state.staff || state.staff.meta.current_page <= 1} onClick={() => { const next = { ...filters, page: state.staff.meta.current_page - 1 }; setFilters(next); void load(next); }}>Previous</button><span>Page {state.staff?.meta?.current_page || 1} of {state.staff?.meta?.last_page || 1}</span><button type="button" disabled={!state.staff || state.staff.meta.current_page >= state.staff.meta.last_page} onClick={() => { const next = { ...filters, page: state.staff.meta.current_page + 1 }; setFilters(next); void load(next); }}>Next</button></footer></article></section>}
    {tab === 'activity' && <section className="department-activity-workspace">
      <div className="department-activity-header"><div><h2>Activity &amp; history</h2><p className="roles-muted">Read-only activity recorded for this department.</p></div><button type="button" onClick={() => void exportActivity()} disabled={activityExporting}>{activityExporting ? 'Exporting…' : 'Export activity'}</button></div>
      <div className="department-activity-metrics">{['total_activities', 'staff_changes', 'leadership_changes', 'department_updates'].map((key) => <article className="roles-card department-activity-metric" key={key}><strong>{state.activityMetrics ? state.activityMetrics[key] : '—'}</strong><span>{key.replaceAll('_', ' ')}</span></article>)}</div>
      <div className="department-activity-filters"><label>Search<input aria-label="Search activity" placeholder="Search activity…" value={filters.search} onChange={(event) => { const next = { ...filters, search: event.target.value, page: 1 }; setFilters(next); void load(next); }} /></label><label>Activity<select aria-label="Activity type" value={filters.activity} onChange={(event) => { const next = { ...filters, activity: event.target.value, page: 1 }; setFilters(next); void load(next); }}><option value="">All activity</option><option value="staff_changes">Staff changes</option><option value="leadership_changes">Leadership changes</option><option value="department_updates">Department updates</option><option value="responsibility_changes">Responsibility changes</option></select></label><label>From<input aria-label="From date" type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value, page: 1 })} /></label><label>To<input aria-label="To date" type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value, page: 1 })} /></label><button type="button" onClick={() => { const next = { ...filters, search: '', activity: '', from: '', to: '', page: 1 }; setFilters(next); void load(next); }}>Reset</button><button type="button" className="roles-create" onClick={() => void load(filters)}>Apply</button></div>
      {state.events.length ? <div className="department-events department-events-table"><div className="department-events-head"><span>Date &amp; time</span><span>Activity</span><span>Details</span><span>Performed by</span><span>Actions</span></div>{state.events.map((event) => <article key={event.id}><span>{formatActivityDate(event.created_at)}</span><div><strong>{event.event_type || event.action}</strong><small>{event.activity || 'Department activity'}</small></div><p>{event.summary || 'Department activity recorded.'}</p><span>{event.actor?.label || 'Actor unavailable'}</span><button type="button" onClick={() => void openActivity(event)}>View details</button></article>)}</div> : <div className="department-empty-state"><span className="department-empty-icon" aria-hidden="true">◷</span><h3>{state.activityMetrics ? 'No recorded department events' : 'Loading activity…'}</h3><p>{state.activityMetrics ? 'Activity will appear here when changes are recorded.' : 'Retrieving the department history.'}</p></div>}
      <footer className="departments-pagination"><button type="button" disabled={!state.activityMeta || state.activityMeta.current_page <= 1} onClick={() => { const next = { ...filters, page: state.activityMeta.current_page - 1 }; setFilters(next); void load(next); }}>Previous</button><span>Page {state.activityMeta?.current_page || 1} of {state.activityMeta?.last_page || 1}</span><button type="button" disabled={!state.activityMeta || state.activityMeta.current_page >= state.activityMeta.last_page} onClick={() => { const next = { ...filters, page: state.activityMeta.current_page + 1 }; setFilters(next); void load(next); }}>Next</button></footer>
    </section>}
    {selectedActivity && <div className="departments-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedActivity(null); }}><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title"><header><h2 id="activity-detail-title">Activity details</h2><button type="button" onClick={() => setSelectedActivity(null)} aria-label="Close">×</button></header><dl><div><dt>Activity</dt><dd>{selectedActivity.event_type || selectedActivity.action}</dd></div><div><dt>When</dt><dd>{selectedActivity.created_at || 'Unavailable'}</dd></div><div><dt>Performed by</dt><dd>{selectedActivity.actor?.label || 'Unavailable'}</dd></div><div><dt>Summary</dt><dd>{selectedActivity.summary || 'Unavailable'}</dd></div><div><dt>Outcome</dt><dd>{selectedActivity.outcome || 'Recorded'}</dd></div></dl></section></div>}
    {editOpen && <div className="departments-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditOpen(false); }}><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="edit-department-title"><header><h2 id="edit-department-title">Edit Department</h2><button type="button" onClick={() => setEditOpen(false)} aria-label="Close" disabled={busy}>×</button></header><form onSubmit={submitEditDepartment}><label>Name<input required value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} /></label><label>Code<input required value={editForm.code} onChange={(event) => setEditForm({ ...editForm, code: event.target.value })} /></label><label>Description<textarea value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} /></label><label>Display order<input type="number" min="0" value={editForm.display_order} onChange={(event) => setEditForm({ ...editForm, display_order: event.target.value })} /></label><footer><button type="button" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</button><button type="submit" className="roles-create" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></footer></form></section></div>}
    {(dialog === 'assign' || dialog === 'head') && <div className="departments-modal-backdrop"><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="assign-title"><header><h2 id="assign-title">{dialog === 'head' ? 'Select department head' : 'Assign staff'}</h2><button type="button" onClick={() => setDialog(null)} aria-label="Close">×</button></header><p>{dialog === 'head' ? 'Only eligible staff already assigned to this department can be selected.' : 'Select a current-school staff member. Transfers require explicit confirmation.'}</p><div className="department-candidate-list">{state.candidates.filter((candidate) => dialog !== 'head' || candidate.department?.id === department.id).map((candidate) => <button type="button" key={candidate.id} onClick={() => void submitCandidate(candidate)}><strong>{candidate.name}</strong><span>{candidate.department?.name || 'Unassigned'} · {candidate.employment_status}</span></button>)}</div></section></div>}
    {dialog === 'leadership' && <div className="departments-modal-backdrop"><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="leadership-title"><header><h2 id="leadership-title">Add leadership appointment</h2><button type="button" onClick={() => setDialog(null)} aria-label="Close">×</button></header><form onSubmit={submitLeadership}><label>Staff member<select name="staff_id" required>{state.candidates.filter((candidate) => candidate.department?.id === department.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label><label>Designation<select name="designation" defaultValue="coordinator"><option value="deputy_head">Deputy head</option><option value="coordinator">Coordinator</option></select></label><label>Title (optional)<input name="title" maxLength="120" /></label><button type="submit" className="roles-create" disabled={busy}>Add appointment</button></form></section></div>}
    {dialog === 'responsibility' && <div className="departments-modal-backdrop"><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="responsibility-title"><header><h2 id="responsibility-title">Add responsibility</h2><button type="button" onClick={() => setDialog(null)} aria-label="Close">×</button></header><form onSubmit={submitResponsibility}><label>Title<input name="title" required maxLength="160" /></label><label>Description<textarea name="description" maxLength="500" /></label><label>Display order<input name="display_order" type="number" min="0" defaultValue="0" /></label><button type="submit" className="roles-create" disabled={busy}>Add responsibility</button></form></section></div>}
  </main></WorkspaceShell>;
}
