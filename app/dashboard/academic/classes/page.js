import { Suspense } from 'react';
import AcademicClasses from '../../../academic-classes';

export const metadata = { title: 'Classes & Class Arms | Clicks Smart Schools' };

export default function AcademicClassesPage() {
  return <Suspense fallback={<main className="css-academic-classes css-academic-classes--state"><p>Loading Classes &amp; Class Arms…</p></main>}><AcademicClasses /></Suspense>;
}
