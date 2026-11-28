'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';
import { adaptRoles } from './roles-permissions-view-model';

function RoleDetail({ role, detail, loading, onClose, onEdit }) {
  const panel = useRef(null);
  const trigger = useRef(null);
  const [tab, setTab] = useState('permissions');
  const [openGroups, setOpenGroups] = useState({});

  useEffect(() => {
    trigger.current = document.activeElement;
    panel.current?.focus();
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', close);
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus?.();
    };
  }, [onClose]);

  const current = detail || role;
  const groups = current?.groups || {};
  const toggleGroup = (group) => setOpenGroups((state) => ({ ...state, [group]: state[group] === false ? true : false }));

  return <div className="roles-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="roles-detail" role="dialog" aria-modal="true" aria-labelledby="role-detail-title" tabIndex={-1} ref={panel}>
      <header className="roles-detail-header"><div><span className="roles-detail-badge">{current?.origin === 'custom' ? 'Custom role' : 'System role'}</span><h2 id="role-detail-title">{current?.label || 'Role details'}</h2><p>{current?.description}</p></div><button type="button" onClick={onClose} aria-label="Close role details">×</button></header>
      <div className="roles-detail-body">
        {loading && <p className="roles-detail-loading">Loading role details…</p>}
        <div className="roles-detail-stats"><div><strong>{current?.permissionCount ?? 0}</strong><span>Permissions</span></div><div><strong>{current?.assignedMembersCount ?? 0}</strong><span>Assigned staff</span></div></div>
        <div className="roles-detail-tabs" role="tablist" aria-label="Role details sections"><button type="button" role="tab" aria-selected={tab === 'permissions'} onClick={() => setTab('permissions')}>Permissions</button><button type="button" role="tab" aria-selected={tab === 'details'} onClick={() => setTab('details')}>Details</button></div>
        {tab === 'permissions' ? <div className="roles-permission-accordions"><p className="roles-readonly">Predefined roles are read-only. Custom role editing and archival are deferred to a future phase.</p>{Object.keys(groups).length ? Object.entries(groups).map(([group, items]) => { const isOpen = openGroups[group] === true; return <section key={group}><button type="button" className="roles-group-toggle" aria-expanded={isOpen} onClick={() => toggleGroup(group)}><span><strong>{group}</strong><small>{items.length} permissions</small></span><i aria-hidden="true">{isOpen ? '−' : '+'}</i></button>{isOpen && <ul>{items.map((permission) => <li key={permission.key}><strong>{permission.label}</strong>{permission.description && <small>{permission.description}</small>}</li>)}</ul>}</section>; }) : <p>No active permissions are assigned.</p>}</div> : <dl className="roles-detail-meta"><div><dt>Role key</dt><dd>{current?.key || '—'}</dd></div><div><dt>Origin</dt><dd>{current?.origin || 'system'}</dd></div><div><dt>Status</dt><dd>{current?.status || 'active'}</dd></div>{current?.updatedAt && <div><dt>Last updated</dt><dd>{current.updatedAt}</dd></div>}</dl>}
      </div>
      <footer className="roles-detail-footer"><button type="button" onClick={onClose}>Close</button><button type="button" disabled={!current?.editable} title={!current?.editable ? 'System roles cannot be edited.' : undefined} onClick={() => current?.editable && onEdit(current.id)}>Edit role</button></footer>
    </aside>
  </div>;
}

