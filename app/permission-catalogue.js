'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

function PermissionDetail({ permission, onClose, schoolId }) {
  const panel = useRef(null);
  const trigger = useRef(null);
  const [detail, setDetail] = useState(permission);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    trigger.current = document.activeElement;
    panel.current?.focus();
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = ''; trigger.current?.focus?.(); };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await requireAccessToken();
        const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/permissions/${encodeURIComponent(permission.public_id)}`, token);
        if (response.ok) { const payload = await response.json(); if (!cancelled) setDetail(payload?.data || permission); }
      } finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [permission, schoolId]);

  return <div className="permission-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="permission-detail" role="dialog" aria-modal="true" aria-labelledby="permission-detail-title" tabIndex={-1} ref={panel}><header><div><span className="roles-detail-badge">Read-only catalogue</span><h2 id="permission-detail-title">{detail.label}</h2><code>{detail.key}</code></div><button type="button" onClick={onClose} aria-label="Close permission details">×</button></header><div className="permission-detail-body">{loading ? <p>Loading permission details…</p> : <><dl className="roles-detail-meta"><div><dt>Module</dt><dd>{detail.module || '—'}</dd></div><div><dt>Scope</dt><dd>{detail.scope || 'school'}</dd></div><div><dt>Used in roles</dt><dd>{detail.role_usage_count ?? 0}</dd></div></dl><p className="permission-description">{detail.description || 'No description provided by the server.'}</p><h3>Roles using this permission</h3>{Array.isArray(detail.roles) && detail.roles.length ? <ul className="permission-role-list">{detail.roles.map((role) => <li key={role.public_id}><strong>{role.label}</strong><small>{role.origin === 'custom' ? 'Custom role' : 'System role'}</small></li>)}</ul> : <p>No active school roles currently use this permission.</p>}<p className="roles-readonly">Permissions are managed through server-controlled roles. This catalogue does not grant, revoke or edit access.</p></>}</div><footer className="roles-detail-footer"><button type="button" onClick={onClose}>Close</button></footer></aside></div>;
}

export default function PermissionCatalogueScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', permissions: [], meta: {}, metrics: {}, message: '' });
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');
  const [usage, setUsage] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const requestRef = useRef(0);

  async function load(nextPage = 1) {
    const requestId = ++requestRef.current;
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const schoolId = context.data.school_id;
      const params = new URLSearchParams({ page: String(nextPage), per_page: '25' });
      if (search.trim()) params.set('search', search.trim());
      if (module) params.set('module', module);
      if (usage) params.set('usage', usage);
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/permissions?${params.toString()}`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const payload = await response.json();
      if (requestId !== requestRef.current) return;
      const permissions = Array.isArray(payload?.data?.permissions) ? payload.data.permissions : [];
      setState({ status: 'ready', schoolId, schoolName: context.data.school_name || '', permissions, meta: payload?.meta || {}, metrics: payload?.metrics || {}, message: '' });
      setPage(nextPage);
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: error.message === 'FORBIDDEN' ? 'forbidden' : 'error', message: error.message === 'FORBIDDEN' ? 'You do not have access to the permission catalogue.' : 'We could not load permissions.' }));
    }
  }

  useEffect(() => { void load(1); }, [module, usage]);
  useEffect(() => { const timer = setTimeout(() => void load(1), 300); return () => clearTimeout(timer); }, [search]);

  const modules = useMemo(() => {
    const serverModules = Array.isArray(state.metrics.modules) ? state.metrics.modules.map((item) => item.key).filter(Boolean) : [];
    return serverModules.length ? serverModules : Array.from(new Set(state.permissions.map((permission) => permission.module).filter(Boolean))).sort();
  }, [state.metrics.modules, state.permissions]);
  const moduleCounts = useMemo(() => Object.fromEntries((Array.isArray(state.metrics.modules) ? state.metrics.modules : []).map((item) => [item.key, item.count])), [state.metrics.modules]);
  const grouped = useMemo(() => state.permissions.reduce((result, permission) => { const key = permission.module || 'other'; (result[key] ||= []).push(permission); return result; }, {}), [state.permissions]);
  const content = state.status === 'loading' ? <main className="roles-page roles-state">Loading permission catalogue…</main> : state.status !== 'ready' ? <main className="roles-page roles-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load(1)}>Try again</button></main> : <main className="roles-page permission-catalogue-page"><div className="roles-breadcrumb">School <span>→</span> Staff Management <span>→</span> Roles &amp; Permissions <span>→</span> Permission Catalogue</div><header className="roles-header"><div><p className="adm002-eyebrow">{state.schoolName}</p><h1>Permission Catalogue</h1><p>Browse available permissions and see how roles use them.</p></div><button type="button" className="roles-back" onClick={() => void load(1)}>↻ Refresh</button></header><section className="roles-metrics permission-metrics"><article><strong>{state.metrics.visible_permissions ?? 0}</strong><span>Visible permissions</span></article><article><strong>{state.metrics.visible_modules ?? modules.length}</strong><span>Permission groups</span></article><article><strong>{state.metrics.roles_using_permissions ?? 0}</strong><span>Roles using permissions</span></article></section><section className="permission-toolbar"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search permissions by name, key or description…" aria-label="Search permissions" /><select value={module} onChange={(event) => setModule(event.target.value)} aria-label="Filter by permission group"><option value="">All groups</option>{modules.map((item) => <option key={item} value={item}>{item}</option>)}</select><select value={usage} onChange={(event) => setUsage(event.target.value)} aria-label="Filter by role usage"><option value="">All usage</option><option value="in_use">Used in roles</option><option value="unused">Not used in roles</option></select></section><section className="permission-catalogue-layout"><nav className="permission-groups" aria-label="Permission groups"><h2>Groups</h2><button type="button" className={!module ? 'is-active' : ''} onClick={() => setModule('')}>All permissions <span>{state.metrics.visible_permissions ?? state.permissions.length}</span></button>{modules.map((item) => <button type="button" key={item} className={module === item ? 'is-active' : ''} onClick={() => setModule(item)}>{item} <span>{moduleCounts[item] ?? grouped[item]?.length ?? 0}</span></button>)}</nav><section className="roles-card permission-table-card"><div className="roles-card-head"><h2>Permissions</h2><span>{state.meta.total ?? 0} results</span></div><div className="permission-table-head"><span>Permission</span><span>Description</span><span>Origin</span><span>Used in roles</span></div>{state.permissions.length ? <div className="permission-table">{state.permissions.map((permission) => <button type="button" key={permission.public_id} className="permission-row" onClick={() => setSelected(permission)}><span><strong>{permission.label}</strong><code>{permission.key}</code></span><span>{permission.description || 'No description provided.'}</span><span>{permission.origin || 'system'}</span><span>{permission.role_usage_supported ? permission.role_usage_count : 'Unavailable'}</span></button>)}</div> : <p className="roles-empty">No permissions match your filters.</p>}<div className="adm002-pagination"><button type="button" disabled={page <= 1} onClick={() => void load(page - 1)}>Previous</button><span>Page {state.meta.current_page || page} of {state.meta.last_page || 1}</span><button type="button" disabled={page >= (state.meta.last_page || 1)} onClick={() => void load(page + 1)}>Next</button></div></section></section>{selected && <PermissionDetail permission={selected} schoolId={state.schoolId} onClose={() => setSelected(null)} />}</main>;
  return <WorkspaceShell schoolName={state.schoolName} activeItem="Roles & Permissions">{content}</WorkspaceShell>;
}
