'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { authenticatedRequest, requireAccessToken, resolveSchoolContext, SessionExpiredError } from './auth-client';
import { WorkspaceShell } from './setup';

const tabs = [
  { id: 'categories', label: 'Fee Categories' },
  { id: 'structures', label: 'Fee Structures' },
  { id: 'payments', label: 'Payment Settings' },
];
const emptyCategory = { code: '', name: '', description: '' };
const emptyPlan = { session_id: '', term_id: '', name: '', currency: 'NGN', effective_from: '', effective_to: '', level_id: '', section_id: '', class_arm_id: '', lines: [] };

function responseData(payload) { return payload?.data || {}; }

async function errorMessage(response, fallback) {
  const payload = await response.json().catch(() => ({}));
  const details = payload?.error?.details;
  if (details && typeof details === 'object') {
    const first = Object.values(details).flat()[0];
    if (first) return String(first);
  }
  return payload?.error?.message || fallback;
}

function formatMoney(amount, currency = 'NGN') {
  const value = Number(amount || 0) / 100;
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value); } catch { return `${currency} ${value.toFixed(2)}`; }
}

function extractCatalogue(payload) {
  const data = responseData(payload);
  const levels = data.levels || data.catalogue?.levels || [];
  return {
    levels,
    sections: levels.flatMap((level) => (level.sections || []).map((section) => ({ ...section, level_id: section.level_id || level.id }))),
    arms: levels.flatMap((level) => (level.sections || []).flatMap((section) => (section.class_arms || section.arms || []).map((arm) => ({ ...arm, level_id: arm.level_id || level.id, section_id: arm.section_id || section.id })))),
  };
}

