'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const blankSession = { name: '', start_date: '', end_date: '', status: 'draft', id: '', revision: '', terms: [] };

function errorDetails(payload) {
  const details = payload?.error?.details;
  return details && typeof details === 'object' ? details : {};
}

function validateCalendar(session, terms, complete) {
  const errors = {};
  if (complete && !session.name.trim()) errors.name = 'Enter an academic session name.';
  if (complete && !/^\d{4}-\d{2}-\d{2}$/.test(session.start_date)) errors.start_date = 'Choose a valid session start date.';
  if (complete && !/^\d{4}-\d{2}-\d{2}$/.test(session.end_date)) errors.end_date = 'Choose a valid session end date.';
  if (session.start_date && session.end_date && session.start_date > session.end_date) errors.end_date = 'The session end date must be on or after the start date.';
  if (complete && (!terms.length || terms.length > 4)) errors.terms = 'Add between one and four complete terms.';
  const names = new Set();
  const ranges = [];
  terms.forEach((term, index) => {
    if (complete && !term.name.trim()) errors[`terms.${index}.name`] = 'Enter a term name.';
    const start = term.start_date || '';
    const end = term.end_date || '';
    if (complete && !/^\d{4}-\d{2}-\d{2}$/.test(start)) errors[`terms.${index}.start_date`] = 'Choose a valid start date.';
    if (complete && !/^\d{4}-\d{2}-\d{2}$/.test(end)) errors[`terms.${index}.end_date`] = 'Choose a valid end date.';
    const key = term.name.trim().toLowerCase();
    if (key && names.has(key)) errors[`terms.${index}.name`] = 'Term names must be unique.';
    if (key) names.add(key);
    if (start && end && start > end) errors[`terms.${index}.end_date`] = 'End date must be on or after start date.';
    if (session.start_date && start && start < session.start_date) errors[`terms.${index}.start_date`] = 'Term dates must stay inside the session.';
    if (session.end_date && end && end > session.end_date) errors[`terms.${index}.end_date`] = 'Term dates must stay inside the session.';
    ranges.forEach((range) => { if (start && end && start <= range.end && end >= range.start) errors[`terms.${index}.start_date`] = 'Term dates must not overlap.'; });
    if (start && end) ranges.push({ start, end });
  });
  return errors;
}

function Dialog({ term, mode, onChange, onCancel, onSubmit, busy, errors }) {
  const firstField = useRef(null);
  useEffect(() => { firstField.current?.focus(); }, []);
  useEffect(() => {
    function escape(event) { if (event.key === 'Escape' && !busy) onCancel(); }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [busy, onCancel]);
  return <div className="css-session-dialog-backdrop"><section className="css-session-dialog" role="dialog" aria-modal="true" aria-labelledby="session-term-dialog-title"><div className="css-session-dialog__head"><div><span className="css-session-dialog__icon" aria-hidden="true">＋</span><h2 id="session-term-dialog-title">{mode === 'edit' ? 'Edit term' : 'Add term'}</h2><p>Set the term name and calendar dates.</p></div><button type="button" aria-label="Close dialog" onClick={onCancel} disabled={busy}>×</button></div><form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}><label>Term name<input ref={firstField} value={term.name} onChange={(event) => onChange({ ...term, name: event.target.value })} aria-invalid={Boolean(errors.name)} /></label>{errors.name && <small className="css-session-error">{errors.name}</small>}<div className="css-session-dialog__dates"><label>Start date<input type="date" value={term.start_date} onChange={(event) => onChange({ ...term, start_date: event.target.value })} aria-invalid={Boolean(errors.start_date)} /></label><label>End date<input type="date" value={term.end_date} onChange={(event) => onChange({ ...term, end_date: event.target.value })} aria-invalid={Boolean(errors.end_date)} /></label></div>{(errors.start_date || errors.end_date) && <small className="css-session-error">{errors.start_date || errors.end_date}</small>}{errors.form && <p className="css-session-dialog__alert" role="alert">{errors.form}</p>}<div className="css-session-dialog__actions"><button type="button" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="css-session-primary" disabled={busy}>{busy ? 'Saving…' : mode === 'edit' ? 'Save Changes' : 'Add Term'}</button></div></form></section></div>;
}

