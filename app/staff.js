'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';
import { adaptRoles } from './roles-permissions-view-model';

const initialDraft = { legal_name: '', preferred_name: '', contact: '', job_title: '', department_id: '', role_keys: [] };

function CreateInviteModal({ departments, roles, onClose, onSubmit, busy }) {
  const [draft, setDraft] = useState(initialDraft);
  const [error, setError] = useState('');
  const firstInput = useRef(null);
  useEffect(() => { firstInput.current?.focus(); }, []);
  useEffect(() => { function onKeyDown(event) { if (event.key === 'Escape' && !busy) onClose(); } document.addEventListener('keydown', onKeyDown); return () => document.removeEventListener('keydown', onKeyDown); }, [busy, onClose]);
  function toggleRole(key) { setDraft((current) => ({ ...current, role_keys: current.role_keys.includes(key) ? current.role_keys.filter((item) => item !== key) : [...current.role_keys, key] })); }
  function submit(event) { event.preventDefault(); if (!draft.legal_name.trim() || !draft.contact.trim() || !draft.department_id || !draft.role_keys.length) { setError('Complete the required fields and select at least one role.'); return; } setError(''); onSubmit(draft); }
  return <div className="adm002-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="adm002-modal" role="dialog" aria-modal="true" aria-labelledby="adm002-modal-title"><header><div><h2 id="adm002-modal-title">Create &amp; Invite Staff</h2><p>Invite a verified email to join your school with the proposed access below.</p></div><button type="button" onClick={onClose} disabled={busy} aria-label="Close">×</button></header><form onSubmit={submit}><fieldset><legend>Personal information</legend><div className="adm002-grid"><label>Legal name<input ref={firstInput} value={draft.legal_name} onChange={(e) => setDraft({ ...draft, legal_name: e.target.value })} required /></label><label>Preferred name<input value={draft.preferred_name} onChange={(e) => setDraft({ ...draft, preferred_name: e.target.value })} /></label><label className="adm002-span">Email address<input type="email" value={draft.contact} onChange={(e) => setDraft({ ...draft, contact: e.target.value })} required /></label></div></fieldset><fieldset><legend>Employment information</legend><div className="adm002-grid"><label>Job title<input value={draft.job_title} onChange={(e) => setDraft({ ...draft, job_title: e.target.value })} /></label><label>Department<select value={draft.department_id} onChange={(e) => setDraft({ ...draft, department_id: e.target.value })} required><option value="">Select department</option>{departments.filter((item) => item.status === 'active').map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label></div>{!departments.some((item) => item.status === 'active') && <p className="adm002-help">Add an active department before inviting staff.</p>}</fieldset><fieldset><legend>Access</legend><p className="adm002-help">Direct permissions are not available yet. Assign predefined roles below.</p><div className="adm002-role-chips">{roles.map((role) => <button type="button" key={role.key} className={draft.role_keys.includes(role.key) ? 'is-selected' : ''} onClick={() => toggleRole(role.key)} aria-pressed={draft.role_keys.includes(role.key)}>{role.label}</button>)}</div></fieldset>{error && <p className="adm002-error" role="alert">{error}</p>}<footer><button type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="adm002-primary" type="submit" disabled={busy || !departments.some((item) => item.status === 'active')}>{busy ? 'Sending…' : 'Create & invite'}</button></footer></form></section></div>;
}

