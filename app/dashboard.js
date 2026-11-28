'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authenticatedRequest, getAuthContext, publishContextChange, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';
import CreateSchoolModal from './create-school-modal';
import InvitationModal from './invitation-modal';

function greetingFor(name) {
  const hour = new Date().getHours();
  const salutation = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `${salutation}${name ? `, ${name}` : ''} 👋`;
}

function DashboardIcon({ type }) {
  const paths = {
    school: <><path d="M4 20h16M6 20V9l6-4 6 4v11M9 12h1v2H9zm5 0h1v2h-1zm-5 4h1v2H9zm5 0h1v2h-1z" /><path d="M10 20v-4h4v4" /></>,
    request: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M9 8h6M9 12h6M9 16h4M8 3.5v-1h8v1" /></>,
    members: <><circle cx="9" cy="8" r="3" /><circle cx="16.5" cy="9" r="2.3" /><path d="M3.5 19c.5-3.2 2.3-5 5.5-5s5 1.8 5.5 5M14 14.7c2.8-.6 5.2 1 6 4.3" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{paths[type] || paths.plus}</svg>;
}

function SchoolDashboardContent({ data }) {
  const staff = data.sections?.staff || {};
  const memberships = data.sections?.memberships || {};
  const academic = data.sections?.academic_context || {};
  const metrics = data.metrics || {};
  const access = data.access || {};
  const cards = [
    ['Total Staff', metrics.active_staff ?? staff.active_count ?? 0, 'active staff profiles'],
    ['Pending Invitations', metrics.pending_invitations ?? 0, 'awaiting response'],
    ['Active Students', metrics.active_students ?? 0, 'active student records'],
    ['Current Academic Session', metrics.current_academic_session || 'Unavailable', metrics.current_academic_term || 'server-confirmed status'],
  ];
  const capabilities = Array.isArray(access.capabilities) ? access.capabilities : [];
  const capabilityCount = Number.isFinite(Number(access.capability_count)) ? Number(access.capability_count) : capabilities.length;
  const quickActions = Array.isArray(data.quick_actions) ? data.quick_actions : [];
  const activity = Array.isArray(data.activity) ? data.activity : [];
  const notifications = Array.isArray(data.notifications) ? data.notifications : [];
  const onboardingKeys = ['profile', 'session', 'classes-subjects', 'subject-offerings', 'assessment-schemes', 'review'];
  const onboardingCompleted = onboardingKeys.filter((key) => data.onboarding?.steps?.[key] === 'VALID').length;
  const onboardingTotal = onboardingKeys.length;
  return <main className="css-admin-dashboard" aria-label="School administration dashboard">
    <section className="css-admin-dashboard__heading"><span className="css-admin-dashboard__heading-icon" aria-hidden="true"><DashboardIcon type="school" /></span><div><h1>School Administration Dashboard</h1><p>Manage your school, people, access, and operations from one place.</p></div></section>
    <section className="css-admin-dashboard__hero"><div><h2>Welcome, <strong>{data.user_name || 'School Owner'}!</strong></h2><p>You are the <strong>{access.is_owner ? 'School Owner' : 'school administrator'}</strong> of <strong>{data.school?.name || 'your school'}</strong>.</p><p className="css-admin-dashboard__hero-copy">You have {access.is_owner ? 'full access to manage your school, staff, students, academics, finances, and system settings.' : 'access to the school areas granted by your active role assignments.'}</p><span className="css-admin-dashboard__access-pill">✓ &nbsp; {access.is_owner ? 'School Owner Access: Full Access' : 'School access confirmed'}</span></div><div className="css-admin-dashboard__hero-mark" aria-hidden="true" /> </section>
    <section className="css-admin-dashboard__metrics" aria-label="Workspace overview">{cards.map(([label, value, detail]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>)}</section>
    <div className="css-admin-dashboard__columns">
      <div className="css-admin-dashboard__main-column">
        {quickActions.length > 0 && <section className="css-admin-dashboard__panel"><div className="css-admin-dashboard__panel-heading"><h2>Quick Actions</h2></div><div className="css-admin-dashboard__actions">{quickActions.map((action) => <span key={action.key} className="css-admin-dashboard__action"><strong>{action.label}</strong><small>Available in the administration workspace</small></span>)}</div></section>}
        {activity.length > 0 && <section className="css-admin-dashboard__panel"><div className="css-admin-dashboard__panel-heading"><h2>Recent Activity</h2></div><div className="css-admin-dashboard__activity">{activity.map((item) => <article key={item.id}><strong>{item.action}</strong><small>{item.subject} · {item.created_at ? new Date(item.created_at).toLocaleString() : 'Timestamp unavailable'}</small></article>)}</div></section>}
      </div>
      <aside className="css-admin-dashboard__side-column"><section className="css-admin-dashboard__panel css-admin-dashboard__access-panel"><div className="css-admin-dashboard__panel-heading"><h2>Your Access</h2><span className="css-admin-dashboard__owner-badge">{access.is_owner ? 'School Owner' : 'Member'}</span></div><p className="css-admin-dashboard__access-owner">{access.is_owner ? 'You have full control over this school.' : 'Your access is based on your active school roles.'}</p><div className="css-admin-dashboard__roles">{(access.roles || []).map((role) => <span key={role.key}>{role.label}</span>)}</div><div className="css-admin-dashboard__capabilities">{capabilities.slice(0, 8).map((capability) => <div key={capability.key}><b aria-hidden="true">✓</b>{capability.label}</div>)}</div><small>{capabilityCount} effective school capabilities</small></section>{notifications.length > 0 && <section className="css-admin-dashboard__panel"><div className="css-admin-dashboard__panel-heading"><h2>Notifications</h2></div>{notifications.map((item) => <article className="css-admin-dashboard__notification" key={item.id}><strong>{item.channel || 'Notification'} · {item.status || 'pending'}</strong><small>{item.sent_at || item.queued_at || 'Timestamp unavailable'}</small></article>)}</section>}</aside>
    </div>
    <section className="css-admin-dashboard__summary"><strong>Onboarding progress</strong><span>{onboardingCompleted}/{onboardingTotal} steps complete</span><span>{academic.active_session_name || 'Academic session unavailable'}{academic.active_term_name ? ` · ${academic.active_term_name}` : ''}</span><span>{memberships.active_count ?? 0} active school members</span></section>
  </main>;
}

function PersonalDashboardContent({ userName, memberships, membershipMeta, joinRequests, requestMeta, pendingRequestCount, invitations, busySchool, onOpenWorkspace, onCreateSchool, onJoinSchool, message, sectionErrors }) {
  const hasSchools = memberships.length > 0;
  const requestCount = requestMeta?.total ?? joinRequests.length;
  const schoolCount = membershipMeta?.total ?? new Set(memberships.map((membership) => membership.school?.public_id).filter(Boolean)).size;
  const activity = joinRequests.filter((request) => request.created_at || request.decided_at).slice(0, 3);
  return <main className={`css-dashboard css-personal-dashboard ${hasSchools ? 'is-populated' : 'is-empty'}`} aria-label="Personal account dashboard">
    <header className="css-personal-dashboard__greeting"><h1>{greetingFor(userName)}</h1><p>Welcome to your Clicks Smart Schools account.</p></header>
    <section className="css-personal-dashboard__hero"><div><h2>{hasSchools ? 'Manage your schools and activities' : 'Let’s get you started'}</h2><p>{hasSchools ? 'Access your schools, track your requests, and manage your account in one place.' : 'Create a school or join an existing school to access your workspace and start collaborating.'}</p><div className="css-personal-dashboard__hero-actions"><button type="button" onClick={onCreateSchool}><DashboardIcon type="plus" />Create a School</button><button type="button" onClick={() => onJoinSchool('student')}><DashboardIcon type="members" />Join a School</button></div></div><div className="css-personal-dashboard__hero-art" aria-hidden="true"><span className="css-personal-dashboard__art-cloud css-personal-dashboard__art-cloud--one" /><span className="css-personal-dashboard__art-cloud css-personal-dashboard__art-cloud--two" /><span className="css-personal-dashboard__art-building"><i /><b /><em /></span></div></section>
    {message && <p className="css-personal-dashboard__message" role="alert">{message}</p>}
    <section className="css-personal-dashboard__metrics" aria-label="Personal overview"><article><span className="metric-icon metric-icon--green"><DashboardIcon type="school" /></span><div><strong>My Schools</strong><b>{schoolCount}</b></div></article><article><span className="metric-icon metric-icon--purple"><DashboardIcon type="request" /></span><div><strong>My Requests</strong><b>{requestCount}</b>{pendingRequestCount > 0 && <em>{pendingRequestCount} Pending</em>}</div></article><article><span className="metric-icon metric-icon--blue"><DashboardIcon type="members" /></span><div><strong>My Memberships</strong><b>{schoolCount}</b></div></article></section>
    <div className="css-personal-dashboard__layout">
      <section className="css-personal-dashboard__schools" id="schools" aria-labelledby="personal-schools-title"><div className="css-personal-dashboard__section-heading"><h2 id="personal-schools-title">My Schools</h2><Link href="/dashboard/schools">View All →</Link></div>{sectionErrors.memberships && <p className="css-personal-dashboard__section-error" role="alert">{sectionErrors.memberships}</p>}{memberships.length ? <div className="css-personal-dashboard__school-list">{memberships.map((membership) => { const school = membership.school || {}; const roles = Array.isArray(membership.roles) ? membership.roles : []; const open = () => onOpenWorkspace(school.public_id); return <article key={membership.public_id || school.public_id} className="is-clickable" role="group" aria-label={`${school.name || 'school'} membership`} tabIndex={school.public_id ? 0 : undefined} onClick={open} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }}><div><span className="css-personal-dashboard__school-mark" aria-hidden="true"><DashboardIcon type="school" /></span><div><h3>{school.name || 'School'}</h3><p>{roles[0]?.label || (membership.is_owner ? 'Owner' : 'Member')}</p></div></div><button type="button" onClick={(event) => { event.stopPropagation(); open(); }} disabled={busySchool === school.public_id}>Go to School</button></article>; })}</div> : <div className="css-personal-dashboard__empty" id="join-options"><span className="css-personal-dashboard__empty-icon"><DashboardIcon type="request" /></span><strong>No schools yet</strong><p>You haven’t created or joined any school.</p><small>Get started by creating a new school or sending a join request.</small><div><button type="button" className="css-personal-dashboard__entry-link" onClick={onCreateSchool}><DashboardIcon type="plus" />Create a School</button><button type="button" className="css-personal-dashboard__entry-link css-personal-dashboard__entry-link--secondary" onClick={() => onJoinSchool('student')}><DashboardIcon type="members" />Join a School</button></div></div>}</section>
      {hasSchools && <section className="css-personal-dashboard__quick-actions" id="requests"><div className="css-personal-dashboard__section-heading"><h2>Quick Actions</h2></div><button type="button" onClick={onCreateSchool}><DashboardIcon type="plus" />Create a New School <span>›</span></button><button type="button" onClick={() => onJoinSchool('student')}><DashboardIcon type="members" />Join a School <span>›</span></button><Link href="/dashboard/requests"><DashboardIcon type="request" />Manage Requests {requestCount > 0 && <b>{requestCount}</b>} <span>›</span></Link></section>}
    </div>
    {hasSchools && activity.length > 0 && <section className="css-personal-dashboard__activity" aria-labelledby="activity-title"><div className="css-personal-dashboard__section-heading"><h2 id="activity-title">Recent Activity</h2><a href="#requests">View All →</a></div>{activity.map((request) => <article key={request.id}><span className="css-personal-dashboard__activity-icon"><DashboardIcon type={request.status === 'approved' ? 'school' : 'request'} /></span><div><strong>{request.status === 'approved' ? `You were added to ${request.school?.name || 'a school'}` : `Join request to ${request.school?.name || 'a school'}`}</strong><small>{request.request_type} · {request.status === 'pending' ? 'Pending approval' : request.status}</small></div><time>{new Date(request.decided_at || request.created_at).toLocaleDateString()}</time></article>)}</section>}
    <footer className="css-personal-dashboard__footer" aria-label="Clicks Smart Schools attribution"><strong>Clicks Smart Schools</strong><span>powered by Clicks Technology limited</span></footer>
  </main>;
}

