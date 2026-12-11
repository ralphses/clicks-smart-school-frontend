'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import content from './data/setup-center.json';
import { authenticatedRequest, beginContextRequest, getAuthContext, logoutBrowserSession, publishContextChange, requireAccessToken, resolveSchoolContext, SessionExpiredError, subscribeToContextChanges } from './auth-client';
import SessionExpiryOverlay from './session-expiry-overlay';

const taskMap = {
  profile: { backendKeys: ['school_details'], route: '/dashboard/setup/profile' },
  session: { backendKeys: [], route: '/dashboard/setup/session' },
  classes: { backendKeys: [], route: '/dashboard/setup/classes' },
  offerings: { backendKeys: [], route: '/dashboard/setup/offerings' },
  assessments: { backendKeys: [], route: '/dashboard/setup/assessments' },
  staff: { backendKeys: [], route: '/dashboard/staff' },
  fees: { backendKeys: [], route: '/dashboard/fees' },
  review: { backendKeys: [], route: '/dashboard/setup/review' },
};

function statusFor(step, items, onboarding, review) {
  const mapping = taskMap[step.id];
  if (step.id === 'staff') {
    if (onboarding?.status !== 'COMPLETED') return { status: 'BLOCKED', reason: 'Available after onboarding is complete.' };
    return { status: 'NOT_STARTED' };
  }
  if (step.id === 'fees') {
    if (onboarding?.status !== 'COMPLETED') return { status: 'BLOCKED', reason: 'Available after onboarding is complete.' };
    return { status: 'NOT_STARTED' };
  }
  if (step.id === 'session') {
    const sessionStatus = onboarding?.steps?.session;
    if (sessionStatus === 'VALID') return { status: 'COMPLETED' };
    if (sessionStatus === 'IN_PROGRESS') return { status: 'IN_PROGRESS' };
    if (sessionStatus === 'NOT_STARTED') return { status: 'NOT_STARTED' };
    return { status: 'BLOCKED', reason: 'Academic session progress is not available from the backend.' };
  }
  if (step.id === 'classes') {
    const sessionStatus = onboarding?.steps?.session;
    if (sessionStatus !== 'VALID' && sessionStatus !== 'IN_PROGRESS') {
      return { status: 'BLOCKED', reason: 'Complete Academic Session & Terms first.' };
    }
    const catalogueStatus = onboarding?.steps?.['classes-subjects'];
    if (catalogueStatus === 'VALID') return { status: 'COMPLETED' };
    if (catalogueStatus === 'IN_PROGRESS') return { status: 'IN_PROGRESS' };
    if (catalogueStatus === 'NOT_STARTED') return { status: 'NOT_STARTED' };
    return { status: 'BLOCKED', reason: 'Classes and subjects progress is not available from the backend.' };
  }
  if (step.id === 'offerings') {
    const catalogueStatus = onboarding?.steps?.['classes-subjects'];
    if (catalogueStatus !== 'VALID') return { status: 'BLOCKED', reason: 'Complete Classes & Subjects first.' };
    const offeringsStatus = onboarding?.steps?.['subject-offerings'];
    if (offeringsStatus === 'VALID') return { status: 'COMPLETED' };
    if (offeringsStatus === 'IN_PROGRESS') return { status: 'IN_PROGRESS' };
    if (offeringsStatus === 'NOT_STARTED') return { status: 'NOT_STARTED' };
    return { status: 'BLOCKED', reason: 'Subject-offering progress is not available from the backend.' };
  }
  if (step.id === 'assessments') {
    const offeringsStatus = onboarding?.steps?.['subject-offerings'];
    if (offeringsStatus !== 'VALID') return { status: 'BLOCKED', reason: 'Complete Subject Offerings first.' };
    const assessmentStatus = onboarding?.steps?.['assessment-schemes'];
    if (assessmentStatus === 'VALID') return { status: 'COMPLETED' };
    if (assessmentStatus === 'IN_PROGRESS') return { status: 'IN_PROGRESS' };
    if (assessmentStatus === 'NOT_STARTED') return { status: 'NOT_STARTED' };
    return { status: 'BLOCKED', reason: 'Assessment scheme progress is not available from the backend.' };
  }
  if (step.id === 'review') {
    if (onboarding?.status === 'COMPLETED') return { status: 'COMPLETED' };
    if (!review) return { status: 'BLOCKED', reason: 'Review readiness is not available from the backend.' };
    if (review.ready_to_complete === true) return { status: 'IN_PROGRESS' };
    if (Array.isArray(review.requirements) && review.requirements.length) return { status: 'BLOCKED', reason: 'Complete the outstanding setup requirements first.' };
    return { status: 'BLOCKED', reason: 'Complete the required setup steps first.' };
  }
  if (!mapping.backendKeys.length) return { status: 'BLOCKED', reason: 'This setup area is not exposed by the current setup contract.' };
  const matched = items.filter((item) => mapping.backendKeys.includes(item.key));
  if (!matched.length) return { status: 'BLOCKED', reason: 'The backend did not return this setup check.' };
  if (matched.every((item) => item.status === 'completed')) return { status: 'COMPLETED' };
  return { status: matched.some((item) => item.status === 'in_progress') ? 'IN_PROGRESS' : 'NOT_STARTED' };
}

