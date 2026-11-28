'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import SiteHeader from './site-header';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1';

export default function LegalPolicyPage({ type, title }) {
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/public/legal-policies?per_page=100`, { headers: { Accept: 'application/json' } })
      .then(async (response) => { if (!response.ok) throw new Error('unavailable'); return response.json(); })
      .then(async (payload) => {
        const summary = (payload.data || []).find((item) => item.policy_type === type);
        if (!summary?.id) return null;
        const detailResponse = await fetch(`${API_BASE}/public/legal-policies/${encodeURIComponent(summary.id)}`, { headers: { Accept: 'application/json' } });
        if (!detailResponse.ok) throw new Error('unavailable');
        return (await detailResponse.json()).data?.policy || null;
      })
      .then((policy) => setPolicy(policy))
      .catch(() => setError('This policy is not available right now. Please try again later.'));
  }, [type]);

  return <div className="legal-page-shell"><SiteHeader activeItem="" /><main className="legal-page" aria-labelledby="legal-policy-title"><Link href="/register" className="legal-page__back">← Back to registration</Link><h1 id="legal-policy-title">{policy?.title || title}</h1>{policy && <p className="legal-page__meta">Published version {policy.version}</p>}{error && <p role="alert" className="onb001__alert">{error}</p>}{policy?.sections?.map((section) => <section key={section.heading}><h2>{section.heading}</h2><p>{section.body}</p></section>)}{!policy && !error && <p>Loading the current published policy…</p>}</main></div>;
}
