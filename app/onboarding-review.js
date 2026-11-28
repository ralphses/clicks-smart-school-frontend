'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const sections = [
  { key: 'profile', title: 'School Profile & Branding', route: '/dashboard/setup/profile', summary: (value) => value?.school_name || 'School details and branding' },
  { key: 'academic', title: 'Academic Session & Terms', route: '/dashboard/setup/session', summary: (value) => value?.name ? `${value.name} · ${value.term_count || 0} term${value.term_count === 1 ? '' : 's'}` : 'School calendar and term dates' },
  { key: 'classes', title: 'Classes & Subjects', route: '/dashboard/setup/classes', summary: (value) => value ? `${value.level_count || 0} levels · ${value.class_arm_count || 0} class arms · ${value.subject_count || 0} subjects · ${value.offering_count || 0} offerings` : 'Classes, subjects and offerings' },
  { key: 'subject_offerings', title: 'Subject Offerings', route: '/dashboard/setup/offerings', summary: (value) => value ? `${value.count || 0} active offering${value.count === 1 ? '' : 's'}` : 'Subjects assigned to class arms and terms' },
  { key: 'assessment_schemes', title: 'CA & Exam Setup', route: '/dashboard/setup/assessments', summary: (value) => value ? `${value.count || 0} assessment scheme${value.count === 1 ? '' : 's'} configured` : 'Assessment components for each subject offering' },
];

function safeIdempotencyKey() {
  const value = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `onboarding-complete-${value}`.slice(0, 128);
}

function statusLabel(status) {
  return status === 'ready' ? 'Complete' : status === 'invalid' ? 'Needs attention' : status === 'unavailable' ? 'Unavailable' : 'Incomplete';
}

function statusClass(status) {
  return status === 'ready' ? 'is-ready' : status === 'invalid' ? 'is-invalid' : status === 'unavailable' ? 'is-unavailable' : 'is-missing';
}

