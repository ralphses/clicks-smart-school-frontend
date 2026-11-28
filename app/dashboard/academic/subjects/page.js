import { Suspense } from 'react';
import AcademicSubjects from '../../../academic-subjects';

export const metadata = { title: 'Subjects Management | Clicks Smart Schools' };

export default function AcademicSubjectsPage() {
  return <Suspense fallback={<main className="css-academic-subjects css-academic-subjects--state"><p>Loading Subjects Management…</p></main>}><AcademicSubjects /></Suspense>;
}
