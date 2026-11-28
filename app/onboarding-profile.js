'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import locations from './data/nigeria-locations.json';
import { WorkspaceShell } from './setup';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';

const initialValues = {
  contact: '', address_line1: '', address_line2: '', city: '', state: '', lga: '', postal_code: '', timezone: 'Africa/Lagos',
  primary_color: '', secondary_color: '', accent_color: '', motto: '', short_description: '', vision: '', mission: '', founded_year: '', core_values: [],
  leadership: { proprietor_name: '', principal_name: '', principal_title: '' },
  academic: { curriculum: '', languages_of_instruction: [], age_range: { minimum: '', maximum: '' } },
  operations: { opening_time: '', closing_time: '', office_hours: '', admissions_open: null },
  contacts: { main_email: '', admissions_email: '', finance_email: '', support_email: '', main_phone: '', admissions_phone: '', whatsapp_number: '' },
  digital_presence: { website_url: '', facebook_url: '', instagram_url: '', x_url: '', youtube_url: '' },
  admissions: { contact_name: '', contact_email: '', contact_phone: '', application_url: '', status: '' },
  communication: { official_sender_name: '', announcement_signature: '', support_contact: '' },
  compliance: { registration_number: '', accreditation_details: '', privacy_contact: '' },
  media: { cover_image: '', gallery: [], prospectus_url: '' },
};

function readError(payload, fallback) {
  const details = payload?.error?.details;
  return { message: payload?.error?.message || fallback, details: details && typeof details === 'object' ? details : {} };
}

function ProfileState({ message, onRetry }) {
  return <main className="css-profile-state" role="alert"><p>{message}</p><button type="button" onClick={onRetry}>Try again</button></main>;
}

