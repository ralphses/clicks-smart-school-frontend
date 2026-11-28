'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

export default function PersonalProfileScreen() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', profile: null, memberships: [], message: '' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setState((current) => ({ ...current, status: 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/profile', token);
      const membershipsResponse = await authenticatedRequest('/me/memberships?per_page=100', token);
      if (!response.ok || !membershipsResponse.ok) throw new Error('LOAD');
      const profile = (await response.json())?.data || null;
      const memberships = (await membershipsResponse.json())?.data?.memberships || [];
      if (!profile) throw new Error('LOAD');
      setName(profile.name || '');
      setState({ status: 'ready', profile, memberships: Array.isArray(memberships) ? memberships : [], message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: 'We could not load your profile. Please try again.' }));
    }
  }

  useEffect(() => { void load(); }, []);

  async function save(event) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setState((current) => ({ ...current, message: '' }));
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/profile', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) });
      if (!response.ok) throw new Error('SAVE');
      const profile = (await response.json())?.data || null;
      setState((current) => ({ ...current, status: 'ready', profile, message: 'Profile updated successfully.' }));
    } catch (error) {
      if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired');
      else setState((current) => ({ ...current, message: 'We could not save your profile. Check the name and try again.' }));
    } finally { setBusy(false); }
  }

  const body = state.status === 'loading' ? <main className="css-personal-profile css-dashboard--state" aria-busy="true"><p>Loading your profile…</p></main> : state.status === 'error' ? <main className="css-personal-profile css-dashboard--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main> : <main className="css-personal-profile" aria-labelledby="personal-profile-title"><header><p className="css-personal-list__eyebrow">Personal workspace</p><h1 id="personal-profile-title">Profile</h1><p>Manage the basic details for your personal Clicks Smart Schools account.</p></header>{state.message && <p className="css-personal-list__message" role="status">{state.message}</p>}<section className="css-personal-profile__card"><form onSubmit={save}><label htmlFor="personal-name">Full name</label><input id="personal-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={160} required /><button type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save changes'}</button></form><div className="css-personal-profile__contacts"><h2>Verified contacts</h2>{state.profile?.contacts?.length ? state.profile.contacts.map((contact) => <div key={contact.type}><strong>{contact.type === 'email' ? 'Email address' : 'Phone number'}</strong><span>{contact.verified ? 'Verified' : 'Not verified'}{contact.is_primary ? ' · Primary' : ''}</span></div>) : <p>No contact metadata is available.</p>}</div></section></main>;
  return <WorkspaceShell mode="personal" userName={state.profile?.name || name} memberships={state.memberships} activeItem="Profile">{body}</WorkspaceShell>;
}