export default function FeesScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = tabs.some((tab) => tab.id === searchParams.get('tab')) ? searchParams.get('tab') : 'categories';
  const [state, setState] = useState({ status: 'loading', school: '', schoolId: '', categories: [], plans: [], sessions: [], termsBySession: {}, catalogue: { levels: [], sections: [], arms: [] }, message: '' });
  const [category, setCategory] = useState(emptyCategory);
  const [editingCategory, setEditingCategory] = useState(null);
  const [plan, setPlan] = useState(emptyPlan);
  const [editingPlan, setEditingPlan] = useState(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setState((current) => ({ ...current, status: current.status === 'ready' ? 'refreshing' : 'loading', message: '' }));
    try {
      const token = await requireAccessToken();
      const context = await resolveSchoolContext(token);
      if (context.kind !== 'selected') throw new Error(context.kind === 'multiple' ? 'MULTIPLE_SCHOOLS' : 'NO_SCHOOL');
      const schoolId = context.data.school_id;
      const base = `/schools/${encodeURIComponent(schoolId)}`;
      const [categoriesResponse, plansResponse, sessionsResponse, catalogueResponse] = await Promise.all([
        authenticatedRequest(`${base}/fee-categories`, token),
        authenticatedRequest(`${base}/fee-plans`, token),
        authenticatedRequest(`${base}/academic-sessions`, token),
        authenticatedRequest('/me/onboarding/catalogue', token),
      ]);
      if (![categoriesResponse, plansResponse, sessionsResponse].every((response) => response.ok)) throw new Error('FORBIDDEN');
      const categories = responseData(await categoriesResponse.json()).categories || [];
      const plans = responseData(await plansResponse.json()).plans || [];
      const sessions = responseData(await sessionsResponse.json()).items || [];
      const catalogue = catalogueResponse.ok ? extractCatalogue(await catalogueResponse.json()) : { levels: [], sections: [], arms: [] };
      const termsBySession = {};
      await Promise.all(sessions.map(async (session) => {
        const response = await authenticatedRequest(`${base}/academic-sessions/${encodeURIComponent(session.id)}/terms`, token);
        termsBySession[session.id] = response.ok ? (responseData(await response.json()).items || []) : [];
      }));
      setState({ status: 'ready', school: context.data.school_name || '', schoolId, categories, plans, sessions, termsBySession, catalogue, message: '' });
    } catch (error) {
      if (error instanceof SessionExpiredError) { window.location.assign('/login?reason=session_expired'); return; }
      setState((current) => ({ ...current, status: 'error', message: error.message === 'FORBIDDEN' ? 'You do not have permission to manage fee configuration.' : error.message === 'MULTIPLE_SCHOOLS' ? 'Select one school before opening fee settings.' : error.message === 'NO_SCHOOL' ? 'Select a school before opening fee settings.' : 'We could not load fee settings.' }));
    }
  };

  useEffect(() => { void load(); }, []);

  const setTab = (tab) => router.replace(`${pathname}?tab=${tab}`, { scroll: false });
  const closeDialogs = () => { setEditingCategory(null); setCategory(emptyCategory); setEditingPlan(null); setPlan(emptyPlan); };
  const saveCategory = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      const token = await requireAccessToken();
      const id = editingCategory?.id;
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/fee-categories${id ? `/${encodeURIComponent(id)}` : ''}`, token, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...category, code: category.code.trim().toUpperCase() }) });
      if (!response.ok) throw new Error(await errorMessage(response, 'We could not save this fee category.'));
      closeDialogs(); await load();
    } catch (error) { if (error instanceof SessionExpiredError) window.location.assign('/login?reason=session_expired'); else setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); }
  };
  const savePlan = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      const token = await requireAccessToken();
      const id = editingPlan?.id;
      const payload = { ...plan, currency: plan.currency.trim().toUpperCase(), lines: plan.lines.map((line, index) => ({ ...line, sequence: index + 1, amount_minor_units: Number(line.amount_minor_units), is_required: Boolean(line.is_required) })) };
      Object.keys(payload).forEach((key) => { if (payload[key] === '') delete payload[key]; });
      const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/fee-plans${id ? `/${encodeURIComponent(id)}` : ''}`, token, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error(await errorMessage(response, 'We could not save this draft fee plan.'));
      closeDialogs(); await load();
    } catch (error) { if (error instanceof SessionExpiredError) window.location.assign('/login?reason=session_expired'); else setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); }
  };
  const transitionPlan = async (id, action) => {
    setBusy(true);
    try { const token = await requireAccessToken(); const response = await authenticatedRequest(`/schools/${encodeURIComponent(state.schoolId)}/fee-plans/${encodeURIComponent(id)}/${action}`, token, { method: 'POST' }); if (!response.ok) throw new Error(await errorMessage(response, 'We could not update this fee plan.')); await load(); } catch (error) { if (error instanceof SessionExpiredError) window.location.assign('/login?reason=session_expired'); else setState((current) => ({ ...current, message: error.message })); } finally { setBusy(false); }
  };

  const visibleCategories = useMemo(() => state.categories.filter((item) => `${item.name} ${item.code} ${item.description || ''}`.toLowerCase().includes(search.toLowerCase())), [state.categories, search]);
  const visiblePlans = useMemo(() => state.plans.filter((item) => `${item.name} ${item.status}`.toLowerCase().includes(search.toLowerCase())), [state.plans, search]);
  const selectedTerms = plan.session_id ? (state.termsBySession[plan.session_id] || []) : [];
  const addLine = () => setPlan((current) => ({ ...current, lines: [...current.lines, { category_id: state.categories[0]?.id || '', amount_minor_units: 0, is_required: true }] }));
  const editPlan = (item) => setPlan({ ...emptyPlan, session_id: item.session_id || '', term_id: item.term_id || '', name: item.name || '', currency: item.currency || 'NGN', effective_from: item.effective_from || '', effective_to: item.effective_to || '', level_id: item.scope?.level_id || '', section_id: item.scope?.section_id || '', class_arm_id: item.scope?.class_arm_id || '', lines: (item.lines || []).map((line) => ({ category_id: line.category_id, amount_minor_units: line.amount_minor_units, is_required: line.is_required })) });

  if (state.status === 'loading' || state.status === 'refreshing') return <WorkspaceShell schoolName={state.school} userName="" activeItem="Fees" menuOpen={false} onMenuToggle={() => {}}><main className="css-finance-module css-finance-module--state" aria-busy="true"><p>Loading fee settings…</p></main></WorkspaceShell>;
  if (state.status === 'error') return <WorkspaceShell schoolName={state.school} userName="" activeItem="Fees" menuOpen={false} onMenuToggle={() => {}}><main className="css-finance-module css-finance-module--state" role="alert"><p>{state.message}</p><button type="button" onClick={() => void load()}>Try again</button></main></WorkspaceShell>;

  return <WorkspaceShell schoolName={state.school} userName="" activeItem="Fees" menuOpen={false} onMenuToggle={() => {}}><main className="css-finance-module" aria-labelledby="fees-title"><header className="css-finance-module__header"><div><p className="css-finance-module__eyebrow">Finance workspace</p><h1 id="fees-title">Fees &amp; Financial Settings</h1><p>Configure school fee categories and versioned plans. Billing records are not created here.</p></div><span className="css-finance-module__context">{state.school}</span></header>{state.message && <p className="css-finance-module__message" role="alert">{state.message}</p>}<nav className="css-finance-module__tabs" aria-label="Finance settings">{tabs.map((tab) => <button key={tab.id} className={activeTab === tab.id ? 'is-active' : ''} onClick={() => setTab(tab.id)}>{tab.label}{tab.id !== 'payments' && <span>{tab.id === 'categories' ? state.categories.length : state.plans.length}</span>}</button>)}</nav>{activeTab === 'categories' && <section className="css-finance-module__panel"><div className="css-finance-module__toolbar"><div><h2>Fee categories</h2><p>Reusable categories for fee plans.</p></div><button type="button" onClick={() => { setCategory(emptyCategory); setEditingCategory({}); }}>Add category</button></div><input className="css-finance-module__search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search categories…" aria-label="Search fee categories" /><div className="css-finance-module__list">{visibleCategories.map((item) => <article key={item.id}><div><strong>{item.name}</strong><span>{item.code} · {item.status}</span>{item.description && <small>{item.description}</small>}</div><button type="button" className="css-finance-module__button--secondary" onClick={() => { setCategory({ code: item.code, name: item.name, description: item.description || '' }); setEditingCategory(item); }}>Edit</button></article>)}{!visibleCategories.length && <p className="css-finance-module__empty">No fee categories found.</p>}</div></section>}{activeTab === 'structures' && <section className="css-finance-module__panel"><div className="css-finance-module__toolbar"><div><h2>Fee structures</h2><p>Versioned plans with ordered fee lines and class scope.</p></div><button type="button" onClick={() => { setPlan(emptyPlan); setEditingPlan({}); }}>Create structure</button></div><input className="css-finance-module__search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search fee structures…" aria-label="Search fee structures" /><div className="css-finance-module__list">{visiblePlans.map((item) => <article className="css-finance-module__plan" key={item.id}><div><strong>{item.name}</strong><span>{item.currency} · {item.status} · {item.lines?.length || 0} lines</span><small>{item.term?.name || item.term_id || 'Term'} · {formatMoney((item.lines || []).reduce((sum, line) => sum + Number(line.amount_minor_units || 0), 0), item.currency)}</small></div><div className="css-finance-module__row-actions">{item.status === 'draft' && <button type="button" className="css-finance-module__button--secondary" onClick={() => { setEditingPlan(item); editPlan(item); }}>Edit</button>}{item.status === 'draft' && <button type="button" disabled={busy} onClick={() => void transitionPlan(item.id, 'activate')}>Activate</button>}{item.status === 'active' && <button type="button" disabled={busy} onClick={() => void transitionPlan(item.id, 'retire')}>Retire</button>}</div></article>)}{!visiblePlans.length && <p className="css-finance-module__empty">No fee structures found.</p>}</div></section>}{activeTab === 'payments' && <section className="css-finance-module__panel css-finance-module__unavailable"><h2>Payment settings</h2><p>Payment methods, provider settings, school bank accounts, receipt preferences and confirmation policies are not exposed by the current backend contract.</p><span>Configuration unavailable</span></section>}</main>{editingCategory && <div className="css-finance-module__overlay" role="presentation"><div className="css-finance-module__dialog" role="dialog" aria-modal="true" aria-labelledby="category-dialog-title"><button type="button" className="css-finance-module__close" onClick={closeDialogs} aria-label="Close">×</button><h2 id="category-dialog-title">{editingCategory.id ? 'Edit fee category' : 'Add fee category'}</h2><form onSubmit={saveCategory}><label>Code<input value={category.code} onChange={(event) => setCategory({ ...category, code: event.target.value })} required /></label><label>Name<input value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} required /></label><label>Description<textarea value={category.description} onChange={(event) => setCategory({ ...category, description: event.target.value })} /></label><div className="css-finance-module__dialog-actions"><button type="button" className="css-finance-module__button--secondary" onClick={closeDialogs}>Cancel</button><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save category'}</button></div></form></div></div>}{editingPlan && <div className="css-finance-module__overlay" role="presentation"><div className="css-finance-module__dialog css-finance-module__dialog--wide" role="dialog" aria-modal="true" aria-labelledby="plan-dialog-title"><button type="button" className="css-finance-module__close" onClick={closeDialogs} aria-label="Close">×</button><h2 id="plan-dialog-title">{editingPlan.id ? 'Edit fee structure' : 'Create fee structure'}</h2><form onSubmit={savePlan}><label>Plan name<input value={plan.name} onChange={(event) => setPlan({ ...plan, name: event.target.value })} required /></label><div className="css-finance-module__two"><label>Academic session<select value={plan.session_id} onChange={(event) => setPlan({ ...plan, session_id: event.target.value, term_id: '' })} required><option value="">Select session</option>{state.sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}</select></label><label>Term<select value={plan.term_id} onChange={(event) => setPlan({ ...plan, term_id: event.target.value })} required><option value="">Select term</option>{selectedTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label></div><div className="css-finance-module__two"><label>Effective from<input type="date" value={plan.effective_from} onChange={(event) => setPlan({ ...plan, effective_from: event.target.value })} required /></label><label>Effective to<input type="date" value={plan.effective_to} onChange={(event) => setPlan({ ...plan, effective_to: event.target.value })} required /></label></div><label>Class scope (optional)<select value={plan.class_arm_id || ''} onChange={(event) => setPlan({ ...plan, class_arm_id: event.target.value })}><option value="">All classes</option>{state.catalogue.arms.map((arm) => <option key={arm.id} value={arm.id}>{arm.name}</option>)}</select></label><div className="css-finance-module__line-header"><h3>Fee lines</h3><button type="button" className="css-finance-module__button--link" onClick={addLine}>+ Add line</button></div>{plan.lines.map((item, index) => <div className="css-finance-module__line" key={`${item.category_id}-${index}`}><select value={item.category_id} onChange={(event) => setPlan({ ...plan, lines: plan.lines.map((line, lineIndex) => lineIndex === index ? { ...line, category_id: event.target.value } : line) })} required><option value="">Category</option>{state.categories.filter((cat) => cat.status === 'active').map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</select><input type="number" min="0" value={item.amount_minor_units} onChange={(event) => setPlan({ ...plan, lines: plan.lines.map((line, lineIndex) => lineIndex === index ? { ...line, amount_minor_units: event.target.value } : line) })} placeholder="Amount in minor units" required /><label className="css-finance-module__check"><input type="checkbox" checked={Boolean(item.is_required)} onChange={(event) => setPlan({ ...plan, lines: plan.lines.map((line, lineIndex) => lineIndex === index ? { ...line, is_required: event.target.checked } : line) })} /> Required</label><button type="button" className="css-finance-module__button--danger" onClick={() => setPlan({ ...plan, lines: plan.lines.filter((_, lineIndex) => lineIndex !== index) })}>Remove</button></div>)}<p className="css-finance-module__total">Total: {formatMoney(plan.lines.reduce((sum, item) => sum + Number(item.amount_minor_units || 0), 0), plan.currency)}</p><div className="css-finance-module__dialog-actions"><button type="button" className="css-finance-module__button--secondary" onClick={closeDialogs}>Cancel</button><button type="submit" disabled={busy || !plan.lines.length}>{busy ? 'Saving…' : 'Save draft plan'}</button></div></form></div></div>}</WorkspaceShell>;
}
