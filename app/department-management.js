'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';
import { WorkspaceShell } from './setup';

const blankForm = { name: '', code: '', description: '', display_order: '' };
const initialMeta = { current_page: 1, per_page: 10, total: 0, last_page: 1 };
const initialMetrics = { total_departments: 0, active_departments: 0, department_heads: null, assigned_staff: 0, department_heads_supported: false };

export default function DepartmentManagementScreen() {
  const router = useRouter();
  const requestVersion = useRef(0);
  const searchTimer = useRef(null);
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', items: [], templates: [], meta: initialMeta, metrics: initialMetrics, message: '' });
  const [filters, setFilters] = useState({ search: '', status: '', page: 1, per_page: 10, sort: 'display_order' });
  const [form, setForm] = useState(blankForm);
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load(nextFilters = filters) {
    const version = ++requestVersion.current;
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_CONTEXT');
      const params = new URLSearchParams({ page: String(nextFilters.page), per_page: String(nextFilters.per_page), sort: nextFilters.sort });
      if (nextFilters.search.trim()) params.set('search', nextFilters.search.trim());
      if (nextFilters.status) params.set('status', nextFilters.status);
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/departments?${params}`, token);
      if (version !== requestVersion.current) return;
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const data = (await response.json())?.data || {};
      setState({ status: 'ready', schoolId: context.data.school_id, schoolName: context.data.school_name || '', items: data.items || [], templates: data.system_templates || [], meta: data.meta || initialMeta, metrics: { ...initialMetrics, ...(data.metrics || {}) }, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      if (version !== requestVersion.current) return;
      setState((current) => ({ ...current, status: error.message === 'FORBIDDEN' ? 'forbidden' : 'error', message: error.message === 'FORBIDDEN' ? 'You do not have permission to view school departments.' : 'We could not load school departments.' }));
    }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => subscribeToContextChanges(() => { requestVersion.current += 1; void load({ ...filters, page: 1 }); }), [filters]);
  useEffect(() => () => { if (searchTimer.current) window.clearTimeout(searchTimer.current); }, []);

  function changeFilter(name, value) {
    const next = { ...filters, [name]: value, page: 1 };
    setFilters(next);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (name === 'search') {
      searchTimer.current = window.setTimeout(() => { void load(next); }, 300);
      return;
    }
    void load(next);
  }
  function closeModal() { setEditing(null); setForm(blankForm); setModalOpen(false); }
  function openCreate() { setEditing(null); setForm(blankForm); setModalOpen(true); }
  function openEdit(department) { setEditing(department); setForm({ name: department.name || '', code: department.code || '', description: department.description || '', display_order: department.display_order ?? '' }); setModalOpen(true); }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const path = editing ? `/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(editing.id)}` : `/schools/${encodeURIComponent(state.schoolId)}/departments`;
      const response = await authenticatedRequest(path, token, { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.name.trim(), code: form.code.trim(), description: form.description.trim() || null, ...(form.display_order === '' ? {} : { display_order: Number(form.display_order) }) }) });
      if (!response.ok) throw new Error(response.status === 422 ? 'VALIDATION' : response.status === 403 ? 'FORBIDDEN' : 'SAVE');
      closeModal();
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'VALIDATION' ? 'Check the department name and code.' : error.message === 'FORBIDDEN' ? 'You do not have permission to manage departments.' : 'The department could not be saved. Try again.' }));
    } finally { setBusy(false); }
  }

  async function mutate(path, message) {
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(path, token, { method: 'POST' });
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'MUTATION');
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'FORBIDDEN' ? 'You do not have permission to manage departments.' : message }));
    } finally { setBusy(false); }
  }
  async function addTemplate(template) {
    if (busy) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/departments`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system_department_id: template.id }) });
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'SAVE');
      await load();
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'FORBIDDEN' ? 'You do not have permission to manage departments.' : 'The system department could not be added.' }));
    } finally { setBusy(false); }
  }

  if (state.status === 'loading') return <WorkspaceShell activeItem="Departments"><main className="departments-page departments-state">Loading departments…</main></WorkspaceShell>;
  if (state.status !== 'ready') return <WorkspaceShell activeItem="Departments"><main className="departments-page departments-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main></WorkspaceShell>;
  const { metrics, meta } = state;
  return <WorkspaceShell schoolName={state.schoolName} activeItem="Departments"><main className="departments-page">
    <nav className="roles-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => router.push('/dashboard/workspace')}>{state.schoolName || 'School'}</button><span>→</span><strong>Departments</strong></nav>
    <header className="departments-header"><div><p className="adm002-eyebrow">{state.schoolName}</p><h1>Department Management</h1><p>Create, manage and organize school departments.</p></div><button type="button" className="roles-create" onClick={openCreate}>＋ Create Department</button></header>
    {state.message && <p className="adm002-notice" role="status">{state.message}</p>}
    <section className="departments-metrics" aria-label="Department statistics"><article><strong>{metrics.total_departments}</strong><span>Total departments</span></article><article><strong>{metrics.active_departments}</strong><span>Active departments</span></article><article><strong>{metrics.assigned_staff}</strong><span>Assigned staff</span></article><article><strong>{metrics.department_heads_supported ? metrics.department_heads ?? 0 : '—'}</strong><span>{metrics.department_heads_supported ? 'Department heads' : 'Department heads unavailable'}</span></article></section>
    <section className="departments-toolbar" aria-label="Department filters"><label>Search departments<input value={filters.search} onChange={(event) => changeFilter('search', event.target.value)} placeholder="Search by name, code or description…" /></label><label>Status<select value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label><label>Sort<select value={filters.sort} onChange={(event) => changeFilter('sort', event.target.value)}><option value="display_order">Display order</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option></select></label><button type="button" onClick={() => { const next = { ...filters, search: '', status: '', page: 1 }; setFilters(next); void load(next); }}>Reset</button></section>
    <section className="roles-card departments-card"><div className="roles-card-head"><h2>School departments</h2><span>{meta.total} results</span></div><div className="departments-table-head"><span>Department</span><span>Description</span><span>Department head</span><span>Staff</span><span>Status</span><span>Actions</span></div>{state.items.length ? <div className="departments-list">{state.items.map((department) => <article key={department.id}><div><button type="button" className="department-name-link" onClick={() => router.push("/dashboard/departments/" + department.id)}><strong>{department.name}</strong></button><small>{department.code} · {department.source === 'system' ? 'System department' : 'Custom department'}</small></div><p>{department.description || 'No description recorded.'}</p><span className="departments-head-value">{department.department_head?.name || 'Not supported'}</span><span>{department.assigned_staff_count ?? 0}</span><span className={`departments-status ${department.status}`}>{department.status}</span><details className="departments-action-menu"><summary aria-label={`Actions for ${department.name}`}>•••</summary><div><button type="button" onClick={() => openEdit(department)} disabled={!department.available_actions?.edit}>Edit</button>{department.status === 'active' ? <button type="button" onClick={() => void mutate(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(department.id)}/deactivate`, 'The department status could not be updated.')} disabled={busy || !department.available_actions?.deactivate}>Deactivate</button> : <button type="button" onClick={() => void mutate(`/schools/${encodeURIComponent(state.schoolId)}/departments/${encodeURIComponent(department.id)}/activate`, 'The department status could not be updated.')} disabled={busy || !department.available_actions?.activate}>Activate</button>}</div></details></article>)}</div> : <p className="roles-empty">{filters.search || filters.status ? 'No departments match these filters.' : 'No school departments have been added.'}</p>}<footer className="departments-pagination"><button type="button" disabled={meta.current_page <= 1} onClick={() => { const next = { ...filters, page: meta.current_page - 1 }; setFilters(next); void load(next); }}>Previous</button><span>Page {meta.current_page} of {meta.last_page}</span><button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => { const next = { ...filters, page: meta.current_page + 1 }; setFilters(next); void load(next); }}>Next</button></footer></section>
    <aside className="roles-card departments-available"><h2>Available system departments</h2><p>Add a standard department to this school.</p>{state.templates.length ? <ul>{state.templates.map((template) => <li key={template.id}><div><strong>{template.name}</strong><small>{template.code}</small></div><button type="button" onClick={() => void addTemplate(template)} disabled={busy}>Add</button></li>)}</ul> : <p className="roles-empty">All available system departments have been added.</p>}</aside>
    {modalOpen && <div className="departments-modal-backdrop" role="presentation"><section className="departments-modal" role="dialog" aria-modal="true" aria-labelledby="department-modal-title"><header><h2 id="department-modal-title">{editing ? 'Edit Department' : 'Create Department'}</h2><button type="button" onClick={closeModal} aria-label="Close">×</button></header><form onSubmit={submit}><label>Name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>Code<input required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label><label>Description<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label>Display order<input type="number" min="0" value={form.display_order} onChange={(event) => setForm({ ...form, display_order: event.target.value })} /></label><footer><button type="button" onClick={closeModal}>Cancel</button><button type="submit" className="roles-create" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create department'}</button></footer></form></section></div>}
  </main></WorkspaceShell>;
}
