'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

const tabs = [
  ['overview', 'Overview'],
  ['employment', 'Employment'],
  ['access', 'Access & Roles'],
  ['activity', 'Activity History'],
];

function initials(value) {
  return (value || 'Staff member').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function formatDate(value) {
  if (!value) return 'Not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function ActionMenu({ profile, onAction, disabled }) {
  const actions = profile.available_actions || {};
  return <div className="adm005-action-menu" role="menu">
    {actions.edit_profile && <button type="button" role="menuitem" onClick={() => onAction('edit')}>✎ <span>Edit Profile</span></button>}
    {actions.view_activity && <button type="button" role="menuitem" onClick={() => onAction('access')}>◷ <span>View Access History</span></button>}
    {actions.manage_roles && <button type="button" role="menuitem" onClick={() => onAction('roles')}>◈ <span>Manage Roles &amp; Permissions</span></button>}
    {actions.update_employment && <button type="button" role="menuitem" onClick={() => onAction('employment')}>▣ <span>Update Employment</span></button>}
    {(actions.activate_employment || profile.employment_status === 'active') && <button type="button" role="menuitem" disabled={!actions.activate_employment || disabled} onClick={() => onAction('activate')}>◉ <span>Activate Employment</span></button>}
    {actions.suspend_employment && <button type="button" role="menuitem" onClick={() => onAction('suspend')}>Ⅱ <span>Suspend Employment</span></button>}
    {actions.end_employment && <button type="button" role="menuitem" className="is-danger" onClick={() => onAction('end')}>⊗ <span>End Employment</span></button>}
    {actions.revoke_school_access && <><hr /><button type="button" role="menuitem" className="is-danger" onClick={() => onAction('revoke')}>⌑ <span>Revoke School Access</span></button></>}
    {actions.view_activity && <><hr /><button type="button" role="menuitem" onClick={() => onAction('activity')}>◷ <span>View Activity History</span></button></>}
    {actions.view_audit_logs && <button type="button" role="menuitem" onClick={() => onAction('audit')}>▤ <span>View Audit Logs</span></button>}
    {!Object.values(actions).some(Boolean) && <p className="adm005-action-empty">No actions are available for this account.</p>}
  </div>;
}

function Card({ title, icon, action, children }) {
  return <section className="adm005-card"><header><h2><span aria-hidden="true">{icon}</span>{title}</h2>{action}</header>{children}</section>;
}

function AccessView({ profile, schoolId, schoolName, onReload }) {
  const router = useRouter();
  const [tab, setTab] = useState('current');
  const [history, setHistory] = useState({ status: 'idle', items: [], meta: {}, message: '' });
  const [catalogue, setCatalogue] = useState([]);
  const [grant, setGrant] = useState('');
  const [busy, setBusy] = useState(false);
  const access = profile.access || {};
  const actions = profile.available_actions || {};
  const effective = Array.isArray(access.effective_permissions) ? access.effective_permissions : [];
  const groups = Array.isArray(access.permission_groups) ? access.permission_groups : [];

  async function loadHistory(nextPage = 1) {
    setHistory((current) => ({ ...current, status: 'loading' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(profile.id)}/access-history?page=${nextPage}&per_page=20`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const payload = await response.json();
      setHistory({ status: 'ready', items: payload?.data || [], meta: payload?.meta || {}, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setHistory({ status: error.message === 'FORBIDDEN' ? 'forbidden' : 'error', items: [], meta: {}, message: error.message === 'FORBIDDEN' ? 'You do not have permission to view access history.' : 'We could not load access history.' });
    }
  }

  async function loadCatalogue() {
    if (!actions.grant_direct_permission) return;
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/permissions?per_page=100`, token);
      if (response.ok) setCatalogue((await response.json())?.data?.permissions || []);
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); }
  }

  useEffect(() => { if (tab === 'history' && history.status === 'idle') void loadHistory(); }, [tab]);
  useEffect(() => { void loadCatalogue(); }, [schoolId, actions.grant_direct_permission]);

  async function changePermission(method, reference) {
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const path = method === 'POST' ? `/schools/${encodeURIComponent(schoolId)}/memberships/${encodeURIComponent(profile.membership_id)}/permissions` : `/schools/${encodeURIComponent(schoolId)}/memberships/${encodeURIComponent(profile.membership_id)}/permissions/${encodeURIComponent(reference)}`;
      const response = await authenticatedRequest(path, token, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify({ permission: reference }) : JSON.stringify({ reason: 'Updated from staff access history.' }) });
      if (!response.ok) throw new Error('SAVE');
      setGrant('');
      await onReload();
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); }
    finally { setBusy(false); }
  }

  return <main className="adm005-page adm011-page"><nav className="adm005-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => router.push('/dashboard/staff')}>{schoolName || 'School'}</button><span>›</span><button type="button" onClick={() => router.push('/dashboard/staff')}>Staff Management</button><span>›</span><strong>Staff Access</strong></nav><header className="adm005-header"><div><h1>Staff Access &amp; Membership History</h1><p>View this staff member’s role access, permissions and change history.</p></div><button type="button" onClick={() => router.push('/dashboard/staff')}>← &nbsp;Back to Staff</button></header><section className="adm005-summary"><div className="adm005-avatar" aria-hidden="true">{initials(profile.preferred_name || profile.legal_name)}</div><div className="adm005-summary-main"><div><h2>{profile.preferred_name || profile.legal_name}</h2><span className="adm005-status">{profile.employment_status}</span></div><p>{profile.job_title || 'Job title not provided'}</p><div className="adm005-summary-meta"><span>▱ {profile.department?.name || profile.department_record?.name || 'Department not provided'}</span><span>Membership: {profile.membership?.status || profile.access_status || 'unknown'}</span></div></div><div className="adm005-summary-side"><span>Staff ID<strong>{profile.staff_number || 'Not provided'}</strong></span><span>Joined<strong>{formatDate(profile.membership?.joined_at)}</strong></span></div></section><nav className="adm011-tabs" role="tablist" aria-label="Staff access sections"><button type="button" role="tab" aria-selected={tab === 'current'} className={tab === 'current' ? 'is-active' : ''} onClick={() => setTab('current')}>Current Access</button><button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'is-active' : ''} onClick={() => setTab('history')}>Access History</button></nav>{tab === 'current' && <div className="adm011-grid"><section className="adm005-card"><header><h2>Role Assignment</h2></header><div className="adm005-chips">{(access.roles || profile.roles || []).length ? (access.roles || profile.roles).map((role) => <span key={role.key}>{role.label || role.key}</span>) : <em>No roles assigned</em>}</div></section><section className="adm005-card"><header><h2>Access Overview</h2></header><div className="adm011-stat-grid"><div><strong>{(access.roles || profile.roles || []).length}</strong><span>Roles</span></div><div><strong>{access.permission_count ?? effective.length}</strong><span>Permissions</span></div><div><strong>{groups.length}</strong><span>Groups</span></div></div><p className="adm005-muted">Employment: {profile.employment_status || 'unknown'} · Membership: {access.membership_status || profile.access_status || 'unknown'}</p></section><section className="adm005-card adm011-permissions"><header><h2>Permissions</h2><span>{effective.length} effective</span></header>{groups.length ? groups.map((group) => <details key={group.module} open={false}><summary>{group.module}<span>{group.count} permissions</span></summary><ul>{(group.permissions || []).map((permission) => <li key={permission.key}><strong>{permission.label}</strong><small>{permission.source === 'direct' ? 'Direct grant' : 'Inherited from role'}</small>{permission.source === 'direct' && actions.revoke_direct_permission && <button type="button" onClick={() => window.confirm(`Revoke ${permission.label}?`) && void changePermission('DELETE', permission.key)} disabled={busy}>Revoke</button>}</li>)}</ul></details>) : <p className="adm005-muted">No effective permissions are available.</p>}</section>{actions.grant_direct_permission && <section className="adm005-card"><header><h2>Direct Permissions</h2></header><div className="adm011-grant-row"><select value={grant} onChange={(event) => setGrant(event.target.value)} aria-label="Select a permission to grant"><option value="">Select permission</option>{catalogue.filter((permission) => !(access.direct_permissions || []).some((item) => item.key === permission.key)).map((permission) => <option key={permission.key} value={permission.key}>{permission.label} ({permission.key})</option>)}</select><button type="button" disabled={!grant || busy} onClick={() => void changePermission('POST', grant)}>Grant</button></div></section>}</div>}{tab === 'history' && <section className="adm005-panel adm011-history"><h2>Access History</h2>{history.status === 'loading' && <p>Loading access history…</p>}{history.status === 'forbidden' && <p className="adm005-muted">You do not have permission to view access history.</p>}{history.status === 'error' && <p><button type="button" onClick={() => void loadHistory(history.meta.current_page || 1)}>Try again</button></p>}{history.status === 'ready' && (history.items.length ? history.items.map((event) => <article key={event.id}><div><strong>{event.action}</strong><span>{event.target?.type || 'Access event'}</span></div><time>{formatDate(event.occurred_at)}</time><p>{event.state_transition?.from && `${event.state_transition.from} → `}{event.state_transition?.to || event.state_transition?.status || 'Recorded access change'}</p>{event.actor?.public_id && <small>Actor reference: {event.actor.public_id}</small>}</article>) : <p className="adm005-muted">No recorded access events are available for this profile.</p>)}{history.status === 'ready' && <div className="adm002-pagination"><button type="button" disabled={!history.meta.current_page || history.meta.current_page <= 1} onClick={() => void loadHistory(history.meta.current_page - 1)}>Previous</button><span>Page {history.meta.current_page || 1} of {history.meta.last_page || 1}</span><button type="button" disabled={!history.meta.last_page || history.meta.current_page >= history.meta.last_page} onClick={() => void loadHistory(history.meta.current_page + 1)}>Next</button></div>}</section>}</main>;
}