export default function AcademicSession() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState({ status: 'loading', context: null, identity: { schoolName: '', userName: '' }, message: '' });
  const [token, setToken] = useState('');
  const [version, setVersion] = useState(1);
  const [session, setSession] = useState(blankSession);
  const [sessionMeta, setSessionMeta] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogErrors, setDialogErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState('success');

  async function load() {
    try {
      const nextToken = await requireAccessToken();
      const context = await resolveSchoolContext(nextToken);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const meResponse = await authenticatedRequest('/auth/me', nextToken);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const response = await authenticatedRequest('/me/onboarding/session', nextToken);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'SESSION_UNAVAILABLE');
      const data = (await response.json())?.data || {};
      const draft = data.draft;
      const selected = (data.sessions || []).find((item) => item.id === data.selected_session_id) || (data.sessions || [])[0] || null;
      const source = draft ? { ...blankSession, ...draft, terms: draft.terms || [] } : selected ? { ...selected, terms: selected.terms || [] } : blankSession;
      setToken(nextToken); setVersion(Number(data.onboarding?.version) || 1); setSession(source); setSessionMeta(selected); setState({ status: 'ready', context: context.data, identity: { schoolName: context.data.school_name || data.onboarding?.school?.name || '', userName: me.name || '' }, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState({ status: 'error', context: null, identity: { schoolName: '', userName: '' }, message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening academic setup.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening academic setup.' : error.message === 'FORBIDDEN' ? 'You do not have permission to manage academic setup.' : 'We could not load academic session details. Please try again.' });
    }
  }

  useEffect(() => { load(); }, []);

  function updateSession(field, value) { setSession((current) => ({ ...current, [field]: value })); }
  function payloadFor(nextSession = session, nextTerms = session.terms) { return { version, ...(nextSession.id ? { session_id: nextSession.id, source_revision: nextSession.revision } : {}), name: nextSession.name, start_date: nextSession.start_date, end_date: nextSession.end_date, ...(nextTerms.length ? { term_count: nextTerms.length, terms: nextTerms.map((term) => ({ ...(term.id ? { id: term.id } : {}), name: term.name, start_date: term.start_date, end_date: term.end_date })) } : {}) }; }

  async function persistDraft(nextSession, nextTerms) {
    const response = await authenticatedRequest('/me/onboarding/session/draft', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payloadFor(nextSession, nextTerms)) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { const details = errorDetails(payload); throw Object.assign(new Error(payload?.error?.message || 'We could not save the academic draft.'), { details }); }
    if (payload?.data?.onboarding?.version) setVersion(payload.data.onboarding.version);
  }

  async function saveTerm() {
    const errors = validateCalendar(session, [dialog.term], true);
    const termErrors = { name: errors['terms.0.name'], start_date: errors['terms.0.start_date'], end_date: errors['terms.0.end_date'] };
    if (Object.values(termErrors).some(Boolean)) { setDialogErrors(termErrors); return; }
    const nextTerms = dialog.mode === 'edit' ? session.terms.map((term) => term.id === dialog.term.id ? { ...dialog.term } : term) : [...session.terms, { ...dialog.term, sequence: session.terms.length + 1, status: 'draft' }];
    setDialogBusy(true); setDialogErrors({});
    try { await persistDraft(session, nextTerms); setSession((current) => ({ ...current, terms: nextTerms })); setDialog(null); }
    catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setDialogErrors({ form: error.message }); }
    finally { setDialogBusy(false); }
  }

  async function removeTerm(termId, index) {
    if (busy || sessionMeta?.status === 'active') return;
    const nextTerms = session.terms.filter((term, termIndex) => (term.id ? term.id !== termId : termIndex !== index));
    setBusy(true); setMessage('');
    try {
      await persistDraft(session, nextTerms);
      setSession((current) => ({ ...current, terms: nextTerms }));
      setMessageTone('success');
      setMessage('Term removed from the draft.');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setMessageTone('error');
      setMessage(error.message || 'We could not remove this term.');
    } finally { setBusy(false); }
  }

  async function save(mode) {
    if (busy) return;
    const errors = validateCalendar(session, session.terms, mode === 'complete');
    if (Object.keys(errors).length) { setMessageTone('error'); setMessage(Object.values(errors)[0]); return; }
    setBusy(true); setMessage('');
    try {
      const activeExisting = mode === 'complete' && sessionMeta?.status === 'active' && session.id;
      const payload = activeExisting ? { version, session_id: session.id, source_revision: session.revision, accept_existing: true } : payloadFor();
      const response = await authenticatedRequest(mode === 'draft' ? '/me/onboarding/session/draft' : '/me/onboarding/session', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { const details = errorDetails(body); throw Object.assign(new Error(body?.error?.message || 'We could not save the academic setup.'), { details }); }
      if (body?.data?.onboarding?.version) setVersion(body.data.onboarding.version);
      if (mode === 'complete') { router.push('/dashboard/setup'); return; }
      setMessageTone('success'); setMessage('Academic session draft saved successfully.');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setMessageTone('error'); setMessage(error.message || 'We could not save the academic setup.');
    } finally { setBusy(false); }
  }

  const toggleMenu = () => setMenuOpen((open) => !open);
  const shell = (children) => <WorkspaceShell schoolName={state.identity.schoolName} userName={state.identity.userName} progressLabel="2" activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={toggleMenu}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-session-state" aria-busy="true"><p>Loading academic session details…</p></main>);
  if (state.status === 'error') return shell(<main className="css-session-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);
  const activeExisting = sessionMeta?.status === 'active';
  return shell(<main className="css-session-page" aria-labelledby="session-title"><div className="css-session-breadcrumb"><button type="button" onClick={() => router.push('/dashboard/setup')}>← Setup Center</button><span aria-hidden="true">›</span><strong>Academic Session &amp; Terms</strong></div><section className="css-session-card"><header className="css-session-heading"><div><h1 id="session-title">Academic Session &amp; Terms</h1><p>Set up your school calendar and term dates.</p></div><div className="css-session-step" aria-label="Setup step 2 of 6"><span>2</span><small>Academic setup</small></div></header>{message && <div className={`css-session-message css-session-message--${messageTone}`} role={messageTone === 'error' ? 'alert' : 'status'}>{message}</div>}<div className="css-session-layout"><section className="css-session-panel" aria-labelledby="session-details-title"><h2 id="session-details-title">Session details</h2><label>Academic session name<input value={session.name} onChange={(event) => updateSession('name', event.target.value)} disabled={activeExisting || busy} placeholder="e.g. 2026/2027" /></label><div className="css-session-two"><label>Start date<input type="date" value={session.start_date} onChange={(event) => updateSession('start_date', event.target.value)} disabled={activeExisting || busy} /></label><label>End date<input type="date" value={session.end_date} onChange={(event) => updateSession('end_date', event.target.value)} disabled={activeExisting || busy} /></label></div><div className="css-session-status"><span>Status</span><strong>{session.status || 'draft'}</strong><small>Academic status is controlled by the backend.</small></div></section><section className="css-session-panel" aria-labelledby="terms-title"><div className="css-session-panel__title"><div><h2 id="terms-title">Terms</h2><p>{session.terms.length} of 4 terms configured</p></div><button type="button" className="css-session-add" onClick={() => { setDialogErrors({}); setDialog({ mode: 'create', term: { name: '', start_date: session.start_date || '', end_date: session.end_date || '' } }); }} disabled={activeExisting || busy || session.terms.length >= 4}>＋ Add Term</button></div>{session.terms.length ? <div className="css-session-terms">{session.terms.map((term, index) => <article key={term.id || `${term.name}-${index}`}><div><span className="css-session-term-number">{index + 1}</span><div><h3>{term.name || 'Untitled term'}</h3><p>{term.start_date || 'Start date'} – {term.end_date || 'End date'}</p></div></div><div className="css-session-term-meta"><span>{term.status || 'draft'}</span><button type="button" onClick={() => { setDialogErrors({}); setDialog({ mode: 'edit', term }); }} disabled={activeExisting || busy}>Edit</button><button type="button" className="css-session-remove" onClick={() => void removeTerm(term.id, index)} disabled={activeExisting || busy}>Remove</button></div></article>)}</div> : <div className="css-session-empty"><strong>No terms added yet</strong><p>Add the first term to continue setup.</p></div>}</section></div><footer className="css-session-actions"><button type="button" onClick={() => void save('draft')} disabled={busy}>{busy ? 'Saving…' : 'Save as Draft'}</button><button type="button" className="css-session-primary" onClick={() => void save('complete')} disabled={busy}>{busy ? 'Saving…' : 'Save & Continue →'}</button></footer></section>{dialog && <Dialog term={dialog.term} mode={dialog.mode} onChange={(term) => setDialog((current) => ({ ...current, term }))} onCancel={() => { if (!dialogBusy) setDialog(null); }} onSubmit={() => void saveTerm()} busy={dialogBusy} errors={dialogErrors} />}</main>);
}