function ProfileContent({ context, workspaceMode = false }) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [version, setVersion] = useState(1);
  const [schoolName, setSchoolName] = useState(context.school_name || 'Your school');
  const [values, setValues] = useState(initialValues);
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [status, setStatus] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState('success');
  const [fieldErrors, setFieldErrors] = useState({});
  const fieldRefs = useRef({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const nextToken = await requireAccessToken();
        const onboardingResponse = await authenticatedRequest('/me/onboarding', nextToken);
        if (!onboardingResponse.ok) throw new Error(onboardingResponse.status === 403 ? 'FORBIDDEN' : 'ONBOARDING_UNAVAILABLE');
        const onboarding = (await onboardingResponse.json())?.data || {};
        if (!workspaceMode && onboarding.status === 'COMPLETED') { router.replace('/dashboard/workspace/school-profile'); return; }
        if (workspaceMode && onboarding.status !== 'COMPLETED') { router.replace('/dashboard/setup'); return; }
        const nextSchoolId = context.school_id;
        const profileResponse = await authenticatedRequest(`/schools/${encodeURIComponent(nextSchoolId)}/profile`, nextToken);
        if (!profileResponse.ok) throw new Error(profileResponse.status === 403 ? 'FORBIDDEN' : 'PROFILE_UNAVAILABLE');
        const profilePayload = (await profileResponse.json())?.data || {};
        const profile = profilePayload.profile || profilePayload;
        if (cancelled) return;
        setToken(nextToken); setSchoolId(nextSchoolId); setVersion(Number(onboarding.version) || 1); setSchoolName(onboarding.school?.name || context.school_name || 'Your school');
        setValues((current) => ({
          ...current,
          ...Object.fromEntries(Object.keys(initialValues).filter((key) => !['leadership', 'academic', 'operations', 'contacts', 'digital_presence', 'admissions', 'communication', 'compliance', 'media', 'timezone'].includes(key)).map((key) => [key, profile[key] ?? current[key]])),
          timezone: 'Africa/Lagos',
          leadership: { ...current.leadership, ...(profile.leadership || {}) },
          academic: { ...current.academic, ...(profile.academic || {}), age_range: { ...current.academic.age_range, ...(profile.academic?.age_range || {}) }, languages_of_instruction: profile.academic?.languages_of_instruction || current.academic.languages_of_instruction },
          operations: { ...current.operations, ...(profile.operations || {}) },
          contacts: { ...current.contacts, ...(profile.contacts || {}) },
          digital_presence: { ...current.digital_presence, ...(profile.digital_presence || {}) },
          admissions: { ...current.admissions, ...(profile.admissions || {}) },
          communication: { ...current.communication, ...(profile.communication || {}) },
          compliance: { ...current.compliance, ...(profile.compliance || {}) },
          media: { ...current.media, ...(profile.media || {}), gallery: profile.media?.gallery || current.media.gallery },
          core_values: profile.core_values || current.core_values,
        }));
        setLogoUrl(profile.logo?.download_url || ''); setStatus('ready');
      } catch (error) {
        if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
        if (!cancelled) { setStatus('error'); setMessage(error.message === 'FORBIDDEN' ? 'You do not have permission to edit this school profile.' : 'We could not load this school profile. Please try again.'); }
      }
    }
    load();
    return () => { cancelled = true; };
  }, [context, router]);

  useEffect(() => {
    if (!logoFile) { setLogoPreview(''); return undefined; }
    const url = URL.createObjectURL(logoFile); setLogoPreview(url); return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  function update(field, value) { setValues((current) => ({ ...current, [field]: value, ...(field === 'state' ? { lga: '' } : {}) })); setFieldErrors((current) => ({ ...current, [field]: '' })); }
  function updateNested(section, field, value) { setValues((current) => ({ ...current, [section]: { ...current[section], [field]: value } })); }
  function updateArray(field, index, value) { setValues((current) => ({ ...current, [field]: current[field].map((item, itemIndex) => itemIndex === index ? value : item) })); }
  function addArrayItem(field) { setValues((current) => ({ ...current, [field]: [...current[field], ''] })); }
  function removeArrayItem(field, index) { setValues((current) => ({ ...current, [field]: current[field].filter((_, itemIndex) => itemIndex !== index) })); }
  function focusFirstError(errors) { const first = Object.keys(errors).find((field) => errors[field] && fieldRefs.current[field]); if (first) fieldRefs.current[first].focus(); }
  function validate(mode) {
    const errors = {};
    const requiresCompleteProfile = mode === 'complete' || mode === 'workspace';
    if (requiresCompleteProfile && !values.contact.trim()) errors.contact = 'Enter a school contact email or international phone number.';
    if (requiresCompleteProfile && !values.address_line1.trim()) errors.address_line1 = 'Enter the school address.';
    if (requiresCompleteProfile && !values.state) errors.state = 'Select a state.';
    if (requiresCompleteProfile && !values.lga) errors.lga = 'Select a local government area.';
    if (requiresCompleteProfile && !values.timezone) errors.timezone = 'Select a timezone.';
    if (values.state && values.lga && !(locations[values.state] || []).includes(values.lga)) errors.lga = 'Select an LGA in the selected state.';
    setFieldErrors(errors); if (Object.keys(errors).length) focusFirstError(errors); return !Object.keys(errors).length;
  }

  async function uploadLogo(nextToken) {
    if (!logoFile) return;
    const formData = new FormData(); formData.append('logo', logoFile);
    const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/profile/logo`, nextToken, { method: 'POST', body: formData });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { const parsed = readError(payload, 'We could not upload the logo.'); throw new Error(parsed.message); }
    setLogoUrl(payload?.data?.logo?.download_url || ''); setLogoFile(null);
  }

  async function save(mode) {
    if (busy || !validate(mode)) return;
    setBusy(true); setMessage(''); setMessageTone('success');
    try {
      const profileValues = {
        ...values,
        founded_year: values.founded_year === '' ? null : Number(values.founded_year),
        academic: { ...values.academic, age_range: { minimum: values.academic.age_range.minimum === '' ? null : Number(values.academic.age_range.minimum), maximum: values.academic.age_range.maximum === '' ? null : Number(values.academic.age_range.maximum) } },
      };
      if (workspaceMode) {
        delete profileValues.address_line1;
        delete profileValues.address_line2;
      }
      const response = mode === 'draft'
        ? await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/profile`, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profileValues) })
        : workspaceMode
          ? await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/profile`, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profileValues) })
          : await authenticatedRequest('/me/onboarding/profile', token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, ...profileValues }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { const parsed = readError(payload, 'We could not save the school profile.'); setFieldErrors(parsed.details); focusFirstError(parsed.details); throw new Error(parsed.message); }
      if (mode === 'draft' || mode === 'workspace') await uploadLogo(token);
      if (mode === 'complete') {
        const setupResponse = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/setup`, token);
        const setup = (await setupResponse.json().catch(() => ({})))?.data;
        if (setup?.items?.find((item) => item.key === 'school_details')?.status !== 'completed') throw new Error('PROFILE_NOT_CONFIRMED');
        router.push('/dashboard/setup'); return;
      }
      setMessageTone('success');
      setMessage(mode === 'workspace' ? 'School profile updated successfully.' : 'Draft saved successfully.');
    } catch (error) {
      if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setMessageTone('error');
      setMessage(error.message === 'PROFILE_NOT_CONFIRMED' ? 'The profile was saved, but setup progress has not confirmed completion yet. Refresh and try again.' : error.message || 'We could not save the school profile. Please try again.');
    } finally { setBusy(false); }
  }

  async function removeLogo() {
    if (busy || !logoUrl) return;
    setBusy(true);
    try { const response = await authenticatedRequest(`/schools/${encodeURIComponent(schoolId)}/profile/logo`, token, { method: 'DELETE' }); if (!response.ok) throw new Error('We could not remove the school logo.'); setLogoUrl(''); setMessageTone('success'); setMessage('School logo removed.'); }
    catch (error) { if (error instanceof SessionExpiredError) router.replace('/login?reason=session_expired'); else { setMessageTone('error'); setMessage(error.message); } }
    finally { setBusy(false); }
  }

  if (status === 'loading') return <main className="css-profile-state" aria-busy="true"><p>Loading school profile…</p></main>;
  if (status === 'error') return <ProfileState message={message} onRetry={() => { setStatus('loading'); window.location.reload(); }} />;

  const logo = logoPreview || logoUrl;
  const input = (field, props = {}) => <input {...props} ref={(node) => { fieldRefs.current[field] = node; }} value={values[field]} onChange={(event) => update(field, event.target.value)} aria-invalid={Boolean(fieldErrors[field])} aria-describedby={fieldErrors[field] ? `${field}-error` : undefined} />;
  const select = (field, options, props = {}) => <select {...props} ref={(node) => { fieldRefs.current[field] = node; }} value={values[field]} onChange={(event) => update(field, event.target.value)} aria-invalid={Boolean(fieldErrors[field])} aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}>{options}</select>;
  const colorInput = (field, fallback) => <div className="css-profile-color-input"><input type="color" ref={(node) => { fieldRefs.current[field] = node; }} value={values[field] || fallback} onChange={(event) => update(field, event.target.value)} aria-label={`${field.replace('_', ' ')} color`} /><button type="button" onClick={() => update(field, '')} disabled={!values[field]}>Clear</button></div>;
  const nestedInput = (section, field, props = {}) => <input {...props} value={values[section]?.[field] ?? ''} onChange={(event) => updateNested(section, field, event.target.value)} />;
  const arrayInputs = (field, label) => <div className="css-profile-array"><span>{label}</span>{(values[field] || []).map((item, index) => <div key={`${field}-${index}`}><input value={item} onChange={(event) => updateArray(field, index, event.target.value)} /><button type="button" onClick={() => removeArrayItem(field, index)} disabled={(values[field] || []).length <= 1}>Remove</button></div>)}<button type="button" onClick={() => addArrayItem(field)}>＋ Add</button></div>;
  const nestedArrayInputs = (section, field, label) => <div className="css-profile-array"><span>{label}</span>{(values[section]?.[field] || []).map((item, index) => <div key={`${section}-${field}-${index}`}><input value={item} onChange={(event) => updateNested(section, field, values[section][field].map((entry, entryIndex) => entryIndex === index ? event.target.value : entry))} /><button type="button" onClick={() => updateNested(section, field, values[section][field].filter((_, entryIndex) => entryIndex !== index))} disabled={(values[section]?.[field] || []).length <= 1}>Remove</button></div>)}<button type="button" onClick={() => updateNested(section, field, [...(values[section]?.[field] || []), ''])}>＋ Add</button></div>;
  const error = (field) => fieldErrors[field] ? <small id={`${field}-error`} className="css-profile-field-error">{fieldErrors[field]}</small> : null;

  return <main className="css-profile-workspace" aria-busy={busy}>
    <div className="css-profile-breadcrumb"><button type="button" onClick={() => router.push(workspaceMode ? '/dashboard/workspace' : '/dashboard/setup')}>{workspaceMode ? '← Workspace Dashboard' : '← Setup Center'}</button><span aria-hidden="true">›</span><strong>School Profile &amp; Branding</strong></div>
    <section className="css-profile-card" aria-labelledby="profile-title">
      <div className="css-profile-heading"><div><h1 id="profile-title">School Profile &amp; Branding</h1><p>{workspaceMode ? 'Manage your school’s basic information and identity.' : 'Set up your school’s basic information and identity.'}</p></div>{!workspaceMode && <div className="css-profile-step" aria-label="Setup step 1 of 6"><span>1</span><small>Profile setup</small></div>}</div>
      {message && <div className={`css-profile-message css-profile-message--${messageTone}`} role={messageTone === 'error' ? 'alert' : 'status'} aria-live="polite">{message}</div>}
      <form onSubmit={(event) => { event.preventDefault(); void save(workspaceMode ? 'workspace' : 'complete'); }}>
        <div className="css-profile-form-grid">
          <section className="css-profile-fields" aria-label="School information">
            <label>School name<input value={schoolName} readOnly aria-readonly="true" /></label>
            <label>Contact email or phone{input('contact', { autoComplete: 'email tel', placeholder: 'Enter email or international phone' })}{error('contact')}</label>
            {!workspaceMode && <label>Address line 1{input('address_line1', { autoComplete: 'street-address', placeholder: 'Enter school address' })}{error('address_line1')}</label>}
            {!workspaceMode && <label>Address line 2{input('address_line2', { placeholder: 'Optional address line' })}</label>}
            <div className="css-profile-two"><label>City{input('city', { autoComplete: 'address-level2', placeholder: 'City' })}</label><label>Postal code{input('postal_code', { autoComplete: 'postal-code', placeholder: 'Optional' })}</label></div>
          </section>
          <section className="css-profile-fields" aria-label="School branding and location">
            <div className="css-profile-logo-block"><div className="css-profile-logo-preview">{logo ? <img src={logo} alt="School logo preview" /> : <span aria-hidden="true">＋</span>}</div><div><strong>Official school logo</strong><p>PNG, JPG or WebP up to 2MB.</p><label className="css-profile-file-button">{logo ? 'Replace logo' : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setLogoFile(event.target.files?.[0] || null)} disabled={busy} /></label>{logoUrl && <button type="button" className="css-profile-remove-logo" onClick={() => void removeLogo()} disabled={busy}>Remove logo</button>}</div></div>
            <div className="css-profile-two"><label>State{select('state', <><option value="">Select state</option>{Object.keys(locations).map((stateName) => <option key={stateName} value={stateName}>{stateName}</option>)}</>)}{error('state')}</label><label>Local government area{select('lga', <><option value="">Select LGA</option>{(locations[values.state] || []).map((lga) => <option key={lga} value={lga}>{lga}</option>)}</>, { disabled: !values.state })}{error('lga')}</label></div>
            <input type="hidden" name="timezone" value="Africa/Lagos" />
          </section>
        </div>
        {workspaceMode && <div className="css-profile-expanded-grid">
          <fieldset className="css-profile-fields"><legend>Branding and description</legend><label>Motto{input('motto', { maxLength: 500 })}</label><label>Short description<textarea value={values.short_description} onChange={(event) => update('short_description', event.target.value)} maxLength={1000} /></label><label>Vision<textarea value={values.vision} onChange={(event) => update('vision', event.target.value)} maxLength={2000} /></label><label>Mission<textarea value={values.mission} onChange={(event) => update('mission', event.target.value)} maxLength={2000} /></label><div className="css-profile-two"><label>Primary colour{colorInput('primary_color', '#0B8F3C')}</label><label>Secondary colour{colorInput('secondary_color', '#0B1F52')}</label></div><label>Accent colour{colorInput('accent_color', '#36C95F')}</label>{arrayInputs('core_values', 'Core values')}</fieldset>
          <fieldset className="css-profile-fields"><legend>Leadership</legend><label>Proprietor name{nestedInput('leadership', 'proprietor_name')}</label><label>Principal name{nestedInput('leadership', 'principal_name')}</label><label>Principal title{nestedInput('leadership', 'principal_title')}</label></fieldset>
          <fieldset className="css-profile-fields"><legend>Academic information</legend><label>Curriculum{nestedInput('academic', 'curriculum')}</label>{nestedArrayInputs('academic', 'languages_of_instruction', 'Languages of instruction')}<div className="css-profile-two"><label>Minimum age<input type="number" min="0" max="100" value={values.academic.age_range.minimum ?? ''} onChange={(event) => updateNested('academic', 'age_range', { ...values.academic.age_range, minimum: event.target.value })} /></label><label>Maximum age<input type="number" min="0" max="100" value={values.academic.age_range.maximum ?? ''} onChange={(event) => updateNested('academic', 'age_range', { ...values.academic.age_range, maximum: event.target.value })} /></label></div></fieldset>
          <fieldset className="css-profile-fields"><legend>Operations</legend><div className="css-profile-two"><label>Opening time{nestedInput('operations', 'opening_time', { type: 'time' })}</label><label>Closing time{nestedInput('operations', 'closing_time', { type: 'time' })}</label></div><label>Office hours<textarea value={values.operations.office_hours ?? ''} onChange={(event) => updateNested('operations', 'office_hours', event.target.value)} maxLength={500} /></label><label>Admissions status<select value={values.operations.admissions_open === null ? '' : String(values.operations.admissions_open)} onChange={(event) => updateNested('operations', 'admissions_open', event.target.value === '' ? null : event.target.value === 'true')}><option value="">Not specified</option><option value="true">Open</option><option value="false">Closed</option></select></label></fieldset>
          <fieldset className="css-profile-fields"><legend>School contacts</legend><label>Main email{nestedInput('contacts', 'main_email', { type: 'email' })}</label><label>Admissions email{nestedInput('contacts', 'admissions_email', { type: 'email' })}</label><label>Finance email{nestedInput('contacts', 'finance_email', { type: 'email' })}</label><label>Support email{nestedInput('contacts', 'support_email', { type: 'email' })}</label><label>Main phone{nestedInput('contacts', 'main_phone', { type: 'tel', placeholder: '+234…' })}</label><label>Admissions phone{nestedInput('contacts', 'admissions_phone', { type: 'tel', placeholder: '+234…' })}</label><label>WhatsApp number{nestedInput('contacts', 'whatsapp_number', { type: 'tel', placeholder: '+234…' })}</label></fieldset>
          <fieldset className="css-profile-fields"><legend>Digital presence</legend>{['website_url', 'facebook_url', 'instagram_url', 'x_url', 'youtube_url'].map((field) => <label key={field}>{field.replace('_url', '').replace('_', ' ')}{nestedInput('digital_presence', field, { type: 'url' })}</label>)}</fieldset>
          <fieldset className="css-profile-fields"><legend>Admissions</legend><label>Contact name{nestedInput('admissions', 'contact_name')}</label><label>Contact email{nestedInput('admissions', 'contact_email', { type: 'email' })}</label><label>Contact phone{nestedInput('admissions', 'contact_phone', { type: 'tel', placeholder: '+234…' })}</label><label>Application URL{nestedInput('admissions', 'application_url', { type: 'url' })}</label><label>Status{nestedInput('admissions', 'status')}</label></fieldset>
          <fieldset className="css-profile-fields"><legend>Communication</legend><label>Official sender name{nestedInput('communication', 'official_sender_name')}</label><label>Announcement signature<textarea value={values.communication.announcement_signature ?? ''} onChange={(event) => updateNested('communication', 'announcement_signature', event.target.value)} maxLength={500} /></label><label>Support contact{nestedInput('communication', 'support_contact')}</label></fieldset>
          <fieldset className="css-profile-fields"><legend>Compliance</legend><label>Registration number{nestedInput('compliance', 'registration_number')}</label><label>Accreditation details<textarea value={values.compliance.accreditation_details ?? ''} onChange={(event) => updateNested('compliance', 'accreditation_details', event.target.value)} maxLength={1000} /></label><label>Privacy contact{nestedInput('compliance', 'privacy_contact')}</label></fieldset>
          <fieldset className="css-profile-fields"><legend>Media</legend><label>Cover image URL{nestedInput('media', 'cover_image', { type: 'url' })}</label><label>Prospectus URL{nestedInput('media', 'prospectus_url', { type: 'url' })}</label>{nestedArrayInputs('media', 'gallery', 'Gallery image URLs')}</fieldset>
        </div>}
        <div className="css-profile-actions">{!workspaceMode && <button type="button" onClick={() => void save('draft')} disabled={busy}>Save as Draft</button>}<button type="submit" className="css-profile-primary" disabled={busy}>{busy ? 'Saving…' : workspaceMode ? 'Save Changes' : 'Save & Continue →'}</button></div>
      </form>
    </section>
  </main>;
}