export default function StaffProfileScreen() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const staffId = params?.staff;
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', profile: null, events: [], message: '' });
  const [tab, setTab] = useState('overview');
  const [actionsOpen, setActionsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const actionRef = useRef(null);

  async function load() {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const schoolId = context.data.school_id;
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(staffId)}`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : response.status === 404 ? 'NOT_FOUND' : 'LOAD');
      const profile = (await response.json())?.data;
      let events = [];
      if (profile?.available_actions?.view_activity) {
        const activity = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/audit-explorer?subject_type=staff_profile&subject_id=${encodeURIComponent(staffId)}&per_page=50`, token);
        if (activity.ok) events = (await activity.json())?.data || [];
      }
      setState({ status: 'ready', schoolId, schoolName: context.data.school_name || '', profile, events: Array.isArray(events) ? events : [], message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: error.message === 'FORBIDDEN' ? 'You do not have permission to view this staff profile.' : error.message === 'NOT_FOUND' ? 'This staff profile could not be found.' : 'We could not load this staff profile.' }));
    }
  }

  useEffect(() => { if (staffId) void load(); }, [staffId]);
  useEffect(() => {
    function close(event) { if (!actionRef.current?.contains(event.target)) setActionsOpen(false); }
    function escape(event) { if (event.key === 'Escape') setActionsOpen(false); }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, []);

  async function mutate(kind) {
    const profile = state.profile;
    if (!profile || busy) return;
    if (kind === 'roles' || kind === 'employment') { setActionsOpen(false); setState((current) => ({ ...current, message: kind === 'roles' ? 'Role management is available through the existing role assignment interface.' : 'Employment details are managed through the available lifecycle actions.' })); return; }
    const messages = { activate: 'Activate this staff member’s employment?', suspend: 'Suspend this staff member’s employment?', end: 'End this staff member’s employment? This cannot be undone.', revoke: 'Revoke this staff member’s school access? Employment history will be retained.' };
    if (!window.confirm(messages[kind])) return;
    setBusy(true); setActionsOpen(false); setState((current) => ({ ...current, message: '' }));
    try {
      const token = await requireAccessToken();
      const path = kind === 'revoke' ? `/schools/${encodeURIComponent(state.schoolId)}/memberships/${encodeURIComponent(profile.membership_id)}` : `/schools/${encodeURIComponent(state.schoolId)}/staff/${encodeURIComponent(profile.id)}/${kind}`;
      const response = await authenticatedRequest(path, token, { method: kind === 'revoke' ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: kind === 'revoke' ? undefined : JSON.stringify({ reason: `Staff profile action: ${kind}.` }) });
      if (!response.ok) throw new Error('MUTATION');
      setState((current) => ({ ...current, message: 'Update saved successfully.' }));
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setState((current) => ({ ...current, message: 'The update could not be completed. Refresh and try again.' }));
    } finally { setBusy(false); }
  }

  const profile = state.profile;
  const title = profile?.preferred_name || profile?.legal_name || 'Staff member';
  const roleLabels = (profile?.roles || []).map((role) => role.label || role.key);
  const contacts = profile?.identity?.contacts || [];
  const email = contacts.find((contact) => contact.type === 'email')?.value;
  const phone = contacts.find((contact) => contact.type === 'phone')?.value;
  const activity = useMemo(() => state.events || [], [state.events]);

  if (state.status === 'loading') return <WorkspaceShell activeItem="Staff Management"><main className="adm005-page adm005-state">Loading staff profile…</main></WorkspaceShell>;
  if (state.status === 'error') return <WorkspaceShell activeItem="Staff Management"><main className="adm005-page adm005-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main></WorkspaceShell>;

  if (searchParams?.get('view') === 'access' && state.profile) {
    return <WorkspaceShell schoolName={state.schoolName} activeItem="Staff Management"><AccessView profile={state.profile} schoolId={state.schoolId} schoolName={state.schoolName} onReload={load} /></WorkspaceShell>;
  }

  return <WorkspaceShell schoolName={state.schoolName} activeItem="Staff Management"><main className="adm005-page">
    <nav className="adm005-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => router.push('/dashboard/staff')}>{state.schoolName || 'School'}</button><span>›</span><button type="button" onClick={() => router.push('/dashboard/staff')}>Staff Management</button><span>›</span><strong>Staff Profile</strong></nav>
    <header className="adm005-header"><div><h1>Staff Profile &amp; Details</h1><p>View staff information, employment, access and activity history.</p></div><div className="adm005-header-actions"><button type="button" onClick={() => router.push('/dashboard/staff')}>← &nbsp;Back to Staff</button><div className="adm005-actions-wrap" ref={actionRef}><button type="button" className="adm005-actions-trigger" aria-expanded={actionsOpen} aria-haspopup="menu" onClick={() => setActionsOpen((open) => !open)}>Actions⌄</button>{actionsOpen && <ActionMenu profile={profile} onAction={(action) => { if (action === 'edit') setEditing(true); else if (action === 'activity') setTab('activity'); else if (action === 'access') router.push(`/dashboard/staff/${encodeURIComponent(profile.id)}?view=access`); else void mutate(action); }} disabled={busy} />}</div></div></header>
    {state.message && <p className="adm005-notice" role="status">{state.message}</p>}
    <section className="adm005-summary"><div className="adm005-avatar" aria-hidden="true">{initials(title)}</div><div className="adm005-summary-main"><div><h2>{title}</h2><span className={`adm005-status status-${profile.employment_status}`}>{profile.employment_status}</span></div><p>{profile.job_title || 'Job title not provided'}</p><div className="adm005-summary-meta"><span>▱ {profile.department?.name || profile.department_record?.name || 'Department not provided'}</span>{email && <span>✉ {email}</span>}{phone && <span>⌕ {phone}</span>}</div></div><div className="adm005-summary-side"><span>Staff ID<strong>{profile.staff_number || 'Not provided'}</strong></span><span>Joined<strong>{formatDate(profile.membership?.joined_at)}</strong></span></div></section>
    <nav className="adm005-tabs" aria-label="Staff profile sections">{tabs.map(([key, label]) => <button type="button" key={key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>)}</nav>
    {tab === 'overview' && <div className="adm005-grid"><Card title="Basic Information" icon="♙" action={profile.available_actions?.edit_profile && <button type="button" onClick={() => setEditing(true)}>✎ Edit</button>}><dl><dt>Legal name</dt><dd>{profile.legal_name || 'Not provided'}</dd><dt>Preferred name</dt><dd>{profile.preferred_name || 'Not provided'}</dd><dt>Email address</dt><dd>{email || 'Not provided'}</dd><dt>Phone number</dt><dd>{phone || 'Not provided'}</dd></dl></Card><Card title="Role & Access" icon="♢"><h3>Assigned Roles ({roleLabels.length})</h3><div className="adm005-chips">{roleLabels.length ? roleLabels.map((label) => <span key={label}>{label}</span>) : <em>No roles assigned</em>}</div><h3>Direct Permissions</h3><p className="adm005-muted">Manage direct permissions from the Access &amp; Roles view.</p><button type="button" onClick={() => router.push(`/dashboard/staff/${encodeURIComponent(profile.id)}?view=access`)}>Open access details</button></Card><Card title="Department & Position" icon="▱"><dl><dt>Department</dt><dd>{profile.department?.name || profile.department_record?.name || 'Not provided'}</dd><dt>Job title</dt><dd>{profile.job_title || 'Not provided'}</dd></dl></Card><Card title="Employment Status" icon="▣"><div className="adm005-employment-banner"><strong>{profile.employment_status}</strong><span>Employment status is separate from school access.</span></div><dl><dt>Employment start</dt><dd>{formatDate(profile.employment_start_date)}</dd><dt>Employment end</dt><dd>{formatDate(profile.employment_end_date)}</dd><dt>School access</dt><dd>{profile.membership?.status || profile.access_status || 'Not provided'}</dd></dl></Card></div>}
    {tab === 'employment' && <section className="adm005-panel"><h2>Employment</h2><dl><dt>Employment status</dt><dd>{profile.employment?.status || profile.employment_status}</dd><dt>Start date</dt><dd>{formatDate(profile.employment?.start_date || profile.employment_start_date)}</dd><dt>End date</dt><dd>{formatDate(profile.employment?.end_date || profile.employment_end_date)}</dd><dt>Employment type</dt><dd>{profile.employment?.type || 'Not provided'}</dd></dl></section>}
    {tab === 'access' && <section className="adm005-panel"><h2>Access &amp; Roles</h2><p>School membership access: <strong>{profile.membership?.status || profile.access_status}</strong></p><div className="adm005-chips">{roleLabels.map((label) => <span key={label}>{label}</span>)}</div><p className="adm005-muted">Effective capabilities and direct grants are resolved by the server.</p><button type="button" onClick={() => router.push(`/dashboard/staff/${encodeURIComponent(profile.id)}?view=access`)}>Open access details</button></section>}
    {tab === 'activity' && <section className="adm005-panel"><h2>Activity History</h2>{profile.available_actions?.view_activity ? (activity.length ? <div className="adm005-activity">{activity.map((event) => <article key={event.id}><strong>{event.action}</strong><span>{event.state_transition?.from && `${event.state_transition.from} → `}{event.state_transition?.to || event.state_transition?.status || ''}</span><time>{formatDate(event.created_at)}</time></article>)}</div> : <p className="adm005-muted">No activity history is available for this profile.</p>) : <p className="adm005-muted">You do not have permission to view activity history.</p>}</section>}
    {editing && <EditProfileDialog profile={profile} schoolId={state.schoolId} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} />}
  </main></WorkspaceShell>;
}

