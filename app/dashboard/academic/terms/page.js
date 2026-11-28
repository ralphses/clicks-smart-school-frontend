import AcademicTerms from '../../../academic-terms';
import { Suspense } from 'react';

export const metadata = { title: 'Terms Management | Clicks Smart Schools' };

export default function AcademicTermsPage() { return <Suspense fallback={<main className="css-academic-terms css-academic-sessions--state"><p>Loading Terms Management…</p></main>}><AcademicTerms /></Suspense>; }
