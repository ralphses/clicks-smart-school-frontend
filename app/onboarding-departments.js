'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

export default function OnboardingDepartmentsScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', school: '', schoolId: '', selected: [], available: [], message: '' });
  const [selectedIds, setSelectedIds] = useState([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE' : 'NO_SCHOOL');
      const schoolId = context.data.school_id;
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/departments`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const data = (await response.json())?.data || {};
      const selected = Array.isArray(data.items) ? data.items.filter((item) => item.status === 'active') : [];
      const available = Array.isArray(data.system_templates) ? data.system_templates : [];
      setState({ status: 'ready', school: context.data.school_name || '', schoolId, selected, available, message: '' });
      setSelectedIds([]);
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: error.message === 'MULTIPLE' ? 'Choose a school before opening Department Setup.' : error.message === 'NO_SCHOOL' ? 'No active school is available.' : error.message === 'FORBIDDEN' ? 'You do not have permission to configure departments.' : 'We could not load the department catalogue.' }));
    }
  }

  useEffect(() => { void load(); }, []);

  const hasDepartments = state.selected.length > 0 || selectedIds.length > 0;
  const selectedAvailable = useMemo(() => state.available.filter((item) => selectedIds.includes(item.id)), [state.available, selectedIds]);

  async function save() {
    if (busy || !hasDepartments) return;
    if (selectedIds.length === 0) {
      router.push('/dashboard/setup');
      return;
    }
    setBusy(true);
    setState((current) => ({ ...current, message: '' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/onboarding/departments', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system_department_ids: selectedIds }) });
      if (!response.ok) throw new Error(response.status === 422 ? 'VALIDATION' : response.status === 403 ? 'FORBIDDEN' : 'SAVE');
      router.push('/dashboard/setup');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: error.message === 'VALIDATION' ? 'Choose at least one available system department.' : error.message === 'FORBIDDEN' ? 'You do not have permission to configure departments.' : 'We could not save your department selection. Try again.' }));
    } finally { setBusy(false); }
  }

  if (state.status === 'loading') return <WorkspaceShell activeItem="Setup Center"><main className="css-setup-center css-setup-center--state" aria-busy="true"><p>Loading department setup…</p></main></WorkspaceShell>;
  if (state.status === 'error') return <WorkspaceShell activeItem="Setup Center"><main className="css-setup-center css-setup-center--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main></WorkspaceShell>;

  return <WorkspaceShell schoolName={state.school} activeItem="Setup Center"><main className="css-setup-center" aria-labelledby="department-setup-title">
    <section className="css-setup-center__hero"><div><p className="css-setup-center__eyebrow">ONBOARDING PREREQUISITE</p><h1 id="department-setup-title">Choose your school departments</h1><p>Select the departments your school will use. You can manage custom departments later from the school workspace.</p></div></section>
    {state.message && <p className="css-setup-center__notice" role="alert">{state.message}</p>}
    <section className="css-setup-departments" aria-label="Department selection">
      <div className="css-setup-departments__panel"><div className="css-setup-departments__heading"><div><h2>Selected departments</h2><p>{state.selected.length + selectedAvailable.length} active department{state.selected.length + selectedAvailable.length === 1 ? '' : 's'}</p></div></div>{state.selected.length || selectedAvailable.length ? <ul>{state.selected.map((item) => <li key={item.id}><div><strong>{item.name}</strong><span>{item.code} · already added</span></div><span className="css-setup-departments__check" aria-label="Selected">✓</span></li>)}{selectedAvailable.map((item) => <li key={item.id}><div><strong>{item.name}</strong><span>{item.code} · ready to add</span></div><span className="css-setup-departments__check" aria-label="Selected">✓</span></li>)}</ul> : <p>No departments selected yet.</p>}</div>
      <div className="css-setup-departments__panel"><h2>Available system departments</h2><p>Choose one or more standard departments for this school.</p>{state.available.length ? <div className="css-setup-departments__options">{state.available.map((item) => <label key={item.id}><input type="checkbox" checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /><span><strong>{item.name}</strong><small>{item.code} · {item.description}</small></span></label>)}</div> : <p>All system departments have already been added.</p>}</div>
    </section>
    <footer className="css-setup-departments__actions"><button type="button" onClick={() => router.push('/dashboard/setup')}>Back to Setup Center</button><button type="button" className="css-setup-center__action" disabled={busy || !hasDepartments} onClick={() => void save()}>{busy ? 'Saving…' : 'Save & Continue →'}</button></footer>
  </main></WorkspaceShell>;
}
