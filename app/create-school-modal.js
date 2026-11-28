'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import locations from './data/nigeria-locations.json';
import { authenticatedRequest, requireAccessToken, SessionExpiredError } from './auth-client';

const TYPES = [['primary', 'Primary'], ['secondary', 'Secondary'], ['college', 'College']];

function keyFor() {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `school-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function initialValues(contacts) {
  return { name: '', contact_email: contacts?.email || '', contact_phone: contacts?.phone || '', address_line1: '', city: '', state: '', lga: '', school_types: [] };
}

export default function CreateSchoolModal({ open, onClose, onCreated, contacts }) {
  const [values, setValues] = useState(() => initialValues(contacts));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(keyFor);
  const dialogRef = useRef(null);
  const openerRef = useRef(null);
  const firstInvalidRef = useRef(null);
  const states = useMemo(() => Object.keys(locations), []);
  const lgas = values.state ? locations[values.state] || [] : [];
  const dirty = Object.entries(values).some(([key, value]) => key === 'school_types' ? value.length > 0 : value !== (key === 'contact_email' ? contacts?.email || '' : key === 'contact_phone' ? contacts?.phone || '' : ''));

  useEffect(() => {
    if (!open) return undefined;
    openerRef.current = document.activeElement;
    document.body.classList.add('css-modal-open');
    const focusTimer = window.setTimeout(() => dialogRef.current?.querySelector('input,select,button')?.focus(), 0);
    function onKeyDown(event) {
      if (event.key === 'Escape') { event.preventDefault(); requestClose(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = [...dialogRef.current.querySelectorAll('button,input,select,[href]')].filter((element) => !element.disabled);
      if (!focusables.length) return;
      const first = focusables[0]; const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => { window.clearTimeout(focusTimer); document.body.classList.remove('css-modal-open'); document.removeEventListener('keydown', onKeyDown); openerRef.current?.focus?.(); };
  }, [open]);

  useEffect(() => { if (open) { setValues(initialValues(contacts)); setErrors({}); setMessage(''); setStatus('idle'); setIdempotencyKey(keyFor()); } }, [open, contacts]);

  function requestClose() {
    if (status === 'submitting') return;
    if (dirty && !window.confirm('Discard the school details you entered?')) return;
    onClose();
  }

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value, ...(field === 'state' ? { lga: '' } : {}) }));
    setErrors((current) => ({ ...current, [field]: '' }));
  }

  function toggleType(type) {
    update('school_types', values.school_types.includes(type) ? values.school_types.filter((item) => item !== type) : [...values.school_types, type]);
  }

  async function submit(event) {
    event.preventDefault();
    if (status === 'submitting') return;
    setStatus('submitting'); setErrors({}); setMessage('');
    try {
      const token = await requireAccessToken();
      const response = await authenticatedRequest('/me/schools', token, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey }, body: JSON.stringify(values) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const details = payload?.error?.details || {};
        setErrors(details);
        setMessage(response.status === 409 ? 'This request key was already used for different details.' : response.status === 429 ? 'Too many attempts. Please wait and try again.' : payload?.error?.message || 'Please review the highlighted fields.');
        setStatus('error');
        return;
      }
      setStatus('success');
      onCreated(payload?.data?.school || null);
    } catch (error) {
      if (error instanceof SessionExpiredError) { window.location.assign('/login?reason=session_expired'); return; }
      setMessage('We could not reach the school service. Keep your details and retry.');
      setStatus('error');
    }
  }

  if (!open) return null;
  return <div className="css-create-school-modal__backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}><section ref={dialogRef} className="css-create-school-modal" role="dialog" aria-modal="true" aria-labelledby="create-school-modal-title"><aside className="css-create-school-modal__intro"><span className="css-create-school-modal__logo"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<strong>Smart Schools</strong></span><div><h2>Create Your School</h2><p>Add your school to Clicks Smart Schools and start managing students, staff, classes, fees, and more.</p></div></aside><div className="css-create-school-modal__body"><header><div><h1 id="create-school-modal-title">Create a School</h1><p>Provide the essential details to create your school.</p></div><button type="button" className="css-create-school-modal__close" onClick={requestClose} aria-label="Close create school dialog">×</button></header>{message && <p className={`css-create-school-modal__message is-${status}`} role="alert" aria-live="polite">{message}</p>}<form onSubmit={submit} noValidate><div className="css-create-school-modal__grid"><label>School Name<input ref={(element) => { firstInvalidRef.current = firstInvalidRef.current || element; }} value={values.name} onChange={(event) => update('name', event.target.value)} required maxLength={160} autoComplete="organization" aria-invalid={Boolean(errors.name)} />{errors.name && <small>{errors.name[0] || errors.name}</small>}</label><label>Contact Email<input type="email" value={values.contact_email} onChange={(event) => update('contact_email', event.target.value)} required autoComplete="email" aria-invalid={Boolean(errors.contact_email)} />{errors.contact_email && <small>{errors.contact_email[0] || errors.contact_email}</small>}</label><label>Contact Phone<input type="tel" value={values.contact_phone} onChange={(event) => update('contact_phone', event.target.value)} required autoComplete="tel" aria-invalid={Boolean(errors.contact_phone)} />{errors.contact_phone && <small>{errors.contact_phone[0] || errors.contact_phone}</small>}</label><label>Address Line<input value={values.address_line1} onChange={(event) => update('address_line1', event.target.value)} required maxLength={160} autoComplete="street-address" aria-invalid={Boolean(errors.address_line1)} />{errors.address_line1 && <small>{errors.address_line1[0] || errors.address_line1}</small>}</label><label>City<input value={values.city} onChange={(event) => update('city', event.target.value)} required maxLength={100} autoComplete="address-level2" aria-invalid={Boolean(errors.city)} />{errors.city && <small>{errors.city[0] || errors.city}</small>}</label><label>State<select value={values.state} onChange={(event) => update('state', event.target.value)} required aria-invalid={Boolean(errors.state)}><option value="">Select state</option>{states.map((state) => <option key={state} value={state}>{state}</option>)}</select>{errors.state && <small>{errors.state[0] || errors.state}</small>}</label><label>LGA<select value={values.lga} onChange={(event) => update('lga', event.target.value)} required disabled={!values.state} aria-invalid={Boolean(errors.lga)}><option value="">Select LGA</option>{lgas.map((lga) => <option key={lga} value={lga}>{lga}</option>)}</select>{errors.lga && <small>{errors.lga[0] || errors.lga}</small>}</label></div><fieldset><legend>School Type</legend><div className="css-create-school-modal__chips">{TYPES.map(([value, label]) => <button type="button" key={value} className={values.school_types.includes(value) ? 'is-selected' : ''} onClick={() => toggleType(value)} aria-pressed={values.school_types.includes(value)}>{label}{values.school_types.includes(value) && <span aria-hidden="true">×</span>}</button>)}</div><small>Select one or more school types (Primary, Secondary, College).</small>{errors.school_types && <small className="is-error">{errors.school_types[0] || errors.school_types}</small>}</fieldset><footer><button type="button" className="css-create-school-modal__cancel" onClick={requestClose}>Cancel</button><button type="submit" className="css-create-school-modal__submit" disabled={status === 'submitting'}>{status === 'submitting' ? 'Creating…' : 'Create School'}</button></footer></form></div></section></div>;
}