export default function DashboardScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', memberships: [], membershipMeta: null, joinRequests: [], requestMeta: null, pendingRequestCount: 0, invitations: [], userName: '', contacts: {}, message: '', sectionErrors: {} });
  const [busySchool, setBusySchool] = useState('');
  const [createSchoolOpen, setCreateSchoolOpen] = useState(false);
  const [invitationRole, setInvitationRole] = useState('');
  const load = useCallback(async () => {
    const registrationNotice = typeof window !== 'undefined' ? window.sessionStorage.getItem('clicks-registration-notice') : '';
    if (registrationNotice) window.sessionStorage.removeItem('clicks-registration-notice');
    setState((current) => ({ ...current, status: 'loading', message: registrationNotice || '' }));
    try {
      const token = await requireAccessToken();
      const [meResponse, membershipsResponse, requestsResponse, invitationsResponse] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest('/me/memberships?per_page=100', token), authenticatedRequest('/me/join-requests?per_page=100', token), authenticatedRequest('/me/invitations', token)]);
      if (!meResponse.ok || !membershipsResponse.ok) throw new Error('MEMBERSHIPS_UNAVAILABLE');
      const me = (await meResponse.json())?.data || {};
      const membershipsPayload = (await membershipsResponse.json())?.data || {};
      const memberships = membershipsPayload.memberships;
      if (!Array.isArray(memberships)) throw new Error('MEMBERSHIPS_UNAVAILABLE');
      const requestsData = requestsResponse.ok ? ((await requestsResponse.json())?.data || {}) : {};
      const invitationsData = invitationsResponse.ok ? ((await invitationsResponse.json())?.data || {}) : {};
      const contacts = Array.isArray(me.contacts) ? me.contacts.filter((contact) => contact?.verified_at) : [];
      const preferred = (type) => contacts.filter((contact) => contact.type === type).sort((left, right) => Number(Boolean(left.is_primary)) - Number(Boolean(right.is_primary))).pop()?.value || '';
      if (registrationNotice && Array.isArray(invitationsData.invitations) && invitationsData.invitations.some((item) => item.kind === 'staff')) setInvitationRole('staff');
      setState({ status: 'ready', memberships, membershipMeta: membershipsPayload.meta || null, joinRequests: Array.isArray(requestsData.requests) ? requestsData.requests : [], requestMeta: requestsData.meta || null, pendingRequestCount: Number(requestsData.pending_count || 0), invitations: Array.isArray(invitationsData.invitations) ? invitationsData.invitations : [], userName: me.name || '', contacts: { email: preferred('email'), phone: preferred('phone') }, message: registrationNotice || '', sectionErrors: { memberships: '', requests: requestsResponse.ok ? '' : 'Requests are temporarily unavailable.', invitations: invitationsResponse.ok ? '' : 'Invitations are temporarily unavailable.' } });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: 'We could not load your account workspace. Please try again.' }));
    }
  }, [router]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const role = new URLSearchParams(window.location.search).get('join'); if (role === 'student' || role === 'staff' || role === 'parent' || role === '1') setInvitationRole(role === '1' ? 'student' : role); }, []);
  async function openWorkspace(schoolId) {
    if (!schoolId || busySchool) return;
    setBusySchool(schoolId);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/auth/context/switch', token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ school_id: schoolId }) });
      if (!response.ok) throw new Error('CONTEXT_SWITCH_FAILED');
      const context = await getAuthContext(token);
      if (context.kind !== 'selected' || context.data.school_id !== schoolId) throw new Error('CONTEXT_SWITCH_FAILED');
      publishContextChange(schoolId);
      router.push('/dashboard/workspace');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, message: 'We could not open that school workspace. Please try again.' }));
    } finally { setBusySchool(''); }
  }
  function handleCreated() {
    setCreateSchoolOpen(false);
    void load().finally(() => setState((current) => ({ ...current, message: 'School created successfully.' })));
  }
  const openInvitations = (role = 'student') => setInvitationRole(role);
  const content = state.status === 'loading' ? <main className="css-dashboard css-dashboard--state" aria-busy="true"><p>Loading your account workspace…</p></main> : state.status === 'error' ? <main className="css-dashboard css-dashboard--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main> : <PersonalDashboardContent userName={state.userName} memberships={state.memberships} membershipMeta={state.membershipMeta} joinRequests={state.joinRequests || []} requestMeta={state.requestMeta} pendingRequestCount={state.pendingRequestCount} invitations={state.invitations || []} sectionErrors={state.sectionErrors || {}} busySchool={busySchool} message={state.message} onCreateSchool={() => setCreateSchoolOpen(true)} onJoinSchool={openInvitations} onOpenWorkspace={(id) => void openWorkspace(id)} />;
  return <WorkspaceShell mode="personal" userName={state.userName} memberships={state.memberships} activeItem="Home" onCreateSchool={() => setCreateSchoolOpen(true)} onJoinSchool={() => openInvitations('student')}>{content}<CreateSchoolModal open={createSchoolOpen} contacts={state.contacts} onClose={() => setCreateSchoolOpen(false)} onCreated={handleCreated} /><InvitationModal open={Boolean(invitationRole)} initialRole={invitationRole || 'student'} onClose={() => setInvitationRole('')} onChanged={load} onSessionExpired={() => router.replace('/login?reason=session_expired')} /></WorkspaceShell>;
}

export function SchoolWorkspaceDashboardScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', data: null, schoolName: '', userName: '', message: '' });
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await requireAccessToken();
        const context = await resolveSchoolContext(token);
        if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
        const [workspaceResponse, onboardingResponse, meResponse] = await Promise.all([
          authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/admin-workspace`, token),
          authenticatedRequest('/me/onboarding', token),
          authenticatedRequest('/auth/me', token),
        ]);
        const onboarding = onboardingResponse.ok ? (await onboardingResponse.json())?.data || null : null;
        if (onboarding && onboarding.status !== 'COMPLETED') {
          router.replace('/dashboard/setup');
          return;
        }
        if (!workspaceResponse.ok) throw new Error(workspaceResponse.status === 403 || workspaceResponse.status === 404 ? 'ROLE_WORKSPACE_UNAVAILABLE' : 'WORKSPACE_UNAVAILABLE');
        const workspaceData = (await workspaceResponse.json())?.data || {};
        const me = meResponse.ok ? (await meResponse.json())?.data || {} : {};
        if (!cancelled) setState({ status: 'ready', data: { ...workspaceData, onboarding, user_name: me.name || '' }, schoolName: workspaceData.school?.name || context.data.school_name || '', userName: me.name || '', message: '' });
      } catch (error) {
        if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
        if (!cancelled) setState({ status: 'error', data: null, schoolName: '', userName: '', message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school from your personal dashboard before opening a workspace.' : error.message === 'ROLE_WORKSPACE_UNAVAILABLE' ? 'This school workspace is not available for your current role yet.' : 'No valid school workspace is selected.' });
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [router]);
  const onboardingKeys = ['profile', 'session', 'classes-subjects', 'subject-offerings', 'assessment-schemes', 'review'];
  const progress = state.data?.onboarding ? `${onboardingKeys.filter((key) => state.data.onboarding.steps?.[key] === 'VALID').length}/${onboardingKeys.length}` : '—';
  const body = state.status === 'loading' ? <main className="css-dashboard css-dashboard--state" aria-busy="true"><p>Loading your school workspace…</p></main> : state.status === 'error' ? <main className="css-dashboard css-dashboard--state" role="alert"><p>{state.message}</p><Link href="/dashboard">Return to account workspace</Link></main> : <SchoolDashboardContent data={state.data} />;
  return <WorkspaceShell schoolName={state.schoolName} userName={state.userName} progressLabel={progress} setupCompleted={state.data?.onboarding ? state.data.onboarding.status === 'COMPLETED' : null} workspaceCapabilities={state.data?.access?.capabilities || []} activeItem="Dashboard">{body}</WorkspaceShell>;
}