function EditProfileDialog({ profile, schoolId, onClose, onSaved }) {
  const [form, setForm] = useState({ legal_name: profile.legal_name || '', preferred_name: profile.preferred_name || '', job_title: profile.job_title || '', department_id: profile.department_id || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(profile.id)}`, token, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      if (!response.ok) throw new Error('SAVE');
      onSaved();
    } catch (caught) { if (caught instanceof SessionExpiredError) window.location.assign('/login?reason=session_expired'); else setError('We could not save these details.'); } finally { setBusy(false); }
  }
  return <div className="adm005-dialog-backdrop" role="presentation"><section className="adm005-dialog" role="dialog" aria-modal="true" aria-labelledby="adm005-edit-title"><h2 id="adm005-edit-title">Edit Profile</h2><form onSubmit={submit}><label>Legal name<input value={form.legal_name} onChange={(event) => setForm({ ...form, legal_name: event.target.value })} required /></label><label>Preferred name<input value={form.preferred_name} onChange={(event) => setForm({ ...form, preferred_name: event.target.value })} /></label><label>Job title<input value={form.job_title} onChange={(event) => setForm({ ...form, job_title: event.target.value })} /></label>{error && <p className="adm005-error" role="alert">{error}</p>}<footer><button type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="adm005-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></footer></form></section></div>;
}
