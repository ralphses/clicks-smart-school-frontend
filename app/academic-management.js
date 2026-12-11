'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, beginContextRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';

const metricLabels = { sessions: 'Academic Session', terms: 'Terms', classes: 'Classes', subjects: 'Subjects', teacher_assignments: 'Teacher Assignments' };
const capabilityKeys = { sessions: 'academic.sessions.read', classes: 'academic.class-arms.read', subjects: 'academic.subjects.read', assignments: 'academic.assignments.read', students: 'students.read' };

function valueOf(metric) { return metric?.available ? String(metric.value ?? 0) : 'Unavailable'; }

export default function AcademicManagement() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', data: null, schoolName: '', userName: '', message: '' });

  async function load() {
    const request = beginContextRequest();
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const [dashboardResponse, meResponse, workspaceResponse] = await Promise.all([
        authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/academic-dashboard`, token),
        authenticatedRequest('/auth/me', token),
        authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/admin-workspace`, token),
      ]);
      if (!request.isCurrent()) return;
      const body = await dashboardResponse.json().catch(() => ({}));
      if (!dashboardResponse.ok) throw new Error(dashboardResponse.status === 403 || dashboardResponse.status === 404 ? 'FORBIDDEN' : body?.error?.message || 'UNAVAILABLE');
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
      setState({ status: 'ready', data: { ...(body.data || {}), workspace_capabilities: workspace.access?.capabilities || [] }, schoolName: context.data.school_name || body.data?.school?.name || workspace.school?.name || '', userName: me.name || '', message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      if (!request.isCurrent()) return;
      const message = error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school before opening Academic Management.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening Academic Management.' : error.message === 'FORBIDDEN' ? 'Academic Management is not available for your current access.' : 'We could not load academic management. Please try again.';
      setState((current) => ({ ...current, status: 'error', message }));
    }
  }

  useEffect(() => { void load(); const unsubscribe = subscribeToContextChanges(() => { setState((current) => ({ ...current, status: 'loading', data: null })); void load(); }); return unsubscribe; }, []);

  const shell = (children) => {
    const academicCapabilities = Object.entries(state.data?.capabilities || {}).filter(([, allowed]) => allowed).map(([key]) => ({ key: capabilityKeys[key] || capabilityKeys.students }));
    const capabilities = [...(state.data?.workspace_capabilities || []), ...academicCapabilities].filter((item, index, all) => all.findIndex((candidate) => candidate.key === item.key) === index);
    return <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={capabilities}>{children}</WorkspaceShell>;
  };
  if (state.status === 'loading') return shell(<main className="css-academic-dashboard css-academic-dashboard--state" aria-busy="true"><p>Loading Academic Management…</p></main>);
  if (state.status === 'error') return shell(<main className="css-academic-dashboard css-academic-dashboard--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => { setState((current) => ({ ...current, status: 'loading' })); void load(); }}>Try again</button></main>);

  const data = state.data || {};
  const metrics = data.metrics || {};
  const overview = data.overview || {};
  const current = data.current_session;
  const progress = Array.isArray(data.setup_progress) ? data.setup_progress : [];
  const actions = Array.isArray(data.quick_actions) ? data.quick_actions.filter((action) => action.available) : [];
  const hasOverview = Object.values(overview).some((item) => item?.available);
  const firstIncomplete = progress.find((step) => step.status !== 'completed');
  const progressRoutes = { session: '/dashboard/setup/session', terms: '/dashboard/academic/terms', classes: '/dashboard/academic/classes', subjects: '/dashboard/academic/subjects', assignments: '/dashboard/academic/assignments' };
  return shell(<main className="css-academic-dashboard" aria-labelledby="academic-dashboard-title">
    <div className="css-academic-dashboard__calendar-link"><Link href="/dashboard/academic/sessions/calendar">Open Academic Calendar</Link></div>
    <div className="css-academic-dashboard__breadcrumb"><span>{state.schoolName || 'School'}</span><span aria-hidden="true">→</span><strong>Academic Management</strong></div>
    <section className="css-academic-dashboard__hero"><div><h1 id="academic-dashboard-title">Academic Management</h1><p>Manage academic sessions, terms, classes, subjects, teacher assignments and student placement.</p></div><div className="css-academic-dashboard__hero-art" aria-hidden="true"><span className="book book--blue" /><span className="book book--green" /><span className="cap" /><span className="calendar" /></div></section>
    <section className="css-academic-dashboard__metrics" aria-label="Academic statistics">{Object.entries(metricLabels).map(([key, label]) => <Link href={key === 'sessions' ? '/dashboard/academic/sessions' : key === 'terms' ? '/dashboard/academic/terms' : key === 'classes' ? '/dashboard/academic/classes' : key === 'subjects' ? '/dashboard/academic/subjects' : '/dashboard/academic/assignments'} key={key} className={`css-academic-dashboard__metric css-academic-dashboard__metric--${key}`}><span aria-hidden="true">{key === 'sessions' ? '▣' : key === 'terms' ? '▱' : key === 'classes' ? '♧' : key === 'subjects' ? '▤' : '♧'}</span><div><strong className={metrics[key]?.available === false ? 'is-unavailable' : undefined}>{valueOf(metrics[key])}</strong><small>{label}</small></div><b aria-hidden="true">›</b></Link>)}</section>
    <div className="css-academic-dashboard__grid"><section className="css-academic-dashboard__card css-academic-dashboard__overview-card" aria-labelledby="academic-overview-title"><h2 id="academic-overview-title"><span aria-hidden="true">▥</span>Academic Overview</h2>{hasOverview ? <div className="css-academic-dashboard__overview"><div className="css-academic-dashboard__overview-ring"><strong>{valueOf(overview.active_students)}</strong><span>Students</span></div><div className="css-academic-dashboard__overview-list">{[['active_students', 'Active Students', 'green'], ['active_classes', 'Classes', 'blue'], ['teachers_with_assignments', 'Teachers (with subjects)', 'purple'], ['active_subjects', 'Subjects', 'yellow']].map(([key, label, tone]) => <div key={key}><i className={`is-${tone}`} /><span>{label}</span><strong>{valueOf(overview[key])}</strong></div>)}</div></div> : <p className="css-academic-dashboard__empty">Academic overview is unavailable for your current permissions.</p>}</section><section className="css-academic-dashboard__card" aria-labelledby="current-session-title"><h2 id="current-session-title"><span aria-hidden="true">▣</span>Current Session</h2>{current ? <div className="css-academic-dashboard__session-details"><div><span>Session Name</span><strong>{current.name}</strong></div><div><span>Status</span><strong className="css-academic-dashboard__status">{current.status}</strong></div><div><span>Start Date</span><strong>{current.start_date || '—'}</strong></div><div><span>End Date</span><strong>{current.end_date || '—'}</strong></div><Link href="/dashboard/academic/sessions" className="css-academic-dashboard__outline-link">▣ &nbsp; Manage Sessions</Link></div> : <p className="css-academic-dashboard__empty">No active academic session has been configured.</p>}</section><section className="css-academic-dashboard__card" aria-labelledby="quick-actions-title"><h2 id="quick-actions-title"><span aria-hidden="true">ϟ</span>Quick Actions</h2><div className="css-academic-dashboard__actions">{actions.map((action) => <Link href={action.key === 'session' ? '/dashboard/academic/sessions' : action.key === 'terms' ? '/dashboard/academic/terms' : action.route} key={action.key}><span>{action.label}</span><b aria-hidden="true">›</b></Link>)}</div></section></div>
    <section className="css-academic-dashboard__card css-academic-dashboard__progress" aria-labelledby="setup-progress-title"><div className="css-academic-dashboard__progress-head"><div><h2 id="setup-progress-title"><span aria-hidden="true">◉</span>Academic Setup Progress</h2><p>Complete the key academic setup tasks to get your school ready for the term.</p></div><strong>{progress.filter((step) => step.status === 'completed').length}/{progress.length || 5}</strong></div><div className="css-academic-dashboard__steps">{progress.map((step, index) => <div className={`css-academic-dashboard__step is-${step.status}`} key={step.key}><span>{step.status === 'completed' ? '✓' : index + 1}</span><strong>{step.label}</strong><small>{step.status.replace('_', ' ')}</small></div>)}</div>{firstIncomplete && progressRoutes[firstIncomplete.key] && <div className="css-academic-dashboard__get-started"><div className="css-academic-dashboard__clipboard" aria-hidden="true">✓<br />✓<br />✓</div><div><h3>Get Started</h3><p>{firstIncomplete.label} to begin setting up your school’s academic structure.</p><Link href={progressRoutes[firstIncomplete.key]}>Continue setup <span aria-hidden="true">›</span></Link></div></div>}</section>
  </main>);
}
