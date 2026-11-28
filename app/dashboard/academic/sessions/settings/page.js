'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceShell } from '../../../../setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from '../../../../auth-client';

export default function AcademicSessionSettingsPage() {
  const router = useRouter();
  const [state, setState] = useState({ schoolName: '', userName: '', capabilities: [] });
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await requireAccessToken();
        const context = await resolveSchoolContext(token);
        if (context.kind !== 'selected') return;
        const [meResponse, workspaceResponse] = await Promise.all([authenticatedRequest('/auth/me', token), authenticatedRequest(`/schools/${encodeURIComponent(context.data.school_id)}/admin-workspace`, token)]);
        if (cancelled) return;
        const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
        const workspace = workspaceResponse.ok ? ((await workspaceResponse.json())?.data || {}) : {};
        setState({ schoolName: context.data.school_name || '', userName: me.name || '', capabilities: workspace.access?.capabilities || [] });
      } catch (error) {
        if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [router]);
  return <WorkspaceShell schoolName={state.schoolName} userName={state.userName} activeItem="Academic Management" workspaceCapabilities={state.capabilities}><main className="css-academic-sessions css-academic-sessions--state"><div className="css-academic-sessions__breadcrumb"><Link href="/dashboard/academic">Academic Management</Link><span aria-hidden="true">→</span><strong>Session Settings</strong></div><section className="css-academic-sessions__unavailable"><h1>Session Settings</h1><p>Session settings are not available for this school yet. Academic session lifecycle and term configuration remain available from Academic Sessions.</p><Link href="/dashboard/academic/sessions">Back to Academic Sessions</Link></section></main></WorkspaceShell>;
}