export default function RolesManagementScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', schoolName: '', roles: [], meta: {}, metrics: {}, message: '' });
  const [search, setSearch] = useState('');
  const [origin, setOrigin] = useState('');
  const [status, setStatus] = useState('active');
  const [usage, setUsage] = useState('');
  const [sort, setSort] = useState('key_asc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const schoolId = useRef('');

  async function load(nextPage = page) {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      schoolId.current = context.data.school_id;
      const params = new URLSearchParams({ page: String(nextPage), per_page: '10', status, sort });
      if (search.trim()) params.set('search', search.trim());
      if (origin) params.set('origin', origin);
      if (usage) params.set('usage', usage);
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId.current)}/roles?${params.toString()}`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const payload = await response.json();
      setState({ status: 'ready', schoolName: context.data.school_name || '', roles: adaptRoles(payload?.data), meta: payload?.meta || {}, metrics: payload?.metrics || {}, message: '' });
      setPage(nextPage);
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: error.message === 'FORBIDDEN' ? 'forbidden' : 'error', message: error.message === 'FORBIDDEN' ? 'You do not have access to school roles.' : 'We could not load roles.' }));
    }
  }

  async function openDetails(role) {
    setSelected(role); setDetail(null); setDetailLoading(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId.current)}/roles/${encodeURIComponent(role.id)}`, token);
      if (response.ok) { const payload = await response.json(); setDetail(adaptRoles([payload?.data || payload])[0] || role); } else setDetail(role);
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      setDetail(role);
    } finally { setDetailLoading(false); }
  }

  useEffect(() => { void load(1); }, [status, origin, usage, sort]);
  useEffect(() => { const timer = setTimeout(() => { if (schoolId.current) void load(1); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    const roleId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('role') : null;
    if (roleId && state.status === 'ready') {
      const role = state.roles.find((item) => item.id === roleId);
      if (role) void openDetails(role);
    }
  }, [state.status, state.roles]);

  const metrics = useMemo(() => state.metrics || {}, [state.metrics]);
  if (state.status === 'loading') return <WorkspaceShell activeItem="Roles & Permissions"><main className="roles-page roles-state">Loading roles…</main></WorkspaceShell>;
  if (state.status !== 'ready') return <WorkspaceShell activeItem="Roles & Permissions"><main className="roles-page roles-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load(1)}>Try again</button></main></WorkspaceShell>;

  return <WorkspaceShell schoolName={state.schoolName} activeItem="Roles & Permissions"><main className="roles-page">
    <div className="roles-breadcrumb">School <span>→</span> Staff Management <span>→</span> Roles &amp; Permissions</div>
    <header className="roles-header"><div><p className="adm002-eyebrow">{state.schoolName}</p><h1>Roles Management</h1><p>Create, manage and view all roles and their permissions.</p></div><div className="roles-header-actions"><button type="button" className="roles-back" onClick={() => router.push('/dashboard/audit-logs')}>Audit Logs</button><button type="button" className="roles-back" onClick={() => router.push('/dashboard/staff/roles/permissions')}>Permission Catalogue</button><button type="button" className="roles-create" onClick={() => router.push('/dashboard/staff/roles/create')}>＋ Create Role</button></div></header>
    <section className="roles-metrics"><article><strong>{metrics.total_roles ?? 0}</strong><span>Total Roles</span></article><article><strong>{metrics.system_roles ?? 0}</strong><span>System Roles</span></article><article><strong>{metrics.custom_roles ?? 0}</strong><span>Custom Roles</span></article><article><strong>{metrics.roles_in_use ?? 0}</strong><span>Roles in Use</span></article></section>
    <section className="roles-tabs" role="tablist"><button type="button" className={!origin ? 'is-active' : ''} onClick={() => setOrigin('')}>All Roles <span>{metrics.total_roles ?? 0}</span></button><button type="button" className={origin === 'system' ? 'is-active' : ''} onClick={() => setOrigin('system')}>System Roles <span>{metrics.system_roles ?? 0}</span></button><button type="button" className={origin === 'custom' ? 'is-active' : ''} onClick={() => setOrigin('custom')}>Custom Roles <span>{metrics.custom_roles ?? 0}</span></button></section>
    <section className="roles-toolbar"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search roles by name or description…" aria-label="Search roles" /><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status"><option value="active">Active roles</option><option value="inactive">Inactive roles</option><option value="">All statuses</option></select><select value={usage} onChange={(event) => setUsage(event.target.value)} aria-label="Filter by usage"><option value="">All usage</option><option value="in_use">In use</option><option value="unused">Unused</option></select><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort roles"><option value="key_asc">Name A–Z</option><option value="label_desc">Name Z–A</option><option value="updated_desc">Recently updated</option></select></section>
    <section className="roles-card"><div className="roles-card-head"><h2>All Roles</h2><span>{state.meta.total ?? 0} results</span></div><div className="roles-table-head"><span>Role</span><span>Origin</span><span>Permissions</span><span>Assigned Staff</span><span>Status</span><span>Actions</span></div>{state.roles.length ? <div className="roles-table">{state.roles.map((role) => <article key={role.id}><div><strong>{role.label}</strong><small>{role.key}</small><p>{role.description}</p></div><span><b className="roles-badge">{role.origin === 'custom' ? 'Custom' : 'System'}</b></span><span>{role.permissionCount}</span><span>{role.assignedMembersCount}</span><span>{role.status}</span><div className="roles-row-actions"><button type="button" aria-label={`View details for ${role.label}`} onClick={() => void openDetails(role)}>•••</button></div></article>)}</div> : <p className="roles-empty">No roles match these filters.</p>}<div className="adm002-pagination"><button type="button" disabled={page <= 1} onClick={() => void load(page - 1)}>Previous</button><span>Page {state.meta.current_page || page} of {state.meta.last_page || 1}</span><button type="button" disabled={page >= (state.meta.last_page || 1)} onClick={() => void load(page + 1)}>Next</button></div></section>
    {selected && <RoleDetail role={selected} detail={detail} loading={detailLoading} onClose={() => { setSelected(null); setDetail(null); }} onEdit={(id) => router.push(`/dashboard/staff/roles/${encodeURIComponent(id)}/edit`)} />}
  </main></WorkspaceShell>;
}
