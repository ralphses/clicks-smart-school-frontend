'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { authenticatedRequest, requireAccessToken, SessionExpiredError } from './auth-client';

const ROLE_COPY = {
  student: { title: 'Join as a Student', description: 'Accept an invitation from a school to join as a student.', empty: 'No student invitations yet', helper: 'Ask your school to send you a student invitation.', accept: 'Accept & Join', image: '/assets/onboarding/desktop-photo-crop-from-approved.png', decline: false },
  staff: { title: 'Join as Staff', description: 'Accept an invitation from a school to join as a staff member.', empty: 'No staff invitations yet', helper: 'Ask your school administrator to send you a staff invitation.', accept: 'Accept & Join', image: '/assets/onboarding/login-school-admin-photo-crop.png', decline: true },
  parent: { title: 'Join as a Parent', description: 'Accept an invitation to link your child and stay connected with their school.', empty: 'No parent invitations yet', helper: 'Ask your child’s school to send you a parent invitation.', accept: 'Accept & Link', image: '/assets/onboarding/desktop-photo-crop-from-approved.png', decline: true },
};

function messageFor(response, payload) {
  if (response.status === 401) return 'Your session has expired. Please sign in again.';
  if (response.status === 404 || response.status === 410) return 'This invitation is no longer available.';
  if (response.status === 422) return Object.values(payload?.error?.details || {})[0]?.[0] || 'Please review the invitation details.';
  return payload?.error?.message || 'We could not complete that invitation action.';
}

