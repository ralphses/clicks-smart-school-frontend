'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

const emptyCategory = { code: '', name: '', description: '' };
const emptyPlan = { session_id: '', term_id: '', name: '', currency: 'NGN', effective_from: '', effective_to: '', lines: [] };

export default function FinanceOnboarding() {
  const router = useRouter();
  const [tab, setTab] = useState('categories');
  const [data, setData] = useState(null);
  const [category, setCategory] = useState(emptyCategory);
  const [plan, setPlan] = useState(emptyPlan);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setError('');
    try {
      const token = await requireAccessToken();
      await resolveSchoolContext(token);
      const response = await authenticatedRequest('/me/onboarding/finance', token);
      if (!response.ok) throw new Error('Finance setup is unavailable.');
      setData((await response.json())?.data || null);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setError(reason.message || 'We could not load finance setup.');
    }
  }

  useEffect(() => { void load(); }, []);

  const sessions = data?.sessions || [];
  const selectedSession = sessions.find((session) => session.id === plan.session_id);
  const terms = selectedSession?.terms || [];
  const categories = data?.categories || [];
  const plans = data?.plans || [];

  function addLine() { setPlan((current) => ({ ...current, lines: [...current.lines, { category_id: categories[0]?.id || '', amount_minor_units: 0, sequence: current.lines.length + 1, is_required: true }] })); }
  function updateLine(index, field, value) { setPlan((current) => ({ ...current, lines: current.lines.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: field === 'amount_minor_units' ? Number(value) : value } : line) })); }
  function editPlan(value) { setPlan({ ...emptyPlan, ...value, id: value.id, lines: (value.lines || []).map((line) => ({ category_id: line.category_id, amount_minor_units: line.amount_minor_units, sequence: line.sequence, is_required: line.is_required })) }); setTab('structures'); }

  async function save(mode) {
    if (!data || busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const token = await requireAccessToken();
      const payload = { version: data.version, source_revision: data.source_revision, categories, plans };
      const response = await authenticatedRequest(`/me/onboarding/finance${mode === 'draft' ? '/draft' : ''}`, token, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || 'Finance setup could not be saved.');
      setData(result.data); setMessage(mode === 'draft' ? 'Draft saved.' : 'Finance setup saved.');
      if (mode === 'final' && result.data?.onboarding?.steps?.['finance-settings'] === 'VALID') router.replace('/dashboard/setup');
    } catch (reason) {
      if (reason instanceof SessionExpiredError) { router.replace('/login?reason=session_expired'); return; }
      setError(reason.message || 'Finance setup could not be saved.');
    } finally { setBusy(false); }
  }

  const activePlans = useMemo(() => plans.filter((item) => item.status !== 'retired'), [plans]);
  if (!data && !error) return <WorkspaceShell activeItem="Setup Center"><main className="css-finance-module css-finance-module--state"><p>Loading finance setup…</p></main></WorkspaceShell>;

  return <WorkspaceShell activeItem="Setup Center" progressLabel={data?.onboarding?.steps?.['finance-settings'] || '—'}>
    <main className="css-finance-module css-onb011-finance">
      <div className="css-finance-module__header"><div><h1>Finance Setup</h1><p>Configure fee categories and fee structures for your school.</p></div><span className="css-finance-module__status">Step 7 · Finance setup</span></div>
      {error && <div className="css-finance-module__alert css-finance-module__alert--error" role="alert">{error} <button type="button" onClick={() => void load()}>Retry</button></div>}
      {message && <div className="css-finance-module__alert" role="status">{message}</div>}
      <div className="css-finance-module__tabs" role="tablist"><button type="button" className={tab === 'categories' ? 'is-active' : ''} onClick={() => setTab('categories')}>Fee Categories ({categories.length})</button><button type="button" className={tab === 'structures' ? 'is-active' : ''} onClick={() => setTab('structures')}>Fee Structures ({activePlans.length})</button><button type="button" className={tab === 'payments' ? 'is-active' : ''} onClick={() => setTab('payments')}>Payment Settings</button></div>
      {tab === 'payments' ? <section className="css-finance-module__empty"><h2>Payment Settings unavailable</h2><p>The current backend does not expose payment providers, bank accounts, receipts, notifications or confirmation preferences.</p></section> : tab === 'categories' ? <section className="css-finance-module__panel"><div className="css-finance-module__panel-head"><h2>Fee Categories</h2><button type="button" onClick={() => setCategory(emptyCategory)}>New category</button></div><form className="css-finance-module__form" onSubmit={(event) => { event.preventDefault(); if (!category.code || !category.name) return; setData((current) => ({ ...current, categories: [...(current.categories || []), { ...category, id: `local-${Date.now()}`, status: 'active' }] })); setCategory(emptyCategory); }}><input aria-label="Category code" placeholder="CODE" value={category.code} onChange={(event) => setCategory({ ...category, code: event.target.value.toUpperCase() })} /><input aria-label="Category name" placeholder="Category name" value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} /><input aria-label="Description" placeholder="Description (optional)" value={category.description} onChange={(event) => setCategory({ ...category, description: event.target.value })} /><button type="submit">Add category</button></form><div className="css-finance-module__list">{categories.map((item) => <div className="css-finance-module__row" key={item.id}><strong>{item.code}</strong><span>{item.name}</span><small>{item.description || '—'}</small></div>)}</div></section> : <section className="css-finance-module__panel"><div className="css-finance-module__panel-head"><h2>Fee Structures</h2><button type="button" onClick={() => setPlan(emptyPlan)}>New fee plan</button></div><form className="css-finance-module__form css-finance-module__form--plan" onSubmit={(event) => { event.preventDefault(); if (!plan.session_id || !plan.term_id || !plan.name || !plan.effective_from || !plan.effective_to || !plan.lines.length) return; setData((current) => ({ ...current, plans: [...(current.plans || []), { ...plan, id: `local-${Date.now()}`, status: 'draft', lines: plan.lines.map((line, index) => ({ ...line, sequence: index + 1 })) }] })); setPlan(emptyPlan); }}><select aria-label="Academic session" value={plan.session_id} onChange={(event) => setPlan({ ...plan, session_id: event.target.value, term_id: '' })}><option value="">Select session</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}</select><select aria-label="Academic term" value={plan.term_id} onChange={(event) => setPlan({ ...plan, term_id: event.target.value })}><option value="">Select term</option>{terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select><input aria-label="Plan name" placeholder="Plan name" value={plan.name} onChange={(event) => setPlan({ ...plan, name: event.target.value })} /><input aria-label="Effective from" type="date" value={plan.effective_from} onChange={(event) => setPlan({ ...plan, effective_from: event.target.value })} /><input aria-label="Effective to" type="date" value={plan.effective_to} onChange={(event) => setPlan({ ...plan, effective_to: event.target.value })} />{plan.lines.map((line, index) => <div className="css-finance-module__line" key={`${index}-${line.category_id}`}><select aria-label={`Line ${index + 1} category`} value={line.category_id} onChange={(event) => updateLine(index, 'category_id', event.target.value)}>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><input aria-label={`Line ${index + 1} amount`} type="number" min="0" value={line.amount_minor_units} onChange={(event) => updateLine(index, 'amount_minor_units', event.target.value)} /><button type="button" onClick={() => setPlan((current) => ({ ...current, lines: current.lines.filter((_, lineIndex) => lineIndex !== index) }))}>Remove</button></div>)}<button type="button" onClick={addLine}>Add fee line</button><button type="submit">Add fee plan</button></form><div className="css-finance-module__list">{plans.map((item) => <button type="button" className="css-finance-module__row" key={item.id} onClick={() => editPlan(item)}><strong>{item.name}</strong><span>{item.currency} · {item.status}</span><small>{item.lines?.length || 0} fee lines</small></button>)}</div></section>}
      <footer className="css-onb011-finance__actions"><button type="button" disabled={busy} onClick={() => void save('draft')}>Save as Draft</button><button type="button" disabled={busy} onClick={() => void save('final')}>Save &amp; Continue</button></footer>
    </main>
  </WorkspaceShell>;
}
