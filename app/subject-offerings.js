'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const PAGE_SIZE = 10;
const empty = { onboarding: { version: 1 }, source_revision: '', session: null, terms: [], class_arms: [], subjects: [], offerings: [], draft: null };

function normalise(payload) {
  const persisted = payload?.offerings || [];
  const draft = payload?.draft;
  const rows = draft?.terms?.flatMap((term) => (term.offerings || []).map((item) => ({ ...item, term_id: term.term_id }))) || persisted;
  const statusById = Object.fromEntries(persisted.map((item) => [item.id, item.status]).filter(([id]) => id));
  return { ...empty, ...payload, rows: rows.map((item) => ({ ...item, offering_id: item.offering_id || item.id || '', status: item.status || statusById[item.offering_id || item.id] || '', is_unsaved: !(item.offering_id || item.id) })) };
}

function Icon({ children }) { return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{children}</svg>; }
function SchoolIcon() { return <Icon><path d="M3 10.5 12 4l9 6.5M5 10v9h14v-9M9 19v-5h6v5M8 10h.01M12 10h.01M16 10h.01" /></Icon>; }
function SearchIcon() { return <Icon><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4.5 4.5" /></Icon>; }
function ArrowIcon() { return <Icon><path d="M5 12h13M13 6l6 6-6 6" /></Icon>; }

export default function SubjectOfferings() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState({ status: 'loading', schoolName: '', userName: '', message: '', action: '' });
  const [data, setData] = useState(empty);
  const [sessionId, setSessionId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({ class_arm_id: '', subject_id: '' });
  const [editingId, setEditingId] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ tone: '', text: '', action: '' });

  async function load() {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const meResponse = await authenticatedRequest('/auth/me', token);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const response = await authenticatedRequest('/me/onboarding/offerings', token);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(payload?.error?.message || (response.status === 403 ? 'FORBIDDEN' : 'OFFERINGS_UNAVAILABLE')), { status: response.status });
      const next = normalise(payload.data);
      if (next.onboarding?.steps?.['classes-subjects'] !== 'VALID') { setState({ status: 'error', schoolName: context.data.school_name || '', userName: me.name || '', message: 'Complete Classes & Subjects first.', action: '/dashboard/setup/classes' }); return; }
      setData(next); setSessionId(next.session?.id || ''); setTermId(next.terms?.[0]?.id || ''); setForm({ class_arm_id: '', subject_id: '' }); setEditingId(''); setQuery(''); setPage(1);
      setState({ status: 'ready', schoolName: context.data.school_name || '', userName: me.name || '', message: '', action: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState({ status: 'error', schoolName: '', userName: '', message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening Subject Offerings.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening Subject Offerings.' : error.message === 'FORBIDDEN' ? 'You do not have permission to manage subject offerings.' : 'We could not load subject offerings. Please try again.', action: '' });
    }
  }
  useEffect(() => { void load(); }, []);

  const selectedSession = data.session;
  const terms = data.terms || [];
  const armMap = useMemo(() => Object.fromEntries((data.class_arms || []).map((item) => [item.id, item])), [data.class_arms]);
  const subjectMap = useMemo(() => Object.fromEntries((data.subjects || []).map((item) => [item.id, item])), [data.subjects]);
  const termRows = useMemo(() => (data.rows || []).filter((item) => item.term_id === termId), [data.rows, termId]);
  const filteredRows = useMemo(() => { const needle = query.trim().toLowerCase(); if (!needle) return termRows; return termRows.filter((row) => `${subjectMap[row.subject_id]?.name || ''} ${subjectMap[row.subject_id]?.code || ''} ${armMap[row.class_arm_id]?.name || ''} ${row.status || 'unsaved'}`.toLowerCase().includes(needle)); }, [armMap, query, subjectMap, termRows]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const visibleRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedTerm = terms.find((term) => term.id === termId);

  function buildPayload(rows = data.rows || []) { return { version: Number(data.version || data.onboarding?.version || 1), source_revision: data.source_revision, session_id: sessionId || selectedSession?.id, terms: terms.map((term) => ({ term_id: term.id, offerings: rows.filter((item) => item.term_id === term.id).map((item) => ({ offering_id: item.offering_id || undefined, class_arm_id: item.class_arm_id, subject_id: item.subject_id, display_order: item.display_order || undefined })) })) }; }
  function showNotice(tone, text, action = '') { setNotice({ tone, text, action }); }
  function addOffering() {
    if (!termId || !form.class_arm_id || !form.subject_id) { showNotice('error', 'Select a term, class arm and subject first.'); return; }
    if (termRows.some((row) => row.class_arm_id === form.class_arm_id && row.subject_id === form.subject_id && row.offering_id !== editingId)) { showNotice('error', 'That subject is already offered for this class arm and term.'); return; }
    const wasEditing = Boolean(editingId);
    setData((current) => ({ ...current, rows: editingId ? current.rows.map((row) => row.offering_id === editingId ? { ...row, ...form, term_id: termId } : row) : [...current.rows, { ...form, term_id: termId, offering_id: '', status: '', is_unsaved: true }] }));
    setForm({ class_arm_id: '', subject_id: '' }); setEditingId(''); showNotice('success', `${wasEditing ? 'Offering updated' : 'Offering added'} in the local draft. Save as Draft to persist it.`);
  }
  async function save(mode) {
    if (busy) return;
    if (mode === 'complete' && !(data.rows || []).length) { showNotice('error', 'Add at least one subject offering before continuing.'); return; }
    setBusy(true); setNotice({ tone: '', text: '', action: '' });
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(mode === 'draft' ? '/me/onboarding/offerings/draft' : '/me/onboarding/offerings', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload()) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(payload?.error?.message || 'We could not save subject offerings.'), { status: response.status });
      const next = normalise(payload.data); setData(next); setSessionId(next.session?.id || ''); setTermId(next.terms?.find((term) => term.id === termId)?.id || next.terms?.[0]?.id || ''); setPage(1);
      if (mode === 'complete' && next.onboarding?.steps?.['subject-offerings'] === 'VALID') { router.push('/dashboard/setup'); return; }
      showNotice('success', 'Subject offerings saved as a draft.');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      if (error.status === 409 && /session|classes/i.test(error.message || '')) { showNotice('error', 'Complete the earlier setup steps first.', '/dashboard/setup'); return; }
      showNotice('error', error.message || 'We could not save subject offerings.');
    } finally { setBusy(false); }
  }

  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} progressLabel="4" activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={() => setMenuOpen((open) => !open)}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-onb010-state" aria-busy="true"><p>Loading subject offerings…</p></main>);
  if (state.status === 'error') return shell(<main className="css-onb010-state" role="alert"><p>{state.message}</p>{state.action && <button type="button" onClick={() => router.push(state.action)}>Go to Classes &amp; Subjects</button>}<button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);
  return shell(<main className="css-onb010-page" aria-labelledby="onb010-title"><div className="css-onb010-breadcrumb"><button type="button" onClick={() => router.push('/dashboard/setup')}>← Setup Center</button><span aria-hidden="true">›</span><strong>Subject Offerings</strong></div><section className="css-onb010-card"><header className="css-onb010-heading"><div className="css-onb010-heading__main"><span className="css-onb010-heading__icon"><SchoolIcon /></span><div><h1 id="onb010-title">Subject Offerings</h1><p>Configure the subjects offered by each class arm.</p></div></div><div className="css-onb010-step"><strong>{termRows.length}</strong><small>Configured offerings</small></div></header>{notice.text && <div className={`css-onb010-message css-onb010-message--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}{notice.action && <button type="button" onClick={() => router.push(notice.action)}>Go to Setup Center</button>}</div>}<section className="css-onb010-selector" aria-label="Offering scope"><label><span>Academic session</span><select value={selectedSession?.id || ''} disabled><option value={selectedSession?.id || ''}>{selectedSession?.name || 'No session selected'}</option></select></label><label><span>Academic term</span><select value={termId} onChange={(event) => { setTermId(event.target.value); setPage(1); setQuery(''); setEditingId(''); }} disabled={busy || !selectedSession}><option value="">Select a term</option>{terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label><div className="css-onb010-selection"><small>Current selection</small><strong>{selectedSession?.name || 'No session'} · {selectedTerm?.name || 'Select a term'}</strong><span>{termRows.length} offering{termRows.length === 1 ? '' : 's'} in this term</span></div></section><div className="css-onb010-workspace"><section className="css-onb010-panel css-onb010-panel--add"><div className="css-onb010-panel__eyebrow">ADD OFFERING</div><h2>{editingId ? 'Edit offering' : 'Add subject offering'}</h2><p>Pair an active subject with an active class arm.</p><label><span>Class arm</span><select value={form.class_arm_id} onChange={(event) => setForm((current) => ({ ...current, class_arm_id: event.target.value }))}><option value="">Select class arm</option>{data.class_arms.map((arm) => <option key={arm.id} value={arm.id}>{arm.name}{arm.level ? ` · ${arm.level}` : ''}{arm.section ? ` · ${arm.section}` : ''}</option>)}</select></label><label><span>Subject</span><select value={form.subject_id} onChange={(event) => setForm((current) => ({ ...current, subject_id: event.target.value }))}><option value="">Select subject</option>{data.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}{subject.code ? ` · ${subject.code}` : ''}</option>)}</select></label><button type="button" className="css-onb010-primary" onClick={addOffering} disabled={busy}>{editingId ? 'Update offering' : 'Add offering'} <ArrowIcon /></button>{editingId && <button type="button" className="css-onb010-secondary" onClick={() => { setEditingId(''); setForm({ class_arm_id: '', subject_id: '' }); }}>Cancel edit</button>}</section><section className="css-onb010-panel css-onb010-panel--list"><div className="css-onb010-panel__title"><div><div className="css-onb010-panel__eyebrow">CONFIGURED OFFERINGS</div><h2>{selectedTerm?.name || 'Select a term'}</h2></div><label className="css-onb010-search"><SearchIcon /><span className="sr-only">Search offerings</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search offerings" /></label></div>{visibleRows.length ? <div className="css-onb010-list" role="list">{visibleRows.map((row) => <article key={`${row.offering_id || 'draft'}-${row.class_arm_id}-${row.subject_id}`} role="listitem"><div className="css-onb010-list__subject"><strong>{subjectMap[row.subject_id]?.name || 'Subject'}</strong><span>{subjectMap[row.subject_id]?.code || '—'}</span></div><div className="css-onb010-list__arm">{armMap[row.class_arm_id]?.name || 'Class arm'}</div><em className={row.is_unsaved ? 'is-unsaved' : ''}>{row.is_unsaved ? 'Unsaved' : row.status || '—'}</em>{row.offering_id && <button type="button" className="css-onb010-edit" onClick={() => { setEditingId(row.offering_id); setForm({ class_arm_id: row.class_arm_id, subject_id: row.subject_id }); }}>Edit</button>}</article>)}</div> : <div className="css-onb010-empty"><strong>{query ? 'No matching offerings' : 'No offerings for this term'}</strong><p>{query ? 'Try a different search.' : 'Add a subject and class arm to begin.'}</p></div>}<div className="css-onb010-pagination"><span>Showing {filteredRows.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filteredRows.length)} of {filteredRows.length}</span><div><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>Previous</button><span aria-live="polite">Page {page} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>Next</button></div></div></section></div><footer className="css-onb010-footer"><button type="button" className="css-onb010-secondary" onClick={() => void save('draft')} disabled={busy}>{busy ? 'Saving…' : 'Save as Draft'}</button><button type="button" className="css-onb010-primary" onClick={() => void save('complete')} disabled={busy}>{busy ? 'Saving…' : 'Save & Continue'} <ArrowIcon /></button></footer></section></main>);
}
