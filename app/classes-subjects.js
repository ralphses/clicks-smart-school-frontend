'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const emptyCatalogue = { levels: [], subjects: [], onboarding: { version: 1 }, revision: '' };

const SECTION_PRESETS = [
  { value: 'General', code: 'GEN' },
  { value: 'Science', code: 'SCI' },
  { value: 'Art', code: 'ART' },
  { value: 'Commercial', code: 'COM' },
  { value: 'Information Technology', code: 'IT' },
  { value: 'Others', code: '' },
];

function customSectionCode(value) {
  const letters = String(value || '').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
  return letters ? `O${letters}` : 'O';
}

function uuid() {
  return globalThis.crypto?.randomUUID?.() || `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function errorDetails(payload) {
  return payload?.error?.details && typeof payload.error.details === 'object' ? payload.error.details : {};
}

function normaliseCatalogue(data) {
  const source = data?.draft || { levels: data?.levels || [], subjects: data?.subjects || [] };
  const levels = (source.levels || []).map((level, levelIndex) => ({
    ...level,
    draft_key: level.draft_key || level.id || uuid(),
    sequence: Number(level.sequence) || levelIndex + 1,
    sections: (level.sections || []).map((section, sectionIndex) => ({
      ...section,
      draft_key: section.draft_key || section.id || uuid(),
      sequence: Number(section.sequence) || sectionIndex + 1,
      arms: (section.arms || []).map((arm) => ({ ...arm, draft_key: arm.draft_key || arm.id || uuid(), capacity: Number(arm.capacity) || 30 })),
    })),
  }));
  const subjects = (source.subjects || []).map((subject) => ({ ...subject, draft_key: subject.draft_key || subject.id || uuid() }));
  return { levels, subjects, onboarding: data?.onboarding || { version: 1 }, revision: data?.revision || '' };
}

function fieldError(details, field, fallback) {
  const value = details[field];
  return Array.isArray(value) ? value[0] : value || fallback;
}

function flattenArms(levels) {
  return levels.flatMap((level) => level.sections.flatMap((section) => section.arms.map((arm) => ({ ...arm, levelKey: level.draft_key, levelName: level.name, sectionKey: section.draft_key, sectionName: section.name }))));
}

function CatalogueModal({ subject, editing, classes, busy, error, onChange, onCancel, onSubmit }) {
  const firstField = useRef(null);
  const closeRef = useRef(null);
  useEffect(() => { firstField.current?.focus(); }, []);
  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape' && !busy) { onCancel(); return; }
      if (event.key !== 'Tab') return;
      const dialog = event.currentTarget;
      const focusable = dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])');
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    const dialog = closeRef.current?.closest('[role="dialog"]');
    dialog?.addEventListener('keydown', handleKey);
    return () => dialog?.removeEventListener('keydown', handleKey);
  }, [busy, onCancel]);
  return <div className="css-onb009-modal-backdrop"><section className="css-onb009-modal" role="dialog" aria-modal="true" aria-labelledby="onb009-subject-title" ref={closeRef}>
    <header className="css-onb009-modal__head"><div><span className="css-onb009-icon" aria-hidden="true">▣</span><h2 id="onb009-subject-title">{editing ? 'Edit Subject' : 'Add Subject'}</h2><p>Add a subject to the school catalogue.</p></div><button type="button" onClick={onCancel} disabled={busy} aria-label="Close subject dialog">×</button></header>
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <label>Subject name *<input ref={firstField} value={subject.name} onChange={(event) => onChange({ ...subject, name: event.target.value })} aria-required="true" /></label>
      <label>Subject code <input value={subject.code || ''} onChange={(event) => onChange({ ...subject, code: event.target.value })} placeholder="Optional" /></label>
      <label>Classification <input value={subject.classification || ''} onChange={(event) => onChange({ ...subject, classification: event.target.value })} placeholder="e.g. core" /></label>
      <div className="css-onb009-unavailable" role="note"><strong>Applicable classes</strong><p>Subject-to-class assignment is not exposed by the current onboarding API. It will remain available after an approved mapping contract is published.</p><span>{classes.length ? `${classes.length} classes available` : 'No classes available'}</span></div>
      {error && <p className="css-onb009-error" role="alert">{error}</p>}
      <div className="css-onb009-modal__actions"><button type="button" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="css-onb009-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save Changes' : 'Add Subject'}</button></div>
    </form>
  </section></div>;
}

export default function ClassesSubjects() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState({ status: 'loading', identity: { schoolName: '', userName: '' }, message: '', action: '' });
  const [catalogue, setCatalogue] = useState(emptyCatalogue);
  const [token, setToken] = useState('');
  const [tab, setTab] = useState('classes');
  const [search, setSearch] = useState('');
  const [classForm, setClassForm] = useState({ name: '', levelKey: '', sectionKey: '', code: '', capacity: '30', editingKey: '' });
  const [structureForm, setStructureForm] = useState({ levelName: '', levelCode: '', stage: '', sectionPreset: 'General', sectionName: 'General', sectionCode: 'GEN' });
  const [subjectModal, setSubjectModal] = useState(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ tone: '', text: '', action: '' });

  async function load() {
    try {
      const nextToken = await requireAccessToken();
      const context = await resolveSchoolContext(nextToken);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const meResponse = await authenticatedRequest('/auth/me', nextToken);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const response = await authenticatedRequest('/me/onboarding/catalogue', nextToken);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(response.status === 403 ? 'FORBIDDEN' : payload?.error?.message || 'CATALOGUE_UNAVAILABLE'), { details: errorDetails(payload) });
      setToken(nextToken);
      const nextCatalogue = normaliseCatalogue(payload.data);
      const sessionStatus = nextCatalogue.onboarding?.steps?.session;
      if (sessionStatus !== 'VALID' && sessionStatus !== 'IN_PROGRESS') {
        setState({ status: 'error', identity: { schoolName: context.data.school_name || '', userName: me.name || '' }, message: 'Complete Academic Session & Terms first.', action: '/dashboard/setup/session' });
        return;
      }
      setCatalogue(nextCatalogue);
      setState({ status: 'ready', identity: { schoolName: context.data.school_name || '', userName: me.name || '' }, message: '', action: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState({ status: 'error', identity: { schoolName: '', userName: '' }, message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening Classes & Subjects.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening Classes & Subjects.' : error.message === 'FORBIDDEN' ? 'You do not have permission to manage this school catalogue.' : 'We could not load classes and subjects. Please try again.', action: '' });
    }
  }

  useEffect(() => { void load(); }, []);

  const classes = useMemo(() => flattenArms(catalogue.levels), [catalogue.levels]);
  const filteredClasses = useMemo(() => classes.filter((item) => `${item.name} ${item.levelName} ${item.sectionName}`.toLowerCase().includes(search.toLowerCase())), [classes, search]);
  const filteredSubjects = useMemo(() => catalogue.subjects.filter((item) => `${item.name} ${item.code || ''} ${item.classification || ''}`.toLowerCase().includes(search.toLowerCase())), [catalogue.subjects, search]);

  function setMessageState(tone, text, action = '') { setMessage({ tone, text, action }); }

  function payload(sourceCatalogue = catalogue) {
    return {
      version: Number(sourceCatalogue.onboarding?.version) || 1,
      source_revision: sourceCatalogue.revision,
      levels: sourceCatalogue.levels.map((level) => ({ id: level.id, draft_key: level.draft_key, name: level.name, code: level.code || null, sequence: level.sequence, stage: level.stage || null, sections: level.sections.map((section) => ({ id: section.id, draft_key: section.draft_key, name: section.name, code: section.code || null, sequence: section.sequence, arms: section.arms.map((arm) => ({ id: arm.id, draft_key: arm.draft_key, name: arm.name, code: arm.code || null, capacity: Number(arm.capacity) || 30 })) })) })),
      subjects: sourceCatalogue.subjects.map((subject) => ({ id: subject.id, draft_key: subject.draft_key, name: subject.name, code: subject.code || null, classification: subject.classification || null })),
    };
  }

  async function persist(mode, nextCatalogue = catalogue) {
    const body = payload(nextCatalogue);
    const response = await authenticatedRequest(mode === 'draft' ? '/me/onboarding/catalogue/draft' : '/me/onboarding/catalogue', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result?.error?.message || 'We could not save the catalogue.'), { details: errorDetails(result), status: response.status });
    if (!result?.data) throw new Error('The catalogue response was incomplete.');
    setCatalogue(normaliseCatalogue(result.data));
    return result.data;
  }

  async function save(mode) {
    if (busy) return;
    if (mode === 'complete' && (!classes.some((item) => item.status !== 'inactive') || !catalogue.subjects.some((item) => item.status !== 'inactive'))) { setMessageState('error', 'Add at least one active class arm and one active subject before continuing.'); return; }
    setBusy(true); setMessageState('', '');
    try { const result = await persist(mode); const status = result?.onboarding?.steps?.['classes-subjects']; if (mode === 'complete' && status === 'VALID') { router.push('/dashboard/setup'); return; } setMessageState('success', 'Classes and subjects draft saved successfully.'); }
    catch (error) { if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; } if (error.status === 409 && /academic session/i.test(error.message || '')) { setMessageState('error', 'Complete Academic Session & Terms first.', '/dashboard/setup/session'); return; } setMessageState('error', error.message || 'We could not save the catalogue.'); }
    finally { setBusy(false); }
  }

  function editClass(item) { setTab('classes'); setClassForm({ name: item.name, levelKey: item.levelKey, sectionKey: item.sectionKey, code: item.code || '', capacity: String(item.capacity || 30), editingKey: item.draft_key }); }
  function classSubmit() {
    const name = classForm.name.trim();
    if (!name) { setMessageState('error', 'Enter a class name.'); return; }
    if (!classForm.levelKey || !classForm.sectionKey) { setMessageState('error', 'Select a class group or level.'); return; }
    const level = catalogue.levels.find((item) => item.draft_key === classForm.levelKey); const section = level?.sections.find((item) => item.draft_key === classForm.sectionKey);
    if (!level || !section) { setMessageState('error', 'Select a valid class group and section.'); return; }
    const nextLevels = catalogue.levels.map((item) => item.draft_key !== level.draft_key ? item : { ...item, sections: item.sections.map((entry) => entry.draft_key !== section.draft_key ? entry : { ...entry, arms: classForm.editingKey ? entry.arms.map((arm) => arm.draft_key === classForm.editingKey ? { ...arm, name, code: classForm.code.trim() || null, capacity: Number(classForm.capacity) || 30 } : arm) : [...entry.arms, { draft_key: uuid(), name, code: classForm.code.trim() || null, capacity: Number(classForm.capacity) || 30, status: 'active', student_count: 0 }] }) });
    setCatalogue((current) => ({ ...current, levels: nextLevels }));
    setClassForm({ name: '', levelKey: nextLevels[0]?.draft_key || '', sectionKey: nextLevels[0]?.sections[0]?.draft_key || '', code: '', capacity: '30', editingKey: '' });
    setMessageState('success', 'Class change is ready to save as a draft.');
  }

  async function subjectSubmit() {
    const subject = subjectModal?.subject;
    if (!subject?.name?.trim()) { setSubjectModal((current) => ({ ...current, error: 'Enter a subject name.' })); return; }
    const duplicate = catalogue.subjects.some((item) => item.draft_key !== subject.draft_key && item.name.trim().toLowerCase() === subject.name.trim().toLowerCase());
    if (duplicate) { setSubjectModal((current) => ({ ...current, error: 'Subject names must be unique.' })); return; }
    const next = { ...catalogue, subjects: subjectModal.editing ? catalogue.subjects.map((item) => item.draft_key === subject.draft_key ? { ...item, ...subject, name: subject.name.trim() } : item) : [...catalogue.subjects, { ...subject, draft_key: uuid(), name: subject.name.trim(), status: 'active' }] };
    setModalBusy(true);
    try { setCatalogue(next); await persist('draft', next); setSubjectModal(null); setMessageState('success', 'Subject saved to the school draft.'); }
    catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setSubjectModal((current) => ({ ...current, error: error.message || 'We could not save this subject.' })); }
    finally { setModalBusy(false); }
  }

  function initialiseClassForm() { const firstLevel = catalogue.levels[0]; setClassForm({ name: '', levelKey: firstLevel?.draft_key || '', sectionKey: firstLevel?.sections[0]?.draft_key || '', code: '', capacity: '30', editingKey: '' }); }

  function addDraftStructure() {
    const levelName = structureForm.levelName.trim();
    const sectionName = structureForm.sectionPreset === 'Others' ? structureForm.sectionName.trim() : structureForm.sectionPreset;
    const sectionCode = structureForm.sectionPreset === 'Others' ? customSectionCode(sectionName) : SECTION_PRESETS.find((preset) => preset.value === structureForm.sectionPreset)?.code;
    if (!levelName) { setMessageState('error', 'Enter an academic level name first.'); return; }
    if (!sectionName) { setMessageState('error', 'Enter a section name first.'); return; }
    if (structureForm.sectionPreset === 'Others' && !/[a-zA-Z]/.test(sectionName)) { setMessageState('error', 'Enter a custom section name using at least one letter.'); return; }
    if (catalogue.levels.some((level) => level.name.trim().toLowerCase() === levelName.toLowerCase())) { setMessageState('error', 'Academic level names must be unique.'); return; }
    if (catalogue.levels.length >= 100) { setMessageState('error', 'The catalogue supports up to 100 academic levels.'); return; }
    const levelKey = uuid();
    const sectionKey = uuid();
    const nextLevels = [...catalogue.levels, {
      draft_key: levelKey,
      name: levelName,
      code: structureForm.levelCode.trim() || null,
      stage: structureForm.stage.trim() || null,
      sequence: catalogue.levels.length + 1,
      status: 'active',
      sections: [{ draft_key: sectionKey, name: sectionName, code: sectionCode || null, sequence: 1, status: 'active', arms: [] }],
    }];
    const next = { ...catalogue, levels: nextLevels };
    setCatalogue(next);
    setClassForm((current) => ({ ...current, levelKey, sectionKey }));
    setStructureForm({ levelName: '', levelCode: '', stage: '', sectionPreset: 'General', sectionName: 'General', sectionCode: 'GEN' });
    setMessageState('success', 'Academic level and section added to the draft. Save as Draft to keep the changes.');
  }

  const shell = (children) => <WorkspaceShell schoolName={state.identity.schoolName} userName={state.identity.userName} progressLabel="3" activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={() => setMenuOpen((open) => !open)}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-onb009-state" aria-busy="true"><p>Loading classes and subjects…</p></main>);
  if (state.status === 'error') return shell(<main className="css-onb009-state" role="alert"><p>{state.message}</p>{state.action ? <button type="button" onClick={() => router.push(state.action)}>Go to Academic Session &amp; Terms</button> : null}<button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);
  return shell(<main className="css-onb009-page" aria-labelledby="onb009-title"><div className="css-onb009-breadcrumb"><button type="button" onClick={() => router.push('/dashboard/setup')}>← Setup Center</button><span aria-hidden="true">›</span><strong>Classes &amp; Subjects</strong></div><section className="css-onb009-card"><header className="css-onb009-heading"><div><h1 id="onb009-title">Classes &amp; Subjects</h1><p>Set up your school’s class structure and subjects.</p></div><div className="css-onb009-step" aria-label="Setup step 3 of 6"><span>3</span><small>Classes &amp; Subjects</small></div></header>{message.text && <div className={`css-onb009-message css-onb009-message--${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</div>}<div className="css-onb009-tabs" role="tablist" aria-label="Catalogue sections"><button type="button" role="tab" aria-selected={tab === 'classes'} className={tab === 'classes' ? 'is-active' : ''} onClick={() => { setTab('classes'); setSearch(''); }}>♧ Classes ({classes.length})</button><button type="button" role="tab" aria-selected={tab === 'subjects'} className={tab === 'subjects' ? 'is-active' : ''} onClick={() => { setTab('subjects'); setSearch(''); }}>▣ Subjects ({catalogue.subjects.length})</button></div>{tab === 'classes' ? <div className="css-onb009-content"><section className="css-onb009-panel css-onb009-add-panel"><h2>Add Class</h2><div className="css-onb009-structure"><h3>Add an academic level</h3><p>Create as many levels as your school needs. Each level starts with a section so you can select it immediately when adding a class.</p><div className="css-onb009-two"><label>Level name *<input value={structureForm.levelName} onChange={(event) => setStructureForm((current) => ({ ...current, levelName: event.target.value }))} placeholder="e.g. JSS 1" /></label><label>Level code<input value={structureForm.levelCode} onChange={(event) => setStructureForm((current) => ({ ...current, levelCode: event.target.value }))} placeholder="Optional" /></label></div><div className="css-onb009-two"><label>Section name *<select value={structureForm.sectionPreset} onChange={(event) => { const preset = event.target.value; const matched = SECTION_PRESETS.find((item) => item.value === preset); setStructureForm((current) => ({ ...current, sectionPreset: preset, sectionName: preset === "Others" ? "" : preset, sectionCode: matched?.code || "" })); }}><option value="">Select section type</option>{SECTION_PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.value}</option>)}</select></label><label>Section code<output className="css-onb009-readonly-code" aria-live="polite">{structureForm.sectionPreset === "Others" ? customSectionCode(structureForm.sectionName) : structureForm.sectionCode || "—"}</output></label></div>{structureForm.sectionPreset === "Others" && <label>Custom section name *<input value={structureForm.sectionName} onChange={(event) => setStructureForm((current) => ({ ...current, sectionName: event.target.value }))} placeholder="e.g. Vocational" /></label>}<button type="button" className="css-onb009-primary" onClick={addDraftStructure} disabled={busy || catalogue.levels.length >= 100}>＋ Add Level &amp; Section</button>{catalogue.levels.length >= 100 && <p className="css-onb009-hint">The catalogue supports up to 100 academic levels.</p>}{catalogue.levels.length > 0 && <ul className="css-onb009-structure-list" aria-label="Academic levels in this draft">{catalogue.levels.map((level) => <li key={level.draft_key}><strong>{level.name}</strong>{level.code ? <span>{level.code}</span> : null}<small>{level.sections.length} section{level.sections.length === 1 ? "" : "s"} · {level.sections.reduce((count, section) => count + section.arms.length, 0)} class{level.sections.reduce((count, section) => count + section.arms.length, 0) === 1 ? "" : "es"}</small></li>)}</ul>}</div><label>Class name *<input value={classForm.name} onChange={(event) => setClassForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. JSS 1A" /></label><label>Class group / level *<select value={classForm.levelKey} onChange={(event) => { const level = catalogue.levels.find((item) => item.draft_key === event.target.value); setClassForm((current) => ({ ...current, levelKey: event.target.value, sectionKey: level?.sections[0]?.draft_key || '' })); }}><option value="">Select level</option>{catalogue.levels.map((level) => <option key={level.draft_key} value={level.draft_key}>{level.name}</option>)}</select></label><label>Section *<select value={classForm.sectionKey} onChange={(event) => setClassForm((current) => ({ ...current, sectionKey: event.target.value }))}><option value="">Select section</option>{(catalogue.levels.find((item) => item.draft_key === classForm.levelKey)?.sections || []).map((section) => <option key={section.draft_key} value={section.draft_key}>{section.name}</option>)}</select></label><div className="css-onb009-two"><label>Code<input value={classForm.code} onChange={(event) => setClassForm((current) => ({ ...current, code: event.target.value }))} /></label><label>Capacity<input type="number" min="1" max="5000" value={classForm.capacity} onChange={(event) => setClassForm((current) => ({ ...current, capacity: event.target.value }))} /></label></div>{catalogue.levels.length === 0 && <p className="css-onb009-hint">Create a level and section above before adding a class.</p>}<button type="button" className="css-onb009-primary" onClick={classSubmit} disabled={busy || !catalogue.levels.length}>{classForm.editingKey ? 'Save Class Draft' : '＋ Add Class'}</button></section><section className="css-onb009-panel"><div className="css-onb009-panel__title"><div><h2>Classes ({classes.length})</h2><p>Classes are shown as backend levels, sections and arms.</p></div><input className="css-onb009-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search classes…" aria-label="Search classes" /></div>{filteredClasses.length ? <div className="css-onb009-table-wrap"><table><thead><tr><th>#</th><th>Class name</th><th>Level / group</th><th>Students</th><th>Actions</th></tr></thead><tbody>{filteredClasses.map((item, index) => <tr key={item.draft_key}><td>{index + 1}</td><td><strong>{item.name}</strong><small>{item.sectionName}</small></td><td>{item.levelName}</td><td>{item.student_count ?? 0}</td><td><div className="css-onb009-actions"><button type="button" onClick={() => editClass(item)} disabled={busy}>Edit</button><button type="button" disabled title="Deletion is not supported by the current onboarding contract">Delete</button></div></td></tr>)}</tbody></table></div> : <div className="css-onb009-empty"><strong>No classes found</strong><p>Add a class or adjust your search.</p></div>}</section></div> : <section className="css-onb009-panel css-onb009-subjects"><div className="css-onb009-panel__title"><div><h2>Subjects ({catalogue.subjects.length})</h2><p>Subjects are saved through the onboarding catalogue draft.</p></div><div className="css-onb009-panel__tools"><input className="css-onb009-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subjects…" aria-label="Search subjects" /><button type="button" className="css-onb009-primary" onClick={() => setSubjectModal({ editing: false, subject: { name: '', code: '', classification: '' }, error: '' })} disabled={busy}>＋ Add Subject</button></div></div>{filteredSubjects.length ? <div className="css-onb009-subject-grid">{filteredSubjects.map((subject) => <article key={subject.draft_key}><div><span className="css-onb009-subject-icon" aria-hidden="true">▣</span><div><h3>{subject.name}</h3><p>{subject.code || 'No code'}{subject.classification ? ` · ${subject.classification}` : ''}</p></div></div><div><span className={`css-onb009-status ${subject.status === 'active' ? 'is-active' : ''}`}>{subject.status || 'draft'}</span><button type="button" onClick={() => setSubjectModal({ editing: true, subject: { ...subject }, error: '' })} disabled={busy}>Edit</button><button type="button" disabled title="Deletion is not supported by the current onboarding contract">Delete</button></div></article>)}</div> : <div className="css-onb009-empty"><strong>No subjects found</strong><p>Add a subject to build the school catalogue.</p></div>}</section>}<footer className="css-onb009-footer"><button type="button" onClick={() => void save('draft')} disabled={busy}>{busy ? 'Saving…' : 'Save as Draft'}</button><button type="button" className="css-onb009-primary" onClick={() => void save('complete')} disabled={busy}>{busy ? 'Saving…' : 'Save & Continue →'}</button></footer></section>{subjectModal && <CatalogueModal subject={subjectModal.subject} editing={subjectModal.editing} classes={classes} busy={modalBusy} error={subjectModal.error} onChange={(subject) => setSubjectModal((current) => ({ ...current, subject }))} onCancel={() => { if (!modalBusy) setSubjectModal(null); }} onSubmit={() => void subjectSubmit()} />}</main>);
}
