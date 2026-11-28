import { Suspense } from 'react';
import AcademicAllocation from '../../../academic-allocation';

export const metadata = { title: 'Subject Allocation | Clicks Smart Schools' };

export default function AcademicAllocationPage() {
  return <Suspense fallback={<main className="css-academic-allocation css-academic-allocation--state"><p>Loading Subject Allocation…</p></main>}><AcademicAllocation /></Suspense>;
}
