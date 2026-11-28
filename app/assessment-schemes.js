'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const blankComponent = () => ({ name: '', category: 'ca', max_marks: 0, sequence: 1 });
const empty = { onboarding: { version: 1 }, source_revision: '', session: null, terms: [], offerings: [], schemes: [], draft: null };

function flattenDraft(draft) {
  return draft?.terms?.flatMap((term) => (term.schemes || []).map((scheme) => ({ ...scheme, term_id: term.term_id }))) || [];
}

function normalise(data) {
  const source = flattenDraft(data?.draft);
  const schemes = source.length ? source : (data?.offerings || []).filter((offering) => offering.scheme).map((offering) => ({ ...offering.scheme, term_id: offering.term_id }));
  return { ...empty, ...data, schemes };
}

function schemeKey(termId, offeringId) { return `${termId}:${offeringId}`; }

export default function AssessmentSchemes() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState({ status: 'loading', schoolName: '', userName: '', message: '', action: '' });
  const [data, setData] = useState(empty);
  const [termId, setTermId] = useState('');
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ tone: '', text: '' });

  async function load() {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const [meResponse, response] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest('/me/onboarding/assessment-schemes', token)]);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(payload?.error?.message || (response.status === 403 ? 'FORBIDDEN' : 'ASSESSMENTS_UNAVAILABLE')), { status: response.status });
      const next = normalise(payload.data);
      if (next.onboarding?.steps?.['subject-offerings'] !== 'VALID') {
        setState({ status: 'error', schoolName: context.data.school_name || '', userName: me.name || '', message: 'Complete Subject Offerings first.', action: '/dashboard/setup/offerings' });
        return;
      }
      const nextDrafts = {};
      next.schemes.forEach((scheme) => { nextDrafts[schemeKey(scheme.term_id, scheme.offering_id)] = scheme; });
      setData(next);
      setDrafts(nextDrafts);
      setTermId((current) => current || next.terms?.[0]?.id || '');
      setState({ status: 'ready', schoolName: context.data.school_name || '', userName: me.name || '', message: '', action: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState({ status: 'error', schoolName: '', userName: '', message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening CA & Exam Setup.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening CA & Exam Setup.' : error.message === 'FORBIDDEN' ? 'You do not have permission to manage assessment schemes.' : 'We could not load CA & Exam setup. Please try again.', action: '' });
    }
  }

  useEffect(() => { void load(); }, []);

  const offerings = useMemo(() => (data.offerings || []).filter((offering) => offering.term_id === termId), [data.offerings, termId]);
  const selected = offerings.find((offering) => offering.id === selectedOfferingId) || offerings[0];
  const current = selected ? drafts[schemeKey(selected.term_id, selected.id)] : null;

  function edit(offering) {
    setSelectedOfferingId(offering.id);
    const key = schemeKey(offering.term_id, offering.id);
    setDrafts((items) => ({ ...items, [key]: items[key] || { scheme_id: offering.scheme?.id || '', term_id: offering.term_id, offering_id: offering.id, name: '', total_marks: 100, components: [blankComponent(), { name: '', category: 'exam', max_marks: 0, sequence: 2 }] } }));
    setNotice({ tone: '', text: '' });
  }

  function updateCurrent(field, value) {
    if (!selected) return;
    const key = schemeKey(selected.term_id, selected.id);
    setDrafts((items) => ({ ...items, [key]: { ...(items[key] || current), [field]: field === 'total_marks' ? Number(value) : value } }));
  }

  function updateComponent(index, field, value) {
    if (!selected) return;
    const key = schemeKey(selected.term_id, selected.id);
    const components = [...(current?.components || [])];
    components[index] = { ...components[index], [field]: field === 'max_marks' || field === 'sequence' ? Number(value) : value };
    setDrafts((items) => ({ ...items, [key]: { ...items[key], components } }));
  }

  function addComponent() {
    if (!selected) return;
    const key = schemeKey(selected.term_id, selected.id);
    const components = [...(current?.components || []), { ...blankComponent(), sequence: (current?.components?.length || 0) + 1 }];
    setDrafts((items) => ({ ...items, [key]: { ...items[key], components } }));
  }

  function removeComponent(index) {
    if (!selected) return;
    const key = schemeKey(selected.term_id, selected.id);
    const components = (current?.components || []).filter((_, itemIndex) => itemIndex !== index).map((item, itemIndex) => ({ ...item, sequence: itemIndex + 1 }));
    setDrafts((items) => ({ ...items, [key]: { ...items[key], components } }));
  }

  function buildPayload() {
    return {
      version: Number(data.version || data.onboarding?.version || 1),
      source_revision: data.source_revision,
      session_id: data.session?.id,
      terms: (data.terms || []).map((term) => ({ term_id: term.id, schemes: (data.offerings || []).filter((offering) => offering.term_id === term.id).map((offering) => drafts[schemeKey(term.id, offering.id)]).filter(Boolean).map((scheme) => ({ scheme_id: scheme.scheme_id || undefined, offering_id: scheme.offering_id, name: scheme.name, total_marks: Number(scheme.total_marks), components: scheme.components.map((component) => ({ component_id: component.id || undefined, name: component.name, category: component.category, max_marks: Number(component.max_marks), sequence: Number(component.sequence) })) })) })),
    };
  }

  async function save(mode) {
    if (busy) return;
    const missing = (data.offerings || []).some((offering) => !drafts[schemeKey(offering.term_id, offering.id)]);
    if (mode === 'complete' && missing) { setNotice({ tone: 'error', text: 'Configure a valid assessment scheme for every active subject offering before continuing.' }); return; }
    setBusy(true); setNotice({ tone: '', text: '' });
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(mode === 'draft' ? '/me/onboarding/assessment-schemes/draft' : '/me/onboarding/assessment-schemes', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload()) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(payload?.error?.message || 'We could not save assessment schemes.'), { status: response.status });
      const next = normalise(payload.data);
      setData(next);
      if (mode === 'complete' && next.onboarding?.steps?.['assessment-schemes'] === 'VALID') { router.push('/dashboard/setup'); return; }
      setNotice({ tone: 'success', text: 'Assessment schemes saved as a draft.' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setNotice({ tone: 'error', text: error.status === 409 ? 'This setup changed elsewhere. Reload and try again.' : error.message || 'We could not save assessment schemes.' });
    } finally { setBusy(false); }
  }

  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} progressLabel="5" activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={() => setMenuOpen((open) => !open)}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-onb011-state" aria-busy="true"><p>Loading CA &amp; Exam setup…</p></main>);
  if (state.status === 'error') return shell(<main className="css-onb011-state" role="alert"><p>{state.message}</p>{state.action && <button type="button" onClick={() => router.push(state.action)}>Go to Subject Offerings</button>}<button type="button" onClick={() => { setState((currentState) => ({ ...currentState, status: 'loading' })); void load(); }}>Try again</button></main>);
  return shell(<main className="css-onb011-page" aria-labelledby="onb011-title"><div className="css-onb011-breadcrumb"><button type="button" onClick={() => router.push('/dashboard/setup')}>← Setup Center</button><span aria-hidden="true">›</span><strong>CA &amp; Exam Setup</strong></div><section className="css-onb011-card"><header className="css-onb011-heading"><div><h1 id="onb011-title">CA &amp; Exam Setup</h1><p>Configure how marks are grouped for every subject offering.</p></div><div className="css-onb011-step" aria-label="Setup step 5"><span>5</span><small>Assessment schemes</small></div></header>{notice.text && <div className={`css-onb011-message css-onb011-message--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</div>}<div className="css-onb011-toolbar"><label>Academic term<select value={termId} onChange={(event) => { setTermId(event.target.value); setSelectedOfferingId(''); }}>{data.terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label><span>{offerings.length} offering{offerings.length === 1 ? '' : 's'} in this term</span></div><div className="css-onb011-layout"><section className="css-onb011-list" aria-label="Subject offerings">{offerings.map((offering) => { const scheme = drafts[schemeKey(offering.term_id, offering.id)]; return <button type="button" key={offering.id} className={`css-onb011-offering ${selected?.id === offering.id ? 'is-selected' : ''}`} onClick={() => edit(offering)}><strong>{offering.subject.name}</strong><span>{offering.class_arm.name} · {offering.class_arm.level}</span><em>{scheme ? 'Configured' : 'Not configured'}</em></button>; })}</section><section className="css-onb011-editor" aria-live="polite">{selected && current ? <><h2>{selected.subject.name}</h2><p>{selected.class_arm.name} · {selected.class_arm.level}{selected.class_arm.section ? ` · ${selected.class_arm.section}` : ''}</p><label>Scheme name<input value={current.name} onChange={(event) => updateCurrent('name', event.target.value)} /></label><label>Total marks<input type="number" min="1" value={current.total_marks} onChange={(event) => updateCurrent('total_marks', event.target.value)} /></label><div className="css-onb011-components"><div><h3>Components</h3><button type="button" onClick={addComponent}>＋ Add component</button></div>{current.components.map((component, index) => <div className="css-onb011-component" key={`${index}-${component.id || 'draft'}`}><input aria-label={`Component ${index + 1} name`} placeholder="Component name" value={component.name} onChange={(event) => updateComponent(index, 'name', event.target.value)} /><select aria-label={`Component ${index + 1} category`} value={component.category} onChange={(event) => updateComponent(index, 'category', event.target.value)}><option value="ca">CA</option><option value="test">Test</option><option value="exam">Exam</option></select><input aria-label={`Component ${index + 1} maximum marks`} type="number" min="1" value={component.max_marks} onChange={(event) => updateComponent(index, 'max_marks', event.target.value)} /><button type="button" onClick={() => removeComponent(index)} disabled={current.components.length <= 1}>Remove</button></div>)}</div><p className={current.components.reduce((sum, component) => sum + Number(component.max_marks || 0), 0) === Number(current.total_marks) ? 'css-onb011-total is-valid' : 'css-onb011-total'}>Components total: {current.components.reduce((sum, component) => sum + Number(component.max_marks || 0), 0)} / {current.total_marks}</p></> : <div className="css-onb011-empty"><strong>Select an offering</strong><p>Choose a subject offering to configure its CA and exam components.</p></div>}</section></div><footer className="css-onb011-footer"><button type="button" onClick={() => void save('draft')} disabled={busy}>{busy ? 'Saving…' : 'Save as Draft'}</button><button type="button" className="css-onb011-primary" onClick={() => void save('complete')} disabled={busy}>{busy ? 'Saving…' : 'Save & Continue →'}</button></footer></section></main>);
}