export default function InvitationModal({ open, initialRole = 'student', onClose, onChanged, onSessionExpired }) {
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState('loading');
  const [invitations, setInvitations] = useState([]);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  const [codeId, setCodeId] = useState('');
  const [code, setCode] = useState('');
  const dialogRef = useRef(null);
  const openerRef = useRef(null);
  const copy = ROLE_COPY[role];
  const visible = useMemo(() => invitations.filter((item) => (item.kind === role || item.request_type === role) && (!item.status || item.status === 'pending')), [invitations, role]);

  useEffect(() => {
    if (!open) return undefined;
    openerRef.current = document.activeElement;
    document.body.classList.add('css-modal-open');
    const focusTimer = window.setTimeout(() => dialogRef.current?.querySelector('button,input')?.focus(), 0);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = [...dialogRef.current.querySelectorAll('button,input,[href]')].filter((element) => !element.disabled);
      if (!focusables.length) return;
      const first = focusables[0]; const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { window.clearTimeout(focusTimer); document.body.classList.remove('css-modal-open'); document.removeEventListener('keydown', onKeyDown); openerRef.current?.focus?.(); };
  }, [open]);

  useEffect(() => {
    if (open) { setRole(initialRole); setStatus('loading'); setMessage(''); setCodeId(''); setCode(''); void load(); }
  }, [open, initialRole]);

  async function load() {
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/invitations', token);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setStatus('error'); setMessage(messageFor(response, payload)); return; }
      setInvitations(Array.isArray(payload?.data?.invitations) ? payload.data.invitations : []); setStatus('ready'); setMessage('');
    } catch (error) {
      if (error instanceof SessionExpiredError) { onSessionExpired?.(); return; }
      setStatus('error'); setMessage('Invitations are temporarily unavailable. Please retry.');
    }
  }

  async function mutate(invitation, action) {
    if (busyId) return;
    if (action === 'decline' && !window.confirm('Decline this invitation?')) return;
    if (invitation.acceptance_method === 'guardian_code' && action === 'accept' && codeId !== invitation.id) { setCodeId(invitation.id); return; }
    setBusyId(invitation.id); setMessage('');
    try {
      const token = await requireAccessToken();
      const body = invitation.acceptance_method === 'guardian_code' && action === 'accept' ? { code } : undefined;
      const response = await authenticatedRequest(`/me/invitations/${encodeURIComponent(invitation.id)}/${action}`, token, { method: 'POST', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(messageFor(response, payload)); return; }
      setInvitations((current) => current.filter((item) => item.id !== invitation.id)); setCodeId(''); setCode(''); setMessage(action === 'accept' ? 'Invitation accepted. Your dashboard is refreshing.' : 'Invitation declined.');
      await onChanged?.();
    } catch (error) {
      if (error instanceof SessionExpiredError) { onSessionExpired?.(); return; }
      setMessage('We could not reach the invitation service. Please retry.');
    } finally { setBusyId(''); }
  }

  if (!open) return null;
  return <div className="css-invitation-modal__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section ref={dialogRef} className="css-invitation-modal" role="dialog" aria-modal="true" aria-labelledby="invitation-modal-title"><aside className="css-invitation-modal__intro" style={{ backgroundImage: `url(${copy.image})` }}><div><strong>Clicks Smart Schools</strong><h2>{copy.title}</h2><p>{copy.description}</p></div></aside><div className="css-invitation-modal__body"><header><div><div className="css-invitation-modal__roles" role="tablist" aria-label="Invitation type"><button type="button" role="tab" aria-selected={role === 'student'} onClick={() => setRole('student')}>Student</button><button type="button" role="tab" aria-selected={role === 'staff'} onClick={() => setRole('staff')}>Staff</button><button type="button" role="tab" aria-selected={role === 'parent'} onClick={() => setRole('parent')}>Parent</button></div><h1 id="invitation-modal-title">{copy.title}</h1><p>{copy.description}</p></div><button type="button" className="css-invitation-modal__close" onClick={onClose} aria-label="Close invitation dialog">×</button></header>{message && <p className="css-invitation-modal__message" role="status" aria-live="polite">{message}</p>}{status === 'loading' && <div className="css-invitation-modal__state" aria-busy="true">Loading invitations…</div>}{status === 'error' && <div className="css-invitation-modal__state" role="alert"><p>{message}</p><button type="button" onClick={() => { setStatus('loading'); void load(); }}>Retry</button></div>}{status === 'ready' && !visible.length && <div className="css-invitation-modal__state"><strong>{copy.empty}</strong><p>{copy.helper}</p></div>}{status === 'ready' && visible.length > 0 && <div className="css-invitation-modal__list">{visible.map((invitation) => <article key={invitation.id} className="css-invitation-modal__card"><div><h3>{invitation.school?.name || 'School invitation'}</h3>{role === 'staff' && <><p>{invitation.staff?.name || invitation.name || 'Staff invitation'}{invitation.job_title ? ` · ${invitation.job_title}` : ''}</p>{invitation.department?.name && <small>{invitation.department.name}{invitation.department.code ? ` (${invitation.department.code})` : ''}</small>}{Array.isArray(invitation.roles) && invitation.roles.length > 0 && <small>Roles: {invitation.roles.map((item) => item.label).join(', ')}</small>}</>}{role !== 'staff' && <p>{invitation.role?.label || copy.title}{invitation.student?.name ? ` · ${invitation.student.name}` : ''}</p>}<small>{invitation.expires_at ? `Expires ${new Date(invitation.expires_at).toLocaleDateString()}` : 'Invitation available'}</small></div>{codeId === invitation.id && <input className="css-invitation-modal__code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Verification code" aria-label="Parent invitation verification code" />}{invitation.allowed_actions?.includes('decline') && copy.decline && <button type="button" className="css-invitation-modal__decline" onClick={() => void mutate(invitation, 'decline')} disabled={busyId === invitation.id}>{busyId === invitation.id ? 'Working…' : 'Decline'}</button>}<button type="button" onClick={() => void mutate(invitation, 'accept')} disabled={busyId === invitation.id}>{busyId === invitation.id ? 'Working…' : (codeId === invitation.id ? 'Confirm & Link' : copy.accept)}</button></article>)}</div>}<footer><span>Only invitations issued by an authorized school administrator can grant access.</span><button type="button" className="css-invitation-modal__cancel" onClick={onClose}>Close</button></footer></div></section></div>;
}
