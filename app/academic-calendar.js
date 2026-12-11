'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import listPlugin from '@fullcalendar/react/list';
import interactionPlugin from '@fullcalendar/react/interaction';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, beginContextRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';

const pad = (value) => String(value).padStart(2, '0');
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const formatDate = (value) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
const eventTone = (event) => event.category === 'examination' ? 'blue' : event.category === 'school_event' ? 'yellow' : event.category === 'meeting' ? 'pink' : 'purple';
const toneColor = { blue: '#1685ed', yellow: '#f2b91f', pink: '#ec5d9a', purple: '#8d38e8' };
const defaultEditor = (date, event = null) => event ? { ...event, expected_version: event.version, start_date: event.start_date || date, end_date: event.end_date || event.start_date || date, start_time: event.start_time || '', end_time: event.end_time || '', description: event.description || '', location: event.location || '', location_mode: event.location_mode || 'none', audience: event.audience || 'all_users', requires_acknowledgement: Boolean(event.requires_acknowledgement), all_day: Boolean(event.all_day) } : { title: '', description: '', category: 'academic', start_date: date, end_date: date, start_time: '', end_time: '', all_day: true, location_mode: 'none', location: '', audience: 'all_users', requires_acknowledgement: false };

function EventForm({ editor, sessions, terms, busy, onChange, onCancel, onSave, editing }) {
  const dirty = Boolean(editor.title || editor.description || editor.location);
  function cancel() { if (!dirty || window.confirm('Discard your unsaved event changes?')) onCancel(); }
  return <section className="css-academic-calendar__dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-event-form-title">
    <h2 id="calendar-event-form-title">{editing ? 'Edit Academic Event' : 'Create Academic Event'}</h2>
    <label>Title<input autoFocus value={editor.title} onChange={(event) => onChange({ title: event.target.value })} /></label>
    <label>Description<textarea maxLength={5000} value={editor.description} onChange={(event) => onChange({ description: event.target.value })} /></label>
    <div className="css-academic-calendar__form-grid"><label>Category<select value={editor.category} onChange={(event) => onChange({ category: event.target.value })}><option value="academic">Academic</option><option value="examination">Examination</option><option value="school_event">School event</option><option value="meeting">Meeting</option><option value="holiday">Holiday</option></select></label><label>Audience<select value={editor.audience} onChange={(event) => onChange({ audience: event.target.value })}><option value="all_users">All Users</option><option value="staff">Staff</option><option value="teachers">Teachers</option><option value="students">Students</option><option value="parents">Parents</option></select></label></div>
    <div className="css-academic-calendar__form-grid"><label>Academic Session<select value={editor.session || ''} onChange={(event) => onChange({ session: event.target.value })}>{sessions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Term<select value={editor.term || ''} onChange={(event) => onChange({ term: event.target.value })}>{terms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
    <div className="css-academic-calendar__form-grid"><label>Start date<input type="date" value={editor.start_date} onChange={(event) => onChange({ start_date: event.target.value, end_date: editor.end_date < event.target.value ? event.target.value : editor.end_date })} /></label><label>End date<input type="date" value={editor.end_date} onChange={(event) => onChange({ end_date: event.target.value })} /></label></div>
    <label className="css-academic-calendar__checkbox"><input type="checkbox" checked={editor.all_day} onChange={(event) => onChange({ all_day: event.target.checked })} /> All-day event</label>
    {!editor.all_day && <div className="css-academic-calendar__form-grid"><label>Start time<input type="time" value={editor.start_time} onChange={(event) => onChange({ start_time: event.target.value })} /></label><label>End time<input type="time" value={editor.end_time} onChange={(event) => onChange({ end_time: event.target.value })} /></label></div>}
    <div className="css-academic-calendar__form-grid"><label>Location mode<select value={editor.location_mode} onChange={(event) => onChange({ location_mode: event.target.value })}><option value="none">No location</option><option value="venue">Venue</option><option value="virtual">Virtual</option></select></label><label>Location<input value={editor.location} onChange={(event) => onChange({ location: event.target.value })} placeholder={editor.location_mode === 'virtual' ? 'Meeting link' : 'Venue name'} /></label></div>
    <label className="css-academic-calendar__checkbox"><input type="checkbox" checked={editor.requires_acknowledgement} onChange={(event) => onChange({ requires_acknowledgement: event.target.checked })} /> Require acknowledgement</label>
    {editor.error && <p className="css-academic-calendar__form-error" role="alert">{editor.error}</p>}
    <footer><button type="button" onClick={cancel}>Cancel</button><button type="button" disabled={busy} onClick={onSave}>{busy ? 'Saving…' : editing ? 'Update Event' : 'Create Event'}</button></footer>
  </section>;
}

function ClosureForm({ editor, busy, onChange, onCancel, onSave, editing }) {
  const dirty = Boolean(editor.name);
  function cancel() { if (!dirty || window.confirm('Discard your unsaved closure changes?')) onCancel(); }
  return <section className="css-academic-calendar__dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-closure-form-title">
    <h2 id="calendar-closure-form-title">{editing ? 'Edit Closure' : 'Add Holiday or Non-School Day'}</h2>
    <label>Name<input autoFocus value={editor.name} onChange={(event) => onChange({ name: event.target.value })} /></label>
    <div className="css-academic-calendar__form-grid"><label>Category<select value={editor.category} onChange={(event) => onChange({ category: event.target.value })}><option value="public_holiday">Public holiday</option><option value="school_holiday">School holiday</option><option value="term_break">Term break</option><option value="non_school_day">Non-school day</option></select></label><label>Applies to<select value={editor.applies_to} onChange={(event) => onChange({ applies_to: event.target.value })}><option value="term">Selected term</option><option value="session">Selected session</option><option value="school">Whole school</option></select></label></div>
    <div className="css-academic-calendar__form-grid"><label>Start date<input type="date" value={editor.start_date} onChange={(event) => onChange({ start_date: event.target.value })} /></label><label>End date<input type="date" value={editor.end_date} onChange={(event) => onChange({ end_date: event.target.value })} /></label></div>
    {editor.error && <p className="css-academic-calendar__form-error" role="alert">{editor.error}</p>}
    <footer><button type="button" onClick={cancel}>Cancel</button><button type="button" disabled={busy} onClick={onSave}>{busy ? 'Saving…' : editing ? 'Update Closure' : 'Add Closure'}</button></footer>
  </section>;
}

export default function AcademicCalendar() {
  const calendarRef = useRef(null);
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', userName: '', capabilities: [], calendarManage: false, sessions: [], sessionId: '', terms: [], termId: '', events: [], view: 'month', cursor: new Date(), selectedDay: new Date(), message: '' });
  const [screen, setScreen] = useState('calendar');
  const [editor, setEditor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [closures, setClosures] = useState([]);
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const canManage = state.calendarManage || state.capabilities.some((item) => (typeof item === 'string' ? item : item.key) === 'academic.calendar.manage');

  async function load(sessionId = state.sessionId, termId = state.termId, cursor = state.cursor, view = state.view, visibleRange = null) {
    const request = beginContextRequest();
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('NO_SCHOOL');
      const school = encodeURIComponent(context.data.school_id);
      const sessionsResponse = await authenticatedRequest(`/schools/${school}/academic-sessions?per_page=100`, token);
      const sessions = (await sessionsResponse.json())?.data?.items || [];
      const selected = sessions.find((item) => item.id === sessionId) || sessions.find((item) => item.status === 'active') || sessions[0];
      if (!selected) { setState((current) => ({ ...current, status: 'ready', sessions: [], sessionId: '', terms: [], termId: '', events: [] })); return; }
      const termsResponse = await authenticatedRequest(`/schools/${school}/academic-sessions/${encodeURIComponent(selected.id)}/terms?per_page=100`, token);
      const terms = (await termsResponse.json())?.data?.items || [];
      const term = terms.find((item) => item.id === termId) || terms.find((item) => item.status === 'active') || terms[0];
      if (!term) { setState((current) => ({ ...current, status: 'ready', schoolId: context.data.school_id, schoolName: context.data.school_name || '', sessions, sessionId: selected.id, terms: [], termId: '', events: [] })); return; }
      const first = visibleRange?.start ? visibleRange.start : new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const last = visibleRange?.end ? new Date(visibleRange.end.getTime() - 86400000) : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      const query = new URLSearchParams({ session: selected.id, term: term.id, from: iso(first), to: iso(last), view });
      const response = await authenticatedRequest(`/schools/${school}/academic-calendar?${query}`, token);
      const payload = await response.json().catch(() => ({}));
      if (!request.isCurrent()) return;
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'UNAVAILABLE');
      const [meResponse, workspaceResponse] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest(`/schools/${school}/admin-workspace`, token)]);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
      setState((current) => ({ ...current, status: 'ready', schoolId: context.data.school_id, schoolName: context.data.school_name || '', userName: me.name || '', capabilities: workspace.access?.capabilities || [], calendarManage: Boolean(payload?.data?.capabilities?.manage), sessions, sessionId: selected.id, terms, termId: term.id, events: payload?.data?.events || [], cursor, view, message: '' }));
    } catch (error) {
      if (error instanceof SessionExpiredError) window.location.assign('/login?reason=session_expired');
      else setState((current) => ({ ...current, status: 'error', message: error.message === 'FORBIDDEN' ? 'You do not have access to the academic calendar.' : 'We could not load the academic calendar.' }));
    }
  }

  async function loadClosures() {
    if (!state.schoolId) return;
    const token = await requireAccessToken();
    const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/closures?session=${state.sessionId}&term=${state.termId}`, token);
    const payload = await response.json().catch(() => ({}));
    if (response.ok) setClosures(payload?.data?.items || []);
  }

  async function loadSettings() {
    if (!state.schoolId) return;
    const token = await requireAccessToken();
    const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/settings`, token);
    const payload = await response.json().catch(() => ({}));
    if (response.ok) setSettings(payload?.data?.settings || null);
  }

  useEffect(() => { void load(); return subscribeToContextChanges(() => void load('', '', new Date(), 'month')); }, []);
  useEffect(() => { if (screen === 'closures') void loadClosures(); if (screen === 'settings') void loadSettings(); }, [screen, state.schoolId, state.sessionId, state.termId]);

  const calendarEvents = useMemo(() => state.events.map((event) => { const tone = eventTone(event); return { id: event.id, title: event.title, start: event.start_date, end: event.end_date ? new Date(`${event.end_date}T00:00:00`).getTime() + 86400000 : event.start_date, allDay: Boolean(event.all_day ?? true), backgroundColor: toneColor[tone], borderColor: toneColor[tone], extendedProps: { ...event, tone } }; }), [state.events]);
  const selectedEvents = state.events.filter((event) => event.start_date <= iso(state.selectedDay) && (event.end_date || event.start_date) >= iso(state.selectedDay));
  const upcomingEvents = [...state.events].sort((a, b) => String(a.start_date).localeCompare(String(b.start_date))).filter((event) => event.start_date >= iso(state.selectedDay)).slice(0, 3);
  function setCalendarView(view) { setScreen('calendar'); setState((current) => ({ ...current, view })); calendarRef.current?.getApi().changeView(view === 'month' ? 'dayGridMonth' : view === 'week' ? 'timeGridWeek' : 'listMonth'); }
  function navigate(action) { calendarRef.current?.getApi()?.[action](); }
  function today() { calendarRef.current?.getApi()?.today(); setState((current) => ({ ...current, cursor: new Date(), selectedDay: new Date() })); }
  function openCreate() { if (canManage) setEditor({ ...defaultEditor(iso(state.selectedDay)), session: state.sessionId, term: state.termId }); }
  function openEdit(event) { if (canManage) setEditor({ ...defaultEditor(event.start_date, event), session: state.sessionId, term: state.termId }); }

  async function saveEvent() {
    if (!editor?.title?.trim() || busy || !canManage) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const base = `/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/events`;
      const { error: _error, ...eventFields } = editor;
      const response = await authenticatedRequest(editor.id ? `${base}/${encodeURIComponent(editor.id)}` : base, token, { method: editor.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...eventFields, title: editor.title.trim(), all_day: Boolean(editor.all_day), session: state.sessionId, term: state.termId }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message || 'Unable to save the event.');
      setEditor(null); setDetail(null); void load();
    } catch (error) { setEditor((current) => ({ ...current, error: error.message })); } finally { setBusy(false); }
  }

  async function saveClosure() {
    if (!editor?.name?.trim() || busy || !canManage) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const base = `/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/closures`;
      const body = { ...editor, name: editor.name.trim(), session: editor.applies_to === 'school' ? null : state.sessionId, term: editor.applies_to === 'term' ? state.termId : null };
      const response = await authenticatedRequest(editor.id ? `${base}/${encodeURIComponent(editor.id)}` : base, token, { method: editor.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message || 'Unable to save the closure.');
      setEditor(null); await loadClosures();
    } catch (error) { setEditor((current) => ({ ...current, error: error.message })); } finally { setBusy(false); }
  }

  async function deleteClosure(closure) {
    if (!canManage || !window.confirm(`Remove “${closure.name}”?`)) return;
    setBusy(true);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/closures/${encodeURIComponent(closure.id)}`, token, { method: 'DELETE' });
      if (!response.ok) throw new Error('Unable to remove the closure.');
      await loadClosures();
    } catch (error) { setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); }
  }

  async function deleteEvent(event) {
    if (!canManage || !window.confirm(`Delete “${event.title}”? This preserves the academic record as cancelled.`)) return;
    setBusy(true);
    try { const token = await requireAccessToken(); const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/events/${encodeURIComponent(event.id)}`, token, { method: 'DELETE' }); if (!response.ok) throw new Error('Unable to delete the event.'); setDetail(null); void load(); } catch (error) { setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); }
  }

  const shell = (children) => <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={state.capabilities}>{children}</WorkspaceShell>;
  if (state.status === 'loading') return shell(<main className="css-academic-calendar css-academic-sessions--state"><p>Loading Academic Calendar…</p></main>);
  if (state.status === 'error') return shell(<main className="css-academic-calendar css-academic-sessions--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main>);
  return shell(<main className="css-academic-calendar" aria-labelledby="calendar-title">
    <div className="roles-breadcrumb css-academic-calendar__breadcrumb"><Link href="/dashboard/academic">{state.schoolName || 'School'}</Link><span aria-hidden="true">→</span><Link href="/dashboard/academic">Academic Management</Link><span aria-hidden="true">→</span><strong>Academic Calendar</strong></div>
    <header className="css-academic-calendar__hero"><div><h1 id="calendar-title">Academic Calendar</h1><p>Manage the school’s academic activities, events and important dates.</p></div><div className="css-academic-calendar__hero-art" aria-hidden="true"><span className="calendar-sheet">▦</span><span className="calendar-book calendar-book--one" /><span className="calendar-book calendar-book--two" /></div></header>
    <section className="css-academic-calendar__controls"><label>Academic Session<select value={state.sessionId} onChange={(event) => void load(event.target.value, '', state.cursor, state.view)}>{state.sessions.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.status || 'active'}</option>)}</select></label><label>Term<select value={state.termId} onChange={(event) => void load(state.sessionId, event.target.value, state.cursor, state.view)}>{state.terms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button type="button" disabled={!canManage} aria-disabled={!canManage} onClick={openCreate}>＋ Create Event</button></section>
    <nav className="css-academic-calendar__tabs" aria-label="Calendar sections"><button type="button" className={screen === 'calendar' && state.view === 'month' ? 'is-active' : ''} onClick={() => setCalendarView('month')}>▦ Month View</button><button type="button" className={screen === 'calendar' && state.view === 'week' ? 'is-active' : ''} onClick={() => setCalendarView('week')}>▣ Week View</button><button type="button" className={screen === 'calendar' && state.view === 'agenda' ? 'is-active' : ''} onClick={() => setCalendarView('agenda')}>☷ Agenda View</button><button type="button" className={screen === 'closures' ? 'is-active' : ''} onClick={() => setScreen('closures')}>Holidays</button><button type="button" className={screen === 'settings' ? 'is-active' : ''} onClick={() => setScreen('settings')}>Settings</button></nav>
    {screen === 'calendar' && <section className="css-academic-calendar__workspace"><div className="css-academic-calendar__calendar-panel"><div className="css-academic-calendar__calendar-head"><div><button type="button" aria-label="Previous period" onClick={() => navigate('prev')}>‹</button><button type="button" aria-label="Next period" onClick={() => navigate('next')}>›</button></div><h2>{state.cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2><button type="button" className="css-academic-calendar__today" onClick={today}>Today</button></div><div className="css-academic-calendar__fullcalendar"><FullCalendar ref={calendarRef} plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]} initialView="dayGridMonth" initialDate={state.cursor} headerToolbar={false} height="auto" fixedWeekCount showNonCurrentDates dayMaxEvents={3} events={calendarEvents} datesSet={(info) => { const view = info.view.type === 'timeGridWeek' ? 'week' : info.view.type === 'listMonth' ? 'agenda' : 'month'; const nextCursor = new Date(info.start); if (view === 'month') nextCursor.setDate(nextCursor.getDate() + 7); setState((current) => ({ ...current, cursor: nextCursor, view })); void load(state.sessionId, state.termId, nextCursor, view, { start: info.start, end: info.end }); }} dateClick={(info) => setState((current) => ({ ...current, selectedDay: info.date }))} eventClick={(info) => { const event = state.events.find((item) => item.id === info.event.id); if (event) setDetail(event); }} eventContent={(info) => <span className={`css-academic-calendar__event-dot is-${info.event.extendedProps.tone || 'purple'}`}>{info.event.title}</span>} eventClassNames={(info) => [`is-${info.event.extendedProps.tone || 'purple'}`]} /></div></div><aside className="css-academic-calendar__sidebar"><section className="css-academic-calendar__day-card"><h2>▦ &nbsp; Events on {formatDate(iso(state.selectedDay))}</h2>{selectedEvents.length ? selectedEvents.map((event) => <button className="css-academic-calendar__event-row" type="button" key={event.id} onClick={() => setDetail(event)}><span className={`css-academic-calendar__event-dot is-${eventTone(event)}`} /><span><strong>{event.title}</strong><small>{event.category || 'Academic event'}</small></span></button>) : <div className="css-academic-calendar__no-events"><span aria-hidden="true">▦</span><p>No events scheduled<br />for this date.</p></div>}</section><section className="css-academic-calendar__upcoming"><header><h2>▦ &nbsp; Upcoming Events</h2><button type="button" onClick={() => setCalendarView('agenda')}>View All →</button></header>{upcomingEvents.length ? upcomingEvents.map((event) => <button className="css-academic-calendar__event-row" type="button" key={event.id} onClick={() => setDetail(event)}><time>{formatDate(event.start_date).split(' ').slice(0, 2).join(' ')}</time><span><strong>{event.title}</strong><small>{formatDate(event.start_date)}{event.end_date && event.end_date !== event.start_date ? ` – ${formatDate(event.end_date)}` : ''}</small></span></button>) : <p className="css-academic-calendar__muted">No upcoming events.</p>}</section></aside></section>}
    {screen === 'closures' && <section className="css-academic-calendar__management-panel"><header><div><h2>Holidays &amp; Non-School Days</h2><p>Manage closures without changing attendance or academic records.</p></div>{canManage && <button type="button" onClick={() => setEditor({ closure: true, name: '', category: 'school_holiday', start_date: iso(state.selectedDay), end_date: iso(state.selectedDay), applies_to: 'term' })}>＋ Add Holiday</button>}</header>{closures.length ? <div className="css-academic-calendar__management-list">{closures.map((closure) => <article key={closure.id}><div><strong>{closure.name}</strong><small>{closure.category} · {formatDate(closure.start_date)} – {formatDate(closure.end_date)}</small></div><span>{closure.status}</span>{canManage && <><button type="button" onClick={() => setEditor({ closure: true, ...closure, applies_to: closure.applies_to || 'term' })}>Edit</button><button type="button" disabled={busy} onClick={() => void deleteClosure(closure)}>Remove</button></>}</article>)}</div> : <div className="css-academic-calendar__empty-state">No holidays or non-school days are configured for this scope.</div>}</section>}
    {screen === 'settings' && <section className="css-academic-calendar__management-panel"><header><div><h2>Calendar Settings &amp; Visibility</h2><p>Configure school-wide display and closure behavior.</p></div></header>{settings ? <form onSubmit={(event) => { event.preventDefault(); if (!canManage) return; void (async () => { setBusy(true); try { const token = await requireAccessToken(); const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/academic-calendar/settings`, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...settings, expected_version: settings.version }) }); if (!response.ok) throw new Error('Unable to save settings.'); const payload = await response.json(); setSettings(payload?.data?.settings || settings); } catch (error) { setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); } })(); }}><label>Default view<select value={settings.default_view} onChange={(event) => setSettings({ ...settings, default_view: event.target.value })}><option value="month">Month</option><option value="week">Week</option><option value="agenda">Agenda</option></select></label><label>First weekday<select value={settings.first_weekday} onChange={(event) => setSettings({ ...settings, first_weekday: event.target.value })}><option value="monday">Monday</option><option value="sunday">Sunday</option></select></label><label className="css-academic-calendar__checkbox"><input type="checkbox" checked={settings.show_holidays} onChange={(event) => setSettings({ ...settings, show_holidays: event.target.checked })} /> Show holidays</label><label className="css-academic-calendar__checkbox"><input type="checkbox" checked={settings.show_term_boundaries} onChange={(event) => setSettings({ ...settings, show_term_boundaries: event.target.checked })} /> Show term boundaries</label><footer><button type="submit" disabled={!canManage || busy}>{busy ? 'Saving…' : 'Save Settings'}</button></footer></form> : <p>Loading settings…</p>}</section>}
    {detail && <div className="css-academic-calendar__backdrop"><section className="css-academic-calendar__dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-event-detail-title"><h2 id="calendar-event-detail-title">{detail.title}</h2><p>{detail.description || 'No description recorded.'}</p><dl className="css-academic-calendar__detail-list"><div><dt>Schedule</dt><dd>{formatDate(detail.start_date)}{detail.end_date && detail.end_date !== detail.start_date ? ` – ${formatDate(detail.end_date)}` : ''}{!detail.all_day && ` · ${detail.start_time}–${detail.end_time}`}</dd></div><div><dt>Category</dt><dd>{detail.category}</dd></div><div><dt>Audience</dt><dd>{detail.audience}</dd></div><div><dt>Location</dt><dd>{detail.location || 'None'}</dd></div></dl><footer>{canManage && <><button type="button" onClick={() => { setDetail(null); openEdit(detail); }}>Edit</button><button type="button" className="is-danger" disabled={busy} onClick={() => void deleteEvent(detail)}>Delete Event</button></>}<button type="button" onClick={() => setDetail(null)}>Close</button></footer></section></div>}
    {editor && <div className="css-academic-calendar__backdrop">{editor.closure ? <ClosureForm editor={editor} busy={busy} editing={Boolean(editor.id)} onChange={(changes) => setEditor((current) => ({ ...current, ...changes }))} onCancel={() => setEditor(null)} onSave={() => void saveClosure()} /> : <EventForm editor={editor} sessions={state.sessions} terms={state.terms} busy={busy} editing={Boolean(editor.id)} onChange={(changes) => setEditor((current) => ({ ...current, ...changes }))} onCancel={() => setEditor(null)} onSave={() => void saveEvent()} />}</div>}
  </main>);
}