export default function StaffScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', items: [], metrics: {}, meta: {}, departments: [], roles: [], message: '' });
  const [tab, setTab] = useState('staff');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [role, setRole] = useState('');
  const [accessStatus, setAccessStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionItem, setActionItem] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    if (['staff', 'invitations', 'all', 'departments'].includes(requestedTab)) setTab(requestedTab === 'departments' ? 'staff' : requestedTab);
  }, []);

  async function load(nextPage = page, nextTab = tab) {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const schoolId = context.data.school_id;
      const params = new URLSearchParams({ view: nextTab === 'invitations' ? 'invitations' : nextTab === 'all' ? 'all' : 'staff', page: String(nextPage), per_page: '10' });
      if (search.trim()) params.set('search', search.trim()); if (department) params.set('department', department); if (employmentStatus) params.set('employment_status', employmentStatus); if (role) params.set('role', role); if (accessStatus) params.set('access_status', accessStatus);
      const [staffResponse, departmentsResponse, rolesResponse] = await Promise.all([authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/staff?${params.toString()}`, token), authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/departments`, token), authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/roles`, token)]);
      if (!staffResponse.ok) throw new Error('LOAD');
      const payload = (await staffResponse.json())?.data || {};
      const departments = departmentsResponse.ok ? ((await departmentsResponse.json())?.data?.items || []) : [];
      const rolesJson = rolesResponse.ok ? await rolesResponse.json() : null;
      // The catalogue endpoint returns its roles directly in `data`; keep the
      // nested fallbacks for older API projections.
      const rolesPayload = Array.isArray(rolesJson?.data)
        ? rolesJson.data
        : rolesJson?.data?.roles || rolesJson?.data?.items || [];
      setState({ status: 'ready', schoolId, schoolName: context.data.school_name || '', items: payload.items || [], metrics: payload.metrics || {}, meta: payload.meta || {}, departments, roles: adaptRoles(rolesPayload), message: '' });
    } catch (error) { if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; } setState((current) => ({ ...current, status: 'error', message: 'We could not load staff management.' })); }
  }
  useEffect(() => { void load(1, tab); }, [tab]);
  useEffect(() => { const timer = setTimeout(() => { if (state.schoolId) void load(1, tab); }, 300); return () => clearTimeout(timer); }, [search, department, employmentStatus, role, accessStatus]);
  async function submitInvite(draft) {
    if (busy) return; setBusy(true); setNotice('');
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/invitations`, token, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }, body: JSON.stringify({ contact: draft.contact.trim(), invitation_type: 'staff', staff: { legal_name: draft.legal_name.trim(), preferred_name: draft.preferred_name.trim() || null, job_title: draft.job_title.trim() || null, department_id: draft.department_id, role_keys: draft.role_keys } }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('INVITE');
      const data = payload?.data ?? {};
      const recipient = data.recipient_status === 'awaiting_registration' ? 'Recipient is awaiting account verification.' : 'Recipient already has a verified account.';
      const delivery = data.delivery_status ? ` Delivery: ${String(data.delivery_status)}.` : '';
      setDialog(false); setNotice(`Invitation saved. ${recipient}${delivery}`); await load(1, tab);
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setNotice('We could not create the invitation. Check the details and try again.'); } finally { setBusy(false); }
  }
  async function transitionStaff(item, transition) {
    if (!item?.id || item.kind !== 'staff_profile' || actionBusy) return;
    setActionBusy(true);
    setNotice('');
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/staff/${encodeURIComponent(item.id)}/${transition}`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: `Staff ${transition} from Staff Management.` }),
      });
      if (!response.ok) throw new Error('TRANSITION');
      setActionItem(null);
      const labels = { activate: 'activated', suspend: 'suspended', end: 'ended' };
      setNotice(`Staff member ${labels[transition] || transition} successfully.`);
      await load(page, tab);
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setNotice('We could not update this staff member. Please try again.');
    } finally {
      setActionBusy(false);
    }
  }
  const metrics = state.metrics || {};
  function renderStaffRow(item) {
    const isOpen = actionItem?.kind === item.kind && actionItem?.id === item.id;
    const employmentStatus = item.kind === 'pending_invitation' ? 'Awaiting acceptance' : (item.employment_status || '—');
    return <article key={`${item.kind}-${item.id}`}>
      <div><strong>{item.name || item.preferred_name || item.legal_name || 'Staff member'}</strong></div>
      <span>{item.job_title || '—'}</span>
      <span>{item.department?.name || item.department_record?.name || '—'}</span>
      <span>{(item.roles || []).map((itemRole) => itemRole.label || itemRole.key).join(', ') || '—'}</span>
      <span>{employmentStatus}</span>
      <span>{item.kind === 'pending_invitation' ? 'Pending' : (item.access_status || '—')}</span>
      <div className="adm002-row-actions">
        <button type="button" aria-label={`Actions for ${item.name || item.legal_name || 'staff member'}`} aria-expanded={isOpen} onClick={() => setActionItem(isOpen ? null : item)}>⋯</button>
        {isOpen && <div className="adm002-action-menu" role="menu">
          {item.kind === 'staff_profile' && <button type="button" role="menuitem" onClick={() => router.push(`/dashboard/staff/${encodeURIComponent(item.id)}`)}>View profile</button>}
          {item.kind === 'staff_profile' && <button type="button" role="menuitem" onClick={() => router.push(`/dashboard/staff/${encodeURIComponent(item.id)}?view=access`)}>View access history</button>}
          {item.kind === 'staff_profile' && item.employment_status === 'pending' && <button type="button" role="menuitem" onClick={() => void transitionStaff(item, 'activate')} disabled={actionBusy}>Activate employment</button>}
          {item.kind === 'staff_profile' && item.employment_status === 'active' && <button type="button" role="menuitem" onClick={() => void transitionStaff(item, 'suspend')} disabled={actionBusy}>Suspend employment</button>}
          {item.kind === 'staff_profile' && item.employment_status === 'suspended' && <button type="button" role="menuitem" onClick={() => void transitionStaff(item, 'activate')} disabled={actionBusy}>Reactivate employment</button>}
          {item.kind === 'staff_profile' && item.employment_status !== 'ended' && <button type="button" role="menuitem" onClick={() => void transitionStaff(item, 'end')} disabled={actionBusy}>End employment</button>}
          {item.kind === 'pending_invitation' && <button type="button" role="menuitem" onClick={() => setNotice('Invitation management will be available when delivery actions are enabled.')}>Invitation pending</button>}
        </div>}
      </div>
    </article>;
  }
  if (state.status === 'loading') return <WorkspaceShell activeItem="Staff Management"><main className="adm002-page adm002-state">Loading staff management…</main></WorkspaceShell>;
  if (state.status === 'error') return <WorkspaceShell activeItem="Staff Management"><main className="adm002-page adm002-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load(1, tab)}>Try again</button></main></WorkspaceShell>;
  return <WorkspaceShell schoolName={state.schoolName} activeItem={tab === 'invitations' ? 'Invitations' : 'Staff Management'}><main className="adm002-page"><header className="adm002-header"><div><p className="adm002-eyebrow">{state.schoolName}</p><h1>Staff Management</h1><p>Manage staff, send invitations, assign roles and oversee employment status.</p></div></header>{notice && <p className="adm002-notice" role="status">{notice}</p>}<section className="adm002-kpis"><article><strong>{metrics.total_staff ?? 0}</strong><span>Total Staff</span></article><article><strong>{metrics.active_staff ?? 0}</strong><span>Active Staff</span></article><article><strong>{metrics.pending_activation ?? 0}</strong><span>Pending Activation</span></article><article><strong>{metrics.pending_invitations ?? 0}</strong><span>Pending Invitations</span></article><article><strong>{metrics.suspended_staff ?? 0}</strong><span>Suspended Staff</span></article></section><section className="adm002-quick"><h2>Quick Actions</h2><div><button type="button" onClick={() => setDialog(true)}><b>＋</b><span><strong>Create &amp; Invite Staff</strong><small>Add a staff member and send an invitation</small></span></button><button type="button" onClick={() => router.push('/dashboard/staff/roles')}><b>◇</b><span><strong>Manage Roles</strong><small>Create and update staff roles</small></span></button><button type="button" onClick={() => setNotice('Direct permissions are not available yet.')}><b>♢</b><span><strong>Manage Permissions</strong><small>Direct grants are deferred to a later IAM phase</small></span></button><button type="button" onClick={() => router.push('/dashboard/departments')}><b>▦</b><span><strong>Departments</strong><small>Manage school departments</small></span></button></div></section><section className="adm002-toolbar"><div className="adm002-tabs" role="tablist">{[['staff', `Staff Members (${metrics.total_staff ?? 0})`], ['invitations', `Invitations (${metrics.pending_invitations ?? 0})`], ['all', 'All Staff']].map(([key, label]) => <button type="button" role="tab" aria-selected={tab === key} key={key} onClick={() => { setTab(key); setPage(1); }}>{label}</button>)}</div><div className="adm002-filters"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email or job title…" aria-label="Search staff" /><select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Filter by department"><option value="">All Departments</option>{state.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role"><option value="">All Roles</option>{state.roles.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select><select value={employmentStatus} onChange={(e) => setEmploymentStatus(e.target.value)} aria-label="Filter by employment status"><option value="">All Employment Status</option><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="ended">Ended</option></select><select value={accessStatus} onChange={(e) => setAccessStatus(e.target.value)} aria-label="Filter by access status"><option value="">All Access Status</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="revoked">Revoked</option></select></div></section><section className="adm002-card"><div className="adm002-card-head"><h2>{tab === 'invitations' ? 'Invitations' : tab === 'all' ? 'All Staff' : 'Staff Members'}</h2><span>{state.meta.total ?? 0} results</span></div><div className="adm002-table-head"><span>Staff Member</span><span>Job Title</span><span>Department</span><span>Roles</span><span>Employment Status</span><span>Access Status</span><span>Actions</span></div>{state.items.length ? <div className="adm002-table">{state.items.map((item) => renderStaffRow(item))}</div> : <p className="adm002-empty">No records match these filters.</p>}<div className="adm002-pagination"><button type="button" disabled={page <= 1} onClick={() => { setPage(page - 1); void load(page - 1, tab); }}>Previous</button><span>Page {state.meta.current_page || page} of {state.meta.last_page || 1}</span><button type="button" disabled={page >= (state.meta.last_page || 1)} onClick={() => { setPage(page + 1); void load(page + 1, tab); }}>Next</button></div></section>{dialog && <CreateInviteModal departments={state.departments} roles={state.roles} onClose={() => setDialog(false)} onSubmit={submitInvite} busy={busy} />}</main></WorkspaceShell>;
}
