'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import AuthShell from './auth-shell';
import { setAccessToken } from './auth-client';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1';
const initial = { name: '', email: '', phone: '', password: '', confirmation: '', consent: false };
const safeStateKey = 'clicks-registration-verification';

function requestId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function ContactIcon({ type }) {
  return type === 'phone'
    ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h3l1.2 4-2 1.5a13 13 0 0 0 6.3 6.3l1.5-2 4 1.2v3c0 1.1-.9 2-2 2C11.7 19 5 12.3 5 4.9 5 3.9 5.9 3 7 3Z" /></svg>
    : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>;
}

function EyeIcon({ crossed }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" />{crossed && <path d="m4 4 16 16" />}</svg>;
}

function RegistrationFlow({ initialStep = 0 }) {
  const params = useSearchParams();
  const [step, setStep] = useState(initialStep);
  const [values, setValues] = useState(initial);
  const [registration, setRegistration] = useState(params.get('registration') || '');
  const [contacts, setContacts] = useState([]);
  const [primary, setPrimary] = useState('email');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [policies, setPolicies] = useState({ terms: null, privacy: null });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const keyRef = useRef(requestId());
  const lastFingerprint = useRef('');

  useEffect(() => {
    if (initialStep === 0) {
      fetch(`${API_BASE}/public/legal-policies?per_page=100`, { headers: { Accept: 'application/json' } })
        .then((response) => response.json())
        .then((payload) => {
          const list = Array.isArray(payload.data) ? payload.data : [];
          setPolicies({ terms: list.find((item) => item.policy_type === 'terms') || null, privacy: list.find((item) => item.policy_type === 'privacy') || null });
        })
        .catch(() => setError('We could not load the current policies. Please refresh and try again.'));
      return;
    }

    try {
      const stored = JSON.parse(sessionStorage.getItem(safeStateKey) || '{}');
      if (stored.registration && stored.registration === (params.get('registration') || stored.registration)) {
        setRegistration(stored.registration);
        setContacts(Array.isArray(stored.contacts) ? stored.contacts : []);
        setPrimary(stored.primary || 'email');
      }
    } catch {
      setError('This verification link has expired. Restart registration to continue.');
    }
  }, [initialStep, params]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const request = async (url, options = {}) => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      return await fetch(url, { ...options, signal: controller.signal, credentials: 'include', headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
    } finally {
      window.clearTimeout(timeout);
    }
  };

  async function submitRegistration(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    const email = values.email.trim();
    const phone = values.phone.trim();
    if (!values.name.trim() || (!email && !phone) || values.password.length < 12 || values.password !== values.confirmation || !values.consent) {
      setError('Enter your name, at least one contact, a matching password of 12 or more characters, and accept the policies.');
      return;
    }
    const fingerprint = JSON.stringify([values.name.trim(), email, phone, values.password, values.confirmation, primary]);
    if (lastFingerprint.current !== fingerprint) {
      keyRef.current = requestId();
      lastFingerprint.current = fingerprint;
    }
    setBusy(true);
    try {
      const response = await request(`${API_BASE}/public/account-registrations`, { method: 'POST', headers: { 'Idempotency-Key': keyRef.current }, body: JSON.stringify({ name: values.name.trim(), email: email || undefined, phone: phone || undefined, primary_contact_type: email && phone ? primary : (email ? 'email' : 'phone'), password: values.password, password_confirmation: values.confirmation, consent_version: String(policies.terms?.version || 'current'), terms_policy: policies.terms?.public_id, privacy_policy: policies.privacy?.public_id, consented_at: new Date().toISOString() }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(response.status === 429 ? 'Too many attempts. Please wait and try again.' : (payload.error?.message || 'We could not create your account. Review your details and try again.'));
        return;
      }
      const data = payload.data || {};
      const safeContacts = Array.isArray(data.contacts) ? data.contacts : [];
      setRegistration(data.registration_id);
      setContacts(safeContacts);
      setPrimary(data.primary_contact_type || safeContacts[0]?.type || 'email');
      setStep(1);
      setMessage('Choose a contact channel and request your verification code.');
      sessionStorage.setItem(safeStateKey, JSON.stringify({ registration: data.registration_id, primary: data.primary_contact_type, contacts: safeContacts }));
    } catch {
      setError('We could not connect. Check your internet connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function requestCode() {
    if (!registration || cooldown > 0 || !contacts.some((contact) => contact.type === primary)) return;
    setBusy(true);
    setError('');
    setOtp('');
    try {
      const response = await request(`${API_BASE}/public/account-registrations/${encodeURIComponent(registration)}/verification/request`, { method: 'POST', body: JSON.stringify({ contact_type: primary }) });
      if (!response.ok) {
        setError(response.status === 429 ? 'Too many requests. Please wait before resending.' : response.status === 503 ? 'This verification channel is temporarily unavailable.' : 'We could not send the code. Try again.');
        return;
      }
      setCooldown(Number(response.headers.get('Retry-After')) || 30);
      setMessage(`A verification code was sent to your ${primary}.`);
    } catch {
      setError('We could not connect. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event) {
    event.preventDefault();
    if (otp.length !== 6 || !registration || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await request(`${API_BASE}/public/account-registrations/${encodeURIComponent(registration)}/verification/confirm`, { method: 'POST', body: JSON.stringify({ contact_type: primary, code: otp, client: 'browser' }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(response.status === 429 ? 'Too many attempts. Please wait and try again.' : 'That code is invalid or expired. Request a new code and try again.');
        return;
      }
      const auth = payload.data || {};
      if (auth.access_token) setAccessToken(auth.access_token);
      if (auth.finalized) {
        sessionStorage.setItem('clicks-registration-notice', 'Your account is verified. Check your dashboard for pending school invitations.');
        sessionStorage.removeItem(safeStateKey);
        window.location.assign('/dashboard');
        return;
      }
      setMessage('Contact verified. Verify the primary contact to finish account setup.');
    } catch {
      setError('We could not connect. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const errorBlock = error ? <p className="auth-public-error" role="alert" aria-live="assertive">{error}</p> : null;
  const registrationForm = <>
    {errorBlock}
    <form className="auth-form" onSubmit={submitRegistration} noValidate>
      <label htmlFor="account-name">Full name <span>*</span></label>
      <input id="account-name" required value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} autoComplete="name" />
      <div className="auth-form-grid">
        <div><label htmlFor="account-email">Email address</label><div className="auth-input-with-icon"><ContactIcon type="email" /><input id="account-email" type="email" value={values.email} onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))} autoComplete="email" /></div></div>
        <div><label htmlFor="account-phone">International phone number</label><div className="auth-input-with-icon"><ContactIcon type="phone" /><input id="account-phone" type="tel" value={values.phone} onChange={(event) => setValues((current) => ({ ...current, phone: event.target.value }))} autoComplete="tel" placeholder="+234..." /></div></div>
      </div>
      {values.email.trim() && values.phone.trim() ? <fieldset className="auth-choice"><legend>Which contact should we verify first?</legend><label><input type="radio" name="registration-primary" value="email" checked={primary === 'email'} onChange={() => setPrimary('email')} /> Email</label><label><input type="radio" name="registration-primary" value="phone" checked={primary === 'phone'} onChange={() => setPrimary('phone')} /> Phone</label></fieldset> : null}
      <label htmlFor="account-password">Password <span>*</span></label>
      <div className="auth-input-with-action"><input id="account-password" type={showPassword ? 'text' : 'password'} minLength={12} value={values.password} onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))} autoComplete="new-password" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}><EyeIcon crossed={!showPassword} /></button></div>
      <small className="auth-hint">Use at least 12 characters.</small>
      <label htmlFor="account-confirmation">Confirm password <span>*</span></label>
      <div className="auth-input-with-action"><input id="account-confirmation" type={showConfirmation ? 'text' : 'password'} value={values.confirmation} onChange={(event) => setValues((current) => ({ ...current, confirmation: event.target.value }))} autoComplete="new-password" /><button type="button" onClick={() => setShowConfirmation((value) => !value)} aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'} aria-pressed={showConfirmation}><EyeIcon crossed={!showConfirmation} /></button></div>
      <label className="auth-consent"><input type="checkbox" checked={values.consent} onChange={(event) => setValues((current) => ({ ...current, consent: event.target.checked }))} /> <span>I agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</span></label>
      <button className="auth-primary-button" disabled={busy || !policies.terms || !policies.privacy}>{busy ? 'Creating account…' : 'Create account'} <span aria-hidden="true">→</span></button>
      <p className="auth-form-footer">Already registered? <Link href="/login">Log in</Link></p>
    </form>
  </>;

  const selectedContact = contacts.find((contact) => contact.type === primary);
  const verifyForm = <>
    {message && <p role="status" className="auth-public-notice" aria-live="polite">{message}</p>}
    {errorBlock}
    {!contacts.length ? <p className="auth-public-error" role="alert">We cannot resume this verification safely. Restart registration to continue.</p> : <>
      <div className="auth-channel-icon" aria-hidden="true"><ContactIcon type={primary} /></div>
      <p className="auth-verify-destination">Code destination: <strong>{selectedContact?.masked || primary}</strong></p>
      <fieldset className="auth-choice"><legend>Verification channel</legend>{contacts.map((contact) => <label key={contact.type}><input type="radio" name="channel" value={contact.type} checked={primary === contact.type} onChange={() => { setPrimary(contact.type); setOtp(''); setMessage(''); }} /> {contact.type === 'email' ? 'Email' : 'Phone'} {contact.masked ? `(${contact.masked})` : ''}</label>)}</fieldset>
      <button className="auth-secondary-button" type="button" onClick={requestCode} disabled={busy || cooldown > 0}>{cooldown ? `Resend in ${cooldown}s` : 'Send verification code'}</button>
      <form className="auth-form" onSubmit={confirmCode}>
        <label htmlFor="account-code">Six-digit verification code</label>
        <div className="auth-otp"><input id="account-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} disabled={!contacts.length} aria-label="Six-digit verification code" />{[0, 1, 2, 3, 4, 5].map((index) => <span key={index} className={otp[index] ? 'is-filled' : ''}>{otp[index] || ''}</span>)}</div>
        <button className="auth-primary-button" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify & Continue'} <span aria-hidden="true">→</span></button>
      </form>
      <Link className="auth-secondary-link" href="/register" onClick={() => sessionStorage.removeItem(safeStateKey)}>Change contact details</Link>
    </>}
  </>;

  return <AuthShell title={step === 0 ? 'Create your personal account' : 'Verify your contact'} description={step === 0 ? 'Use an email address, international phone number, or both. No school is required.' : 'Verify a contact to finish registration. You may verify the other contact later.'} headingId="auth-page-heading" className={step === 0 ? 'auth-registration' : 'auth-verification'}>{step === 0 ? registrationForm : verifyForm}</AuthShell>;
}

export default RegistrationFlow;
