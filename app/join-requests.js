'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

export default function JoinRequestsScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', schoolId: '', schoolName: '', requests: [], message: '' });
  const [busy, setBusy] = useState('');

  async function load() {
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error('SELECT_SCHOOL');
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/join-requests`, token);
      if (!response.ok) throw new Error(response.status === 403 ? 'FORBIDDEN' : 'LOAD');
      const data = (await response.json())?.data || {};
      setState({ status: 'ready', schoolId: context.data.school_id, schoolName: context.data.school_name || '', requests: Array.isArray(data.requests) ? data.requests : [], message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: error.message === 'SELECT_SCHOOL' ? 'Select a school before reviewing join requests.' : error.message === 'FORBIDDEN' ? 'You do not have permission to review join requests.' : 'We could not load join requests.' }));
    }
  }
  useEffect(() => { void load(); }, []);

  async function decide(request, decision) {
    if (busy) return;
    const reason = decision === 'reject' ? window.prompt('Reason for rejecting this request') || '' : '';
    if (decision === 'reject' && !reason.trim()) return;
    setBusy(request.id);
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/join-requests/${encodeURIComponent(request.id)}/${decision}`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: decision === 'reject' ? JSON.stringify({ reason: reason.trim() }) : undefined });
      if (!response.ok) throw new Error('DECISION');
      await load();
    } catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else setState((current) => ({ ...current, message: 'The request could not be updated. Reload and try again.' })); } finally { setBusy(''); }
  }

  const body = state.status === 'loading' ? <main className="css-onb010 css-onb010--state" aria-busy="true">Loading join requests…</main> : state.status === 'error' ? <main className="css-onb010 css-onb010--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main> : <main className="css-onb010" aria-labelledby="join-requests-title"><header className="css-onb010__header"><div><p className="css-onb010__crumb"><a href="/dashboard/setup/staff">Staff &amp; Permissions</a> / Join Requests</p><h1 id="join-requests-title">Join Requests</h1><p>Review requests before granting school access.</p></div></header>{state.message && <p className="css-onb010__notice" role="alert">{state.message}</p>}<section className="css-onb010__panel css-onb010__join-requests">{state.requests.length ? state.requests.map((request) => <article key={request.id}><div><strong>{request.applicant?.name || 'Account holder'}</strong><span>{request.request_type} · {request.role}</span><small>{request.status}{request.created_at ? ` · ${new Date(request.created_at).toLocaleString()}` : ''}</small></div>{request.status === 'pending' && <div className="css-onb010__row-actions"><button type="button" disabled={Boolean(busy)} onClick={() => void decide(request, 'approve')}>Approve</button><button type="button" disabled={Boolean(busy)} onClick={() => void decide(request, 'reject')}>Reject</button></div>}</article>) : <p>No join requests found for this school.</p>}</section></main>;
  return <WorkspaceShell schoolName={state.schoolName} activeItem="Staff">{body}</WorkspaceShell>;
}
