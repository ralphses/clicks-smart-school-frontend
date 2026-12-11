'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const emptyTerm = () => ({ name: '', start_date: '', end_date: '' });

export default function AcademicSessionEditor({ sessionId = null }) {
  const router = useRouter();
  const edit = Boolean(sessionId);
  const [state, setState] = useState({ status: 'loading', schoolName: '', userName: '', capabilities: [], message: '' });
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ name: '', description: '', start_date: '', end_date: '', version: 1, terms: [emptyTerm()] });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const token = await requireAccessToken(); const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('Select a school before continuing.');
      const [meResponse, workspaceResponse] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/admin-workspace`, token)]);
      let next = { ...form };
      if (edit) {
        const response = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/academic-sessions/${encodeURIComponent(sessionId)}`, token);
        const termsResponse = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/academic-sessions/${encodeURIComponent(sessionId)}/terms`, token);
        if (!response.ok || !termsResponse.ok) throw new Error('Unable to load this session.');
        const session = (await response.json())?.data || {}; const terms = (await termsResponse.json())?.data?.items || [];
        next = { name: session.name || '', description: session.description || '', start_date: session.start_date || '', end_date: session.end_date || '', version: session.version || 1, terms: terms.map((term) => ({ id: term.id, name: term.name, start_date: term.start_date, end_date: term.end_date })) || [emptyTerm()] };
        if (!next.terms.length) next.terms = [emptyTerm()];
      }
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {}; const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
      setForm(next); setState({ status: 'ready', schoolName: context.data.school_name || '', userName: me.name || '', capabilities: workspace.access?.capabilities || [], message: '' });
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setState((current) => ({ ...current, status: 'error', message: error.message })); }
  }
  useEffect(() => { void load(); }, [sessionId]);
  const canManage = state.capabilities.some((capability) => (typeof capability === 'string' ? capability : capability.key) === 'academic.sessions.manage');
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const changeTerm = (index, key, value) => setForm((current) => ({ ...current, terms: current.terms.map((term, i) => i === index ? { ...term, [key]: value } : term) }));
  function validate({ includeTerms = true } = {}) {
    const next = {};
    if (!form.name.trim()) next.name = 'Session name is required.';
    if (!form.start_date || !form.end_date || form.end_date < form.start_date) next.dates = 'Enter a valid session date range.';
    if (includeTerms) {
      if (form.terms.length < 1 || form.terms.length > 4) next.terms = 'Add between 1 and 4 terms.';
      const names = new Set();
      form.terms.forEach((term, index) => { const name = term.name.trim().toLowerCase(); if (!name || names.has(name)) next.terms = 'Term names must be unique and non-empty.'; names.add(name); if (!term.start_date || !term.end_date || term.end_date < term.start_date || term.start_date < form.start_date || term.end_date > form.end_date) next[`term_${index}`] = 'Term dates must remain within the session.'; });
    }
    setErrors(next); return Object.keys(next).length === 0;
  }
  async function save() {
    if (!validate() || saving) return; setSaving(true); setErrors({});
    try {
      const token = await requireAccessToken(); const context = await resolveSchoolContext(token); if (context.kind !== 'selected') return;
      const base = `/schools/${encodeURIComponent(context.data.school_id)}/academic-sessions`; const path = edit ? `${base}/${encodeURIComponent(sessionId)}/calendar` : `${base}/calendar`;
      const response = await authenticatedRequest(path, token, { method: edit ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.name.trim(), description: form.description.trim() || null, start_date: form.start_date, end_date: form.end_date, ...(edit ? { expected_version: form.version } : {}), terms: form.terms.map((term) => ({ ...(term.id ? { id: term.id } : {}), name: term.name.trim(), start_date: term.start_date, end_date: term.end_date })) }) });
      const payload = await response.json().catch(() => ({})); if (response.status === 409) { setErrors({ form: 'This session changed elsewhere. Reload before saving.' }); return; } if (!response.ok) { setErrors({ form: payload?.error?.message || 'Unable to save this session.' }); return; } router.push('/dashboard/academic/sessions');
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setErrors({ form: 'Network error. Your entries were preserved.' }); } finally { setSaving(false); }
  }
  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={state.capabilities}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-academic-session-editor css-academic-sessions--state"><p>Loading session editor…</p></main>);
  if (state.status === 'error') return shell(<main className="css-academic-session-editor css-academic-sessions--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);
  if (!canManage) return shell(<main className="css-academic-session-editor css-academic-sessions--state"><p>You do not have permission to manage academic sessions.</p></main>);
  return shell(<main className="css-academic-session-editor"><div className="css-academic-sessions__breadcrumb"><Link href="/dashboard/academic">{state.schoolName || 'School'}</Link><span aria-hidden="true">→</span><Link href="/dashboard/academic/sessions">Academic Sessions</Link><span aria-hidden="true">→</span><strong>{edit ? 'Edit Session' : 'Create Session'}</strong></div><header><h1>{edit ? 'Edit Academic Session' : 'Create Academic Session'}</h1><p>{edit ? 'Update the session calendar and terms.' : 'Set up an academic session and its terms.'}</p></header><nav className="css-academic-session-editor__steps" aria-label="Session setup steps">{['Session Details', 'Add Terms', 'Review & Save'].map((label, index) => <button type="button" className={step === index + 1 ? 'is-active' : ''} onClick={() => step > index + 1 && setStep(index + 1)} key={label}><span>{index + 1}</span>{label}</button>)}</nav><section className="css-academic-session-editor__card">{step === 1 && <div className="css-academic-session-editor__fields"><label>Session name<input value={form.name} onChange={(event) => change('name', event.target.value)} maxLength={120} />{errors.name && <small>{errors.name}</small>}</label><label>Description<textarea value={form.description} onChange={(event) => change('description', event.target.value)} maxLength={250} /><small>{form.description.length}/250</small></label><div className="css-academic-session-editor__grid"><label>Start date<input type="date" value={form.start_date} onChange={(event) => change('start_date', event.target.value)} /></label><label>End date<input type="date" value={form.end_date} onChange={(event) => change('end_date', event.target.value)} /></label></div>{errors.dates && <p className="css-academic-session-editor__error">{errors.dates}</p>}</div>}{step === 2 && <div><div className="css-academic-session-editor__terms-head"><h2>Academic terms</h2><button type="button" onClick={() => setForm((current) => ({ ...current, terms: [...current.terms, emptyTerm()] }))} disabled={form.terms.length >= 4}>＋ Add term</button></div>{form.terms.map((term, index) => <div className="css-academic-session-editor__term" key={term.id || index}><strong>Term {index + 1}</strong><label>Name<input value={term.name} onChange={(event) => changeTerm(index, 'name', event.target.value)} /></label><label>Start<input type="date" value={term.start_date} onChange={(event) => changeTerm(index, 'start_date', event.target.value)} /></label><label>End<input type="date" value={term.end_date} onChange={(event) => changeTerm(index, 'end_date', event.target.value)} /></label><button type="button" onClick={() => setForm((current) => ({ ...current, terms: current.terms.filter((_, i) => i !== index) }))} disabled={form.terms.length <= 1}>Remove</button>{errors[`term_${index}`] && <small>{errors[`term_${index}`]}</small>}</div>)}{errors.terms && <p className="css-academic-session-editor__error">{errors.terms}</p>}</div>}{step === 3 && <div className="css-academic-session-editor__review"><h2>Review {edit ? 'changes' : 'session'}</h2><p><strong>{form.name || 'Unnamed session'}</strong></p><p>{form.description || 'No description provided'}</p><p>{form.start_date || '—'} – {form.end_date || '—'}</p>{form.terms.map((term, index) => <p key={term.id || index}><strong>{index + 1}. {term.name || 'Unnamed term'}</strong> · {term.start_date || '—'} – {term.end_date || '—'}</p>)}{errors.form && <p className="css-academic-session-editor__error">{errors.form}</p>}</div>}<footer><Link href="/dashboard/academic/sessions">Cancel</Link>{step > 1 && <button type="button" onClick={() => setStep(step - 1)}>Previous</button>}{step < 3 ? <button type="button" onClick={() => { if (!validate({ includeTerms: step === 2 })) return; setStep(step + 1); }}>Next</button> : <button type="button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : edit ? 'Save Changes' : 'Create Session'}</button>}</footer></section></main>);
}