function statusLabel(status) {
  return status === 'COMPLETED' ? 'Completed' : status === 'IN_PROGRESS' ? 'In progress' : status === 'BLOCKED' ? 'Unavailable' : 'Not started';
}

function departmentSetupStatus(onboarding) {
  return onboarding?.department_setup?.ready === true ? { status: 'COMPLETED' } : { status: 'NOT_STARTED', reason: 'Select at least one department before staff setup.' };
}

const workspaceNavigation = [
  { label: 'Setup Center', icon: '⌂', setupRoute: '/dashboard/setup', workspaceRoute: null, permission: 'school.settings.read' },
  { label: 'Dashboard', icon: '▦', setupRoute: '/dashboard/workspace', workspaceRoute: '/dashboard/workspace', permission: 'school.settings.read' },
  { label: 'School Profile', icon: '♙', setupRoute: '/dashboard/setup/profile', workspaceRoute: '/dashboard/workspace/school-profile', permission: 'school.settings.read' },
  { label: 'Staff Management', icon: '♧', setupRoute: '/dashboard/staff', workspaceRoute: '/dashboard/staff', permission: 'staff.read' },
  { label: 'Roles & Permissions', icon: '◇', setupRoute: null, workspaceRoute: '/dashboard/staff/roles', permission: 'staff.read' },
  { label: 'Departments', icon: '▦', setupRoute: null, workspaceRoute: '/dashboard/departments', permission: 'school.departments.read' },
  { label: 'Audit Logs', icon: '◷', setupRoute: null, workspaceRoute: '/dashboard/audit-logs', permission: 'operations.audit.read' },
  { label: 'Academic Management', icon: '▤', setupRoute: '/dashboard/setup/classes', workspaceRoute: '/dashboard/academic', permission: ['academic.sessions.read', 'academic.class-arms.read', 'academic.subjects.read', 'academic.assignments.read', 'academic.calendar.read', 'students.read'] },
  { label: 'Students', icon: '♙', setupRoute: '/dashboard/setup/classes', workspaceRoute: null, permission: 'students.read' },
  { label: 'Examination & Results', icon: '▣', setupRoute: '/dashboard/setup/assessments', workspaceRoute: null, permission: 'academic.assessment-components.read' },
  { label: 'Fees & Payments', icon: '◈', setupRoute: '/dashboard/fees', workspaceRoute: '/dashboard/fees', permission: 'finance.records.read' },
];
const EMPTY_MEMBERSHIPS = [];

function initials(name) {
  return (name || 'School Owner').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'SO';
}

function MenuIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
}

function SchoolIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 20.5h17M5.5 20.5V9.25L12 5l6.5 4.25V20.5M8.5 12h1.75v2H8.5zm5.25 0h1.75v2h-1.75zM8.5 16h1.75v2H8.5zm5.25 0h1.75v2h-1.75z" /><path d="M10 20.5v-4h4v4M12 5V3.5" /></svg>;
}

function BellIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 9.75a6 6 0 0 0-12 0c0 7-3 7-3 8.75h18c0-1.75-3-1.75-3-8.75zM9.75 21h4.5" /></svg>;
}

function ChevronIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7 9 5 5 5-5" /></svg>;
}

export function WorkspaceShell({ children, schoolName, userName, progressLabel, activeItem = 'Setup Center', menuOpen, onMenuToggle, mode = 'school', memberships: providedMemberships = EMPTY_MEMBERSHIPS, workspaceCapabilities = [], onCreateSchool, onJoinSchool, hideSidebar: hideSidebarProp = false }) {
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [schoolMenuOpen, setSchoolMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [activeSchoolId, setActiveSchoolId] = useState('');
  const [switchBusy, setSwitchBusy] = useState(false);
  const [switchError, setSwitchError] = useState('');
  const [notificationState, setNotificationState] = useState({ status: 'idle', items: [], message: '' });
  const headerToolsRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadWorkspaceHeader() {
      try {
        const request = beginContextRequest();
        const token = await requireAccessToken();
        const requests = [authenticatedRequest('/me/memberships', token)];
        if (mode !== 'personal') {
          requests.push(authenticatedRequest('/auth/context', token));
          requests.push(authenticatedRequest('/me/onboarding', token));
        }
        const [membershipsResponse, contextResponse, onboardingResponse] = await Promise.all(requests);
        if (providedMemberships.length && request.isCurrent()) setMemberships(providedMemberships);
        if (mode !== 'personal' && contextResponse?.ok && request.isCurrent()) {
          const context = (await contextResponse.json())?.data || {};
          if (!cancelled) setActiveSchoolId(context.school_id || '');
        }
        if (mode !== 'personal' && onboardingResponse?.ok && request.isCurrent()) {
          const onboarding = (await onboardingResponse.json())?.data || {};
          const completed = onboarding.status === 'COMPLETED';
          if (!completed && activeItem !== 'Setup Center') {
            router.replace('/dashboard/setup');
            return;
          }
        }
        if (!providedMemberships.length && membershipsResponse.ok && request.isCurrent()) {
          const membershipsData = (await membershipsResponse.json())?.data?.memberships;
          if (!cancelled && Array.isArray(membershipsData)) setMemberships(membershipsData);
        }
      } catch (error) {
        if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      }
    }
    void loadWorkspaceHeader();
    return () => { cancelled = true; };
  }, [activeItem, mode, providedMemberships, router]);

  useEffect(() => {
    if (mode === 'personal') return undefined;
    return subscribeToContextChanges(async (payload) => {
      if (!payload?.school_id || payload.school_id === activeSchoolId) return;
      try {
        const token = await requireAccessToken();
        const context = await getAuthContext(token);
        if (context.kind === 'selected' && context.data.school_id === payload.school_id) {
          window.location.reload();
        }
      } catch (error) {
        if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      }
    });
  }, [activeSchoolId, mode, router]);

  useEffect(() => {
    function closeMenus(event) {
      if (!headerToolsRef.current?.contains(event.target)) {
        setSchoolMenuOpen(false);
        setAccountMenuOpen(false);
        setNotificationOpen(false);
      }
    }
    function closeOnEscape(event) {
      if (event.key !== 'Escape') return;
      setSchoolMenuOpen(false);
      setAccountMenuOpen(false);
      setNotificationOpen(false);
    }
    document.addEventListener('mousedown', closeMenus);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeMenus);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  async function switchSchool(schoolId) {
    if (!schoolId || schoolId === activeSchoolId || switchBusy) return;
    setSwitchBusy(true);
    setSwitchError('');
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/auth/context/switch', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school_id: schoolId }),
      });
      if (!response.ok) {
        setSwitchError(response.status === 403 || response.status === 404 ? 'That school is no longer available to this account.' : 'We could not switch schools. Please try again.');
        return;
      }
      const context = await getAuthContext(token);
      if (context.kind !== 'selected' || context.data.school_id !== schoolId) {
        setSwitchError('The school context changed before the switch completed. Please try again.');
        return;
      }
      publishContextChange(schoolId);
      setSchoolMenuOpen(false);
      if (personalMode) {
        router.push('/dashboard/workspace');
      } else {
        window.location.reload();
      }
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setSwitchError('We could not reach the school workspace. Check your connection and try again.');
    } finally {
      setSwitchBusy(false);
    }
  }

  async function loadNotifications() {
    if (!activeSchoolId || notificationState.status === 'loading') return;
    setNotificationState({ status: 'loading', items: [], message: '' });
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(activeSchoolId)}/notifications`, token);
      if (response.status === 403 || response.status === 404) {
        setNotificationState({ status: 'unavailable', items: [], message: 'Notifications are not available for this account.' });
        return;
      }
      if (!response.ok) throw new Error('NOTIFICATIONS_UNAVAILABLE');
      const items = (await response.json())?.data?.notifications;
      setNotificationState({ status: 'ready', items: Array.isArray(items) ? items : [], message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        router.replace('/login?reason=session_expired');
        return;
      }
      setNotificationState({ status: 'error', items: [], message: 'We could not load notifications right now.' });
    }
  }

  function toggleNotifications() {
    const nextOpen = !notificationOpen;
    setNotificationOpen(nextOpen);
    setSchoolMenuOpen(false);
    setAccountMenuOpen(false);
    if (nextOpen) void loadNotifications();
  }

  async function logout() {
    await logoutBrowserSession();
    router.replace('/login');
  }

  const personalMode = mode === 'personal';
  const workspaceMode = !personalMode && activeItem !== 'Setup Center';
  const hideSidebar = hideSidebarProp || (!personalMode && activeItem === 'Setup Center');
  const resolvedMenuOpen = menuOpen ?? internalMenuOpen;
  const activeMembership = memberships.find((membership) => membership.school?.public_id === activeSchoolId);
  const accountRoleLabel = personalMode ? 'Personal account' : activeMembership?.is_owner ? 'School Owner' : Array.isArray(activeMembership?.roles) && activeMembership.roles.length ? activeMembership.roles.map((role) => role.label || role.key).join(', ') : 'School member';
  const rootClass = `css-auth-workspace${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${personalMode ? ' is-personal' : ''}${hideSidebar ? ' is-sidebar-hidden' : ''}`;
  const sidebarClass = `${resolvedMenuOpen ? 'css-auth-workspace__sidebar is-open' : 'css-auth-workspace__sidebar'}${sidebarCollapsed ? ' is-collapsed' : ''}`;
  const personalNavigation = [
    ['Dashboard', '▦', '/dashboard'],
    ['My Schools', '⌂', '/dashboard/schools'],
    ['Join a School', '+', '/dashboard?join=1'],
    ['Requests', '◷', '/dashboard/requests'],
    ['Profile', '♙', '/dashboard/profile'],
    ['Security', '◇', null],
  ];
  const activeLabels = new Set([activeItem, ...(['Staff', 'Invitations'].includes(activeItem) ? ['Staff Management'] : [])]);
  return <div className={rootClass}>
    {!hideSidebar && <aside className={sidebarClass} aria-label={personalMode ? 'Personal navigation' : 'School workspace navigation'}>
      <div className="css-auth-workspace__brand"><img src="/brand/clicks-graduation-cap.png" alt="" /><span>Clicks<strong>Smart Schools</strong></span></div>
      <p className="css-auth-workspace__label">{personalMode ? 'Personal workspace' : 'School workspace'}</p>
      <nav className="css-auth-workspace__nav">
        {(personalMode ? personalNavigation : workspaceNavigation).map((entry) => {
          const [personalLabel, personalIcon, personalRoute] = Array.isArray(entry) ? entry : [];
          const label = personalMode ? personalLabel : entry.label;
          const icon = personalMode ? personalIcon : entry.icon;
          const permission = personalMode ? null : entry.permission;
          const route = personalMode ? personalRoute : (workspaceMode ? entry.workspaceRoute : entry.setupRoute);
          const requiredPermissions = Array.isArray(permission) ? permission : permission ? [permission] : [];
          const hasCapability = personalMode || workspaceCapabilities.length === 0 || requiredPermissions.length === 0 || requiredPermissions.some((required) => workspaceCapabilities.some((item) => (item?.key || item) === required));
          if (!hasCapability || (!personalMode && workspaceMode && !entry.workspaceRoute)) return null;
          if (route) return <div className="css-auth-workspace__nav-entry" key={label}><div className="css-auth-workspace__nav-parent"><Link href={route} onClick={label === 'Join a School' && onJoinSchool ? (event) => { event.preventDefault(); onJoinSchool(); } : undefined} className={activeLabels.has(label) || (activeItem === 'Home' && label === 'Dashboard') ? 'is-active' : ''} aria-current={activeLabels.has(label) ? 'page' : undefined}><span aria-hidden="true">{icon}</span>{label}{label === 'Setup Center' ? <b>{progressLabel}</b> : <i aria-hidden="true">›</i>}</Link></div></div>;
          return <button key={label} type="button" disabled aria-disabled="true"><span aria-hidden="true">{icon}</span>{label}<i aria-hidden="true">›</i></button>;
        })}
      </nav>
      <div className="css-auth-workspace__help"><b>?</b><strong>Need help?</strong><p>Explore guides or contact our support team.</p><button type="button" disabled>♧ &nbsp; Get Support</button></div>
    </aside>}
    {!hideSidebar && resolvedMenuOpen && <button type="button" className="css-auth-workspace__scrim" aria-label="Close navigation" onClick={() => (onMenuToggle ? onMenuToggle() : setInternalMenuOpen(false))} />}
    <div className="css-auth-workspace__content">
      <header className="css-auth-workspace__header">
        {!hideSidebar && <button type="button" className="css-auth-workspace__menu" aria-label="Toggle workspace navigation" aria-expanded={resolvedMenuOpen || sidebarCollapsed} onClick={() => { if (typeof window !== 'undefined' && window.innerWidth <= 900) { if (onMenuToggle) onMenuToggle(); else setInternalMenuOpen((open) => !open); } else setSidebarCollapsed((collapsed) => !collapsed); }}><MenuIcon /></button>}
        {personalMode && <nav className="css-auth-workspace__personal-nav" aria-label="Personal navigation"><Link href="/dashboard" className={activeItem === 'Home' ? 'is-active' : ''}>Personal Dashboard</Link><Link href="/dashboard/schools" className={activeItem === 'My Schools' ? 'is-active' : ''}>My schools</Link></nav>}
        {!personalMode && <label className="css-auth-workspace__global-search"><span aria-hidden="true">⌕</span><input aria-label="Search anything in this school" placeholder="Search anything in this school..." /><kbd>⌘ K</kbd></label>}
        <div className="css-auth-workspace__header-tools" ref={headerToolsRef}>
          {(!personalMode || memberships.length > 0) && <div className="css-auth-workspace__school-wrap">
            <button type="button" className="css-auth-workspace__school" aria-haspopup="menu" aria-expanded={schoolMenuOpen} aria-controls="workspace-school-menu" onClick={() => { setSchoolMenuOpen((open) => !open); setAccountMenuOpen(false); setNotificationOpen(false); }}>
              <span className="css-auth-workspace__school-icon"><SchoolIcon /></span><strong>{personalMode ? 'Personal Dashboard' : (activeMembership?.school?.name || schoolName || 'Your school')}</strong><ChevronIcon />
            </button>
            {schoolMenuOpen && <div className="css-auth-workspace__dropdown css-auth-workspace__school-menu" id="workspace-school-menu" role="menu" aria-label="Select school">
              <Link href="/dashboard" role="menuitem" className={!activeSchoolId ? 'is-selected' : ''} onClick={() => setSchoolMenuOpen(false)}>Personal Dashboard</Link>
              <strong className="css-auth-workspace__dropdown-title">Your schools</strong>
              {memberships.length ? memberships.map((membership) => { const id = membership.school?.public_id; return <button type="button" role="menuitem" key={membership.public_id || id} className={id === activeSchoolId ? 'is-selected' : ''} disabled={switchBusy || !id} onClick={() => void switchSchool(id)}>{membership.school?.name || 'School'}{id === activeSchoolId && <span aria-hidden="true">✓</span>}</button>; }) : <p className="css-auth-workspace__dropdown-empty">No active school memberships found.</p>}
              {personalMode && <><button type="button" role="menuitem" onClick={() => { setSchoolMenuOpen(false); onCreateSchool ? onCreateSchool() : router.push('/dashboard?create-school=1'); }}>Create a school</button><button type="button" role="menuitem" onClick={() => { setSchoolMenuOpen(false); onJoinSchool ? onJoinSchool() : router.push('/dashboard?join=1'); }}>Join a school</button></>}
            </div>}
          </div>}
          <div className="css-auth-workspace__account-wrap">
            <button type="button" className={`css-auth-workspace__notification${personalMode ? ' is-unavailable' : ''}`} aria-label={personalMode ? 'Notifications unavailable' : 'Notifications'} aria-haspopup={personalMode ? undefined : 'dialog'} aria-expanded={personalMode ? undefined : notificationOpen} onClick={personalMode ? undefined : toggleNotifications}><BellIcon /></button>{!personalMode && notificationOpen && <div className="css-auth-workspace__dropdown css-auth-workspace__notification-panel" role="dialog" aria-label="Notifications"><strong className="css-auth-workspace__dropdown-title">Notifications</strong>{notificationState.status === 'loading' && <p className="css-auth-workspace__dropdown-empty">Loading notifications…</p>}{notificationState.status === 'unavailable' && <p className="css-auth-workspace__dropdown-empty">{notificationState.message}</p>}{notificationState.status === 'error' && <p className="css-auth-workspace__dropdown-empty">{notificationState.message}</p>}{notificationState.status === 'ready' && !notificationState.items.length && <p className="css-auth-workspace__dropdown-empty">No notifications to show.</p>}{notificationState.status === 'ready' && notificationState.items.map((item) => <article key={item.id}><strong>{item.channel || 'Notification'} · {item.status || 'pending'}</strong><small>{item.sent_at || item.queued_at || 'No timestamp available'}</small></article>)}</div>}
            <span className="css-auth-workspace__separator" aria-hidden="true" />
            <button type="button" className="css-auth-workspace__account-trigger" aria-haspopup="menu" aria-expanded={accountMenuOpen} aria-controls="workspace-account-menu" onClick={() => { setAccountMenuOpen((open) => !open); setSchoolMenuOpen(false); setNotificationOpen(false); }}><span className="css-auth-workspace__avatar" aria-hidden="true">{initials(userName)}</span><span className="css-auth-workspace__user"><strong>{userName || 'Account'}</strong><small>{accountRoleLabel}</small></span><ChevronIcon /></button>
            {accountMenuOpen && <div className="css-auth-workspace__dropdown css-auth-workspace__account-menu" id="workspace-account-menu" role="menu" aria-label="Account menu"><div className="css-auth-workspace__account-summary"><strong>{userName || 'Account'}</strong><small>{personalMode ? 'Personal account' : (activeMembership?.school?.name || schoolName || 'Your school')}</small></div><button type="button" role="menuitem" onClick={() => void logout()}>Log out</button></div>}
          </div>
        </div>
      </header>
      {switchError && <p className="css-auth-workspace__switch-error" role="alert">{switchError}</p>}
      {children}
      <SessionExpiryOverlay />
      {personalMode && <nav className="css-auth-workspace__mobile-nav" aria-label="Mobile personal navigation"><Link href="/dashboard" className={activeItem === 'Home' ? 'is-active' : ''}><span aria-hidden="true">⌂</span>Dashboard</Link><Link href="/dashboard/schools" className={activeItem === 'My Schools' ? 'is-active' : ''}><span aria-hidden="true">▦</span>My Schools</Link><Link href="/dashboard?join=1" onClick={onJoinSchool ? (event) => { event.preventDefault(); onJoinSchool(); } : undefined}><span aria-hidden="true">＋</span>Join</Link><Link href="/dashboard/requests" className={activeItem === 'Requests' ? 'is-active' : ''}><span aria-hidden="true">◷</span>Requests</Link><Link href="/dashboard/profile" className={activeItem === 'Profile' ? 'is-active' : ''}><span aria-hidden="true">♙</span>Profile</Link></nav>}
    </div>
  </div>;
}

function SetupCenterContent({ data, onboarding, review }) {
  const items = data.items || [];
  const onboardingStepKeys = ['profile', 'session', 'classes-subjects', 'subject-offerings', 'assessment-schemes', 'review'];
  const academicTotal = onboardingStepKeys.length;
  const academicCompleted = onboardingStepKeys.filter((key) => onboarding?.steps?.[key] === 'VALID').length;
  const academicPercentage = academicTotal ? Math.round((academicCompleted / academicTotal) * 100) : 0;
  const title = academicCompleted > 0 ? content.title : 'Get your school ready';
  const trackedLabel = `${academicCompleted} of ${academicTotal} onboarding steps completed (${academicPercentage}%)`;
  const departmentState = departmentSetupStatus(onboarding);
  return <main className="css-setup-center" aria-label="School Setup Center"><section className="css-setup-center__hero"><div><h1>{title}</h1><p>{content.subtitle}</p></div><div className="css-setup-center__illustration" aria-hidden="true"><span className="css-setup-center__screen"><b>Clicks</b><i>School setup</i><em>{academicPercentage}% complete</em></span><span className="css-setup-center__plant" /></div></section><section className="css-setup-center__progress" aria-labelledby="setup-progress-heading"><div><h2 id="setup-progress-heading">Onboarding progress</h2><strong>{trackedLabel}</strong></div><div className="css-setup-center__bar" role="progressbar" aria-label="Completed onboarding steps" aria-valuenow={academicPercentage} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${academicPercentage}%` }} /></div><p className="css-setup-center__notice">Progress reflects the completed Setup Center onboarding steps.</p></section><section className="css-setup-center__prerequisites" aria-labelledby="setup-prerequisites-heading"><div><h2 id="setup-prerequisites-heading">School prerequisites</h2><p>Configure these before creating staff profiles.</p></div><article className={`css-setup-center__task ${departmentState.status === 'COMPLETED' ? 'is-complete' : ''}`}><div className="css-setup-center__task-top"><span className="css-setup-center__number">✓</span><span className={`css-setup-center__status status-${departmentState.status.toLowerCase()}`}>{statusLabel(departmentState.status)}</span></div><h3>School Departments</h3><p>Select the system departments your school will use. Custom department management will be available later in the workspace.</p><Link href="/dashboard/setup/departments" className="css-setup-center__action">{departmentState.status === 'COMPLETED' ? 'Update Selection' : 'Choose Departments'} <span aria-hidden="true">→</span></Link></article></section><section className="css-setup-center__tasks" aria-label="Choose a setup task">{content.steps.map((step, index) => { const state = statusFor(step, items, onboarding, review); const action = state.status === 'COMPLETED' ? 'Update Details' : state.status === 'IN_PROGRESS' ? 'Continue Setup' : 'Start Setup'; const canOpen = Boolean(taskMap[step.id].route) && state.status !== 'BLOCKED'; return <article key={step.id} className={`css-setup-center__task ${state.status === 'COMPLETED' ? 'is-complete' : ''}`}><div className="css-setup-center__task-top"><span className="css-setup-center__number">{index + 1}</span><span className={`css-setup-center__status status-${state.status.toLowerCase()}`}>{statusLabel(state.status)}</span></div><h3>{step.title}</h3><p>{step.description}</p>{canOpen ? <Link href={taskMap[step.id].route} className="css-setup-center__action">{action} <span aria-hidden="true">→</span></Link> : <p className="css-setup-center__blocked">{state.reason || 'This task is not available yet.'}</p>}</article>; })}</section><aside className="css-setup-center__guide"><div><strong>Setup guide</strong><p>Complete the available tasks first. Department selection is required before staff setup can be completed.</p></div><span aria-hidden="true">⌁</span></aside></main>;
}