export default function OnboardingReview() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [identity, setIdentity] = useState({ schoolName: '', userName: '' });
  const [state, setState] = useState({ status: 'loading', review: null, message: '' });
  const [notice, setNotice] = useState({ tone: '', text: '' });
  const [busy, setBusy] = useState('');
  const [openSection, setOpenSection] = useState('profile');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmRef = useRef(null);
  const confirmTriggerRef = useRef(null);

  async function load() {
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind === 'multiple') throw new Error('MULTIPLE_SCHOOLS');
      if (context.kind !== 'selected') throw new Error(context.kind === 'none' ? 'NO_SCHOOL' : 'CONTEXT_UNAVAILABLE');
      const [meResponse, reviewResponse] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest('/me/onboarding/review', token)]);
      const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
      const payload = await reviewResponse.json().catch(() => ({}));
      if (!reviewResponse.ok) throw Object.assign(new Error(reviewResponse.status === 403 ? 'FORBIDDEN' : 'REVIEW_UNAVAILABLE'), { status: reviewResponse.status });
      setIdentity({ schoolName: context.data.school_name || '', userName: me.name || '' });
      setState({ status: 'ready', review: payload.data || null, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      const message = error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening Review & Complete.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening Review & Complete.' : error.message === 'FORBIDDEN' ? 'You do not have permission to review this school setup.' : 'We could not load the setup review. Please try again.';
      setState({ status: 'error', review: null, message });
    }
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!confirmOpen) return undefined;
    confirmRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        setConfirmOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = confirmRef.current?.closest('[role="dialog"]');
      if (!dialog) return;
      const focusable = [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])')];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      confirmTriggerRef.current?.focus();
    };
  }, [confirmOpen, busy]);

  async function saveDraft() {
    if (busy || !state.review) return;
    setBusy('draft'); setNotice({ tone: '', text: '' });
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/onboarding/review/draft', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: state.review.version, review_revision: state.review.review_revision }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 409 ? 'This review changed elsewhere. Reload and try again.' : response.status === 429 ? 'Too many save attempts. Please wait and try again.' : 'We could not save this review draft right now.');
      setState({ status: 'ready', review: payload.data || state.review, message: '' });
      setNotice({ tone: 'success', text: 'Review checkpoint saved.' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setNotice({ tone: 'error', text: error.message || 'We could not save this review draft right now.' });
    } finally { setBusy(''); }
  }

  async function complete() {
    if (busy || !state.review?.ready_to_complete) return;
    setConfirmOpen(false); setBusy('complete'); setNotice({ tone: '', text: '' });
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/onboarding/complete', token, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': safeIdempotencyKey() }, body: JSON.stringify({ version: state.review.version, review_revision: state.review.review_revision }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const details = payload?.error?.details;
        const requirements = Array.isArray(details?.requirements) ? details.requirements.join(', ') : '';
        const text = response.status === 409 ? 'This review changed elsewhere. Reload the review and try again.' : response.status === 422 ? (requirements || 'Some setup requirements are still incomplete.') : response.status === 429 ? 'Too many completion attempts. Please wait and try again.' : 'We could not complete school setup right now.';
        throw new Error(text);
      }
      if (payload?.data?.status !== 'COMPLETED') throw new Error('The server did not confirm completion. Please reload and try again.');
      setNotice({ tone: 'success', text: 'School setup completed successfully.' });
      setState((current) => ({ ...current, review: { ...current.review, completed: true } }));
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setNotice({ tone: 'error', text: error.message || 'We could not complete school setup right now.' });
    } finally { setBusy(''); }
  }

  const review = state.review;
  const requirementList = useMemo(() => review?.requirements || [], [review]);
  const progress = review?.progress || { complete_count: 0, known_count: 0 };
  const shell = (children) => <WorkspaceShell schoolName={identity.schoolName} userName={identity.userName} progressLabel="—" activeItem="Setup Center" menuOpen={menuOpen} onMenuToggle={() => setMenuOpen((open) => !open)}>{children}</WorkspaceShell>;

  if (state.status === 'loading') return shell(<main className="css-review-state" aria-busy="true"><p>Loading your setup review…</p></main>);
  if (state.status === 'error') return shell(<main className="css-review-state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main>);
  if (review?.completed) return shell(<main className="css-review-page" aria-labelledby="css-review-title"><section className="css-review-success"><div className="css-review-success__icon" aria-hidden="true">✓</div><h1 id="css-review-title">School Setup Completed!</h1><p>Your school setup has been finalized. You can now continue in the admin workspace.</p><button type="button" className="css-review-primary" onClick={() => router.replace('/dashboard/workspace')}>Go to Admin Workspace <span aria-hidden="true">→</span></button></section></main>);

  return shell(<main className="css-review-page" aria-labelledby="css-review-title">
    <div className="css-review-breadcrumb"><button type="button" onClick={() => router.push('/dashboard/setup')}>← Setup Center</button><span aria-hidden="true">›</span><strong>Review &amp; Complete</strong></div>
    <section className="css-review-card">
      <header className="css-review-heading"><div><h1 id="css-review-title">Review &amp; Complete</h1><p>Review your school setup details, resolve outstanding items and finish onboarding.</p></div><span className={`css-review-readiness ${review?.ready_to_complete ? 'is-ready' : ''}`}>{review?.ready_to_complete ? 'Ready to complete' : 'Setup in progress'}</span></header>
      {notice.text && <div className={`css-review-notice css-review-notice--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'} aria-live="polite">{notice.text}</div>}
      <section className="css-review-progress" aria-label="Setup progress"><div><h2>Setup Progress</h2><strong>{progress.known_count ? `${progress.complete_count} of ${progress.known_count} confirmed setup areas complete` : 'Progress is loading'}</strong></div><div className="css-review-progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax={progress.known_count || 1} aria-valuenow={progress.complete_count || 0}><span style={{ width: `${progress.known_count ? Math.round((progress.complete_count / progress.known_count) * 100) : 0}%` }} /></div><p>Finance setup progress is not exposed by the current backend and is shown separately as unavailable.</p></section>
      {requirementList.length > 0 && <section className="css-review-requirements" aria-labelledby="css-review-requirements-title"><h2 id="css-review-requirements-title">Complete these items first</h2><ul>{requirementList.map((item) => <li key={`${item.code}-${item.step}`}>{item.message}</li>)}</ul></section>}
      <section className="css-review-sections" aria-label="Setup readiness">{sections.map((section) => { const item = review?.sections?.[section.key] || {}; const status = item.status || 'missing'; const expanded = openSection === section.key; const panelId = `css-review-panel-${section.key}`; return <article key={section.key} className={`css-review-section ${statusClass(status)}`}><button type="button" className="css-review-section__toggle" aria-expanded={expanded} aria-controls={panelId} onClick={() => setOpenSection(expanded ? '' : section.key)}><span className="css-review-section__icon" aria-hidden="true">{status === 'ready' ? '✓' : status === 'unavailable' ? '!' : '○'}</span><span><strong>{section.title}</strong><small>{section.summary(item)}</small></span><span className="css-review-section__status">{statusLabel(status)}</span><span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span></button>{expanded && <div id={panelId} className="css-review-section__details"><p>{section.summary(item)}</p><button type="button" onClick={() => router.push(section.route)}>Review details <span aria-hidden="true">→</span></button></div>}</article>; })}</section>
      <footer className="css-review-footer"><button type="button" onClick={() => router.push('/dashboard/setup')}>Back</button><button type="button" onClick={() => void saveDraft()} disabled={Boolean(busy) || !review}>{busy === 'draft' ? 'Saving…' : 'Save as Draft'}</button><button type="button" ref={confirmTriggerRef} className="css-review-primary" onClick={() => setConfirmOpen(true)} disabled={Boolean(busy) || !review?.ready_to_complete}>{busy === 'complete' ? 'Completing…' : 'Complete Setup & Publish →'}</button></footer>
    </section>
    {confirmOpen && <div className="css-review-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmOpen(false); }}><section className="css-review-dialog" role="dialog" aria-modal="true" aria-labelledby="css-review-confirm-title"><h2 id="css-review-confirm-title">Complete setup?</h2><p>The backend will finalize onboarding and mark the school setup ready. It will not activate academic calendars, payment settings, or unrelated workflows.</p><div><button type="button" ref={confirmRef} onClick={() => setConfirmOpen(false)} disabled={Boolean(busy)}>Cancel</button><button type="button" className="css-review-primary" onClick={() => void complete()} disabled={Boolean(busy)}>Complete Setup &amp; Publish</button></div></section></div>}
  </main>);
}