export default function OnboardingProfile({ workspaceMode = false }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [state, setState] = useState({ status: 'loading', context: null, identity: { schoolName: '', userName: '' }, message: '' });
  useEffect(() => {
    let cancelled = false;
    async function loadShell() {
      try {
        const token = await requireAccessToken(); const context = await resolveSchoolContext(token);
        if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
        const meResponse = await authenticatedRequest('/auth/me', token); const me = meResponse.ok ? ((await meResponse.json())?.data || {}) : {};
        if (!cancelled) setState({ status: 'ready', context: context.data, identity: { schoolName: context.data.school_name || '', userName: me.name || '' }, message: '' });
      } catch (error) {
        if (error instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
        if (!cancelled) setState({ status: 'error', context: null, identity: { schoolName: '', userName: '' }, message: error.message === 'MULTIPLE_SCHOOLS' ? 'Choose a school membership before opening the profile.' : error.message === 'NO_SCHOOL' ? 'Select a school before editing its profile.' : 'We could not load the authenticated school workspace.' });
      }
    }
    loadShell(); return () => { cancelled = true; };
  }, [retryKey, router]);
  const toggleMenu = () => setMenuOpen((open) => !open);
  const activeItem = workspaceMode ? 'School Profile' : 'Setup Center';
  if (state.status === 'loading') return <WorkspaceShell activeItem={activeItem} progressLabel="—" menuOpen={menuOpen} onMenuToggle={toggleMenu}><main className="css-profile-state" aria-busy="true"><p>Loading your school workspace…</p></main></WorkspaceShell>;
  if (state.status === 'error') return <WorkspaceShell activeItem={activeItem} progressLabel="—" menuOpen={menuOpen} onMenuToggle={toggleMenu}><ProfileState message={state.message} onRetry={() => setRetryKey((key) => key + 1)} /></WorkspaceShell>;
  return <WorkspaceShell schoolName={state.identity.schoolName} userName={state.identity.userName} activeItem={activeItem} setupCompleted={workspaceMode ? true : null} progressLabel={workspaceMode ? undefined : '1'} menuOpen={menuOpen} onMenuToggle={toggleMenu}><ProfileContent context={state.context} workspaceMode={workspaceMode} /></WorkspaceShell>;
}

export function SchoolProfileWorkspace() {
  return <OnboardingProfile workspaceMode />;
}