export default function SetupCenter() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', data: null, onboarding: null, review: null, workspaceCapabilities: [], message: '' });
  const [retryKey, setRetryKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [identity, setIdentity] = useState({ schoolName: '', userName: '' });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState({ status: 'loading', data: null, onboarding: null, review: null, workspaceCapabilities: [], message: '' });
      try {
        const token = await requireAccessToken();
        const context = await resolveSchoolContext(token);
        if (context.kind === 'error') throw new Error(context.response.status === 403 ? 'FORBIDDEN' : 'CONTEXT_UNAVAILABLE');
        if (context.kind === 'multiple') throw new Error('MULTIPLE_SCHOOLS');
        if (context.kind !== 'selected') throw new Error('NO_SCHOOL');
        const contextData = context.data;
        const schoolId = contextData.school_id;
        if (!schoolId) throw new Error('NO_SCHOOL');
        setIdentity((current) => ({ ...current, schoolName: contextData.school_name || '' }));
        const meResponse = await authenticatedRequest('/auth/me', token);
        if (meResponse.ok) {
          const meData = (await meResponse.json())?.data || {};
          setIdentity((current) => ({ ...current, userName: meData.name || '' }));
        }
        const [onboardingResponse, reviewResponse, response, workspaceResponse] = await Promise.all([
          authenticatedRequest('/me/onboarding', token),
          authenticatedRequest('/me/onboarding/review', token),
          authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/setup`, token),
          authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/admin-workspace`, token),
        ]);
        const onboarding = onboardingResponse.ok ? (await onboardingResponse.json())?.data || null : null;
        const review = reviewResponse.ok ? (await reviewResponse.json())?.data || null : null;
        const workspace = workspaceResponse.ok ? (await workspaceResponse.json())?.data || null : null;
        if (onboarding?.status === 'COMPLETED') {
          router.replace('/dashboard/workspace');
          return;
        }
        if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'SETUP_UNAVAILABLE');
        const data = (await response.json())?.data;
        if (!data || !Array.isArray(data.items)) throw new Error('SETUP_UNAVAILABLE');
        if (!cancelled) setState({ status: 'ready', data, onboarding, review, workspaceCapabilities: workspace?.access?.capabilities || [], message: '' });
      } catch (error) {
        if (error instanceof SessionExpiredError) {
          router.replace('/login?reason=session_expired');
          return;
        }
        if (!cancelled) setState({ status: 'error', data: null, onboarding: null, review: null, workspaceCapabilities: [], message: error.message === 'NO_SCHOOL' ? 'No active school is available for this account.' : error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening Setup Center.' : error.message === 'FORBIDDEN' ? 'You do not have permission to view this school setup.' : 'We could not load this school’s setup progress. Try again.' });
      }
    }
    load();
    return () => { cancelled = true; };
  }, [retryKey, router]);

  const body = useMemo(() => {
    if (state.status === 'loading') return <main className="css-setup-center css-setup-center--state" aria-busy="true"><p>Loading your school setup…</p></main>;
    if (state.status === 'error') return <main className="css-setup-center css-setup-center--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => setRetryKey((key) => key + 1)}>Try again</button></main>;
    return <SetupCenterContent data={state.data} onboarding={state.onboarding} review={state.review} />;
  }, [state]);
  const progressLabel = state.onboarding ? `${['profile', 'session', 'classes-subjects', 'subject-offerings', 'assessment-schemes', 'review'].filter((key) => state.onboarding.steps?.[key] === 'VALID').length}/6` : '—';
  return <WorkspaceShell schoolName={identity.schoolName} userName={identity.userName} progressLabel={progressLabel} setupCompleted={state.onboarding ? state.onboarding.status === 'COMPLETED' : null} workspaceCapabilities={state.workspaceCapabilities} activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={() => setMenuOpen((open) => !open)} hideSidebar>{body}</WorkspaceShell>;
}
