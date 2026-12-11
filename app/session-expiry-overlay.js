'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getAccessTokenExpiry,
  getAccessToken,
  logoutBrowserSession,
  refreshBrowserSession,
  subscribeToAuthEvents,
} from './auth-client';

const WARNING_WINDOW_MS = 60 * 1000;

function formatCountdown(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return { minutes, seconds, totalSeconds };
}

function ClockIcon() {
  return <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="34" r="18" /><path d="M32 25v10l7 4M25 10h14M29 6h6" /><path d="m48 17 4-4M16 17l-4-4" /></svg>;
}

export default function SessionExpiryOverlay() {
  const router = useRouter();
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const signingOutRef = useRef(false);
  const syncRefreshRef = useRef(false);
  const [state, setState] = useState({ phase: 'idle', expiresAt: 0, remaining: 0, error: '' });

  async function signOut(reason = 'logout') {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setState((current) => ({ ...current, phase: 'signing-out' }));
    await logoutBrowserSession(getAccessToken());
    router.replace(reason === 'expired' ? '/login?reason=session_expired' : '/login');
  }

  function reconcile() {
    const expiresAt = getAccessTokenExpiry();
    const remaining = expiresAt - Date.now();
    if (!expiresAt) {
      setState({ phase: 'idle', expiresAt: 0, remaining: 0, error: '' });
      return;
    }
    if (remaining <= 0) {
      void signOut('expired');
      return;
    }
    setState((current) => ({
      ...current,
      phase: current.phase === 'refreshing' ? 'refreshing' : (remaining <= WARNING_WINDOW_MS ? 'warning' : 'idle'),
      expiresAt,
      remaining,
    }));
  }

  useEffect(() => {
    reconcile();
    const timer = window.setInterval(reconcile, 250);
    const onResume = () => reconcile();
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    const unsubscribe = subscribeToAuthEvents((event) => {
      if (event.type === 'logout') {
        setState({ phase: 'idle', expiresAt: 0, remaining: 0, error: '' });
        if (!signingOutRef.current) router.replace('/login?reason=session_expired');
        return;
      }
      if (event.type === 'refresh-committed' && getAccessToken() && !syncRefreshRef.current) {
        syncRefreshRef.current = true;
        void refreshBrowserSession({ broadcast: false }).finally(() => {
          syncRefreshRef.current = false;
          reconcile();
        });
        return;
      }
      reconcile();
    });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (state.phase !== 'warning' && state.phase !== 'refreshing') {
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) previousFocusRef.current.focus();
      previousFocusRef.current = null;
      return undefined;
    }
    previousFocusRef.current = document.activeElement;
    window.requestAnimationFrame(() => dialogRef.current?.querySelector('button')?.focus());
    return undefined;
  }, [state.phase]);

  async function keepSignedIn() {
    if (state.phase === 'refreshing' || signingOutRef.current) return;
    const previousExpiry = getAccessTokenExpiry();
    setState((current) => ({ ...current, phase: 'refreshing', error: '' }));
    try {
      const response = await refreshBrowserSession();
      const nextExpiry = getAccessTokenExpiry();
      if (response.ok && nextExpiry > Date.now() && nextExpiry > previousExpiry) {
        const remaining = nextExpiry - Date.now();
        setState((current) => ({
          ...current,
          phase: remaining <= WARNING_WINDOW_MS ? 'warning' : 'idle',
          expiresAt: nextExpiry,
          remaining,
          error: '',
        }));
        return;
      }
    } catch {
      // Keep the warning visible when the refresh request fails locally.
    }
    setState((current) => ({ ...current, phase: 'warning', error: 'We could not extend your session. Try again before it expires.' }));
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = [...(dialogRef.current?.querySelectorAll('button') || [])].filter((button) => !button.disabled);
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  if (state.phase !== 'warning' && state.phase !== 'refreshing') return null;
  const countdown = formatCountdown(state.remaining);
  return <div className="css-session-expiry__backdrop" role="presentation">
    <section className="css-session-expiry__dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="session-expiry-title" aria-describedby="session-expiry-description" onKeyDown={handleKeyDown}>
      <div className="css-session-expiry__clock"><ClockIcon /></div>
      <h2 id="session-expiry-title">Your session is about to expire</h2>
      <p id="session-expiry-description">For your security, you will be signed out automatically in</p>
      <div className="css-session-expiry__countdown" aria-label={`${countdown.totalSeconds} seconds remaining`}><span>{countdown.minutes}</span><b>:</b><span>{countdown.seconds}</span></div>
      <div className="css-session-expiry__labels"><span>Minutes</span><span>Seconds</span></div>
      {state.error && <p className="css-session-expiry__error" role="alert">{state.error}</p>}
      <div className="css-session-expiry__actions"><button type="button" className="css-session-expiry__signout" onClick={() => void signOut()} disabled={state.phase === 'refreshing'}>Sign Out Now</button><button type="button" className="css-session-expiry__keep" onClick={() => void keepSignedIn()} disabled={state.phase === 'refreshing'}>{state.phase === 'refreshing' ? 'Refreshing…' : 'Keep Me Signed In'}</button></div>
      <p className="css-session-expiry__announcement" aria-live="polite">{countdown.totalSeconds <= 30 ? 'Your session expires in 30 seconds or less.' : 'Your session will expire soon.'}</p>
    </section>
  </div>;
}
