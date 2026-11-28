import { Suspense } from 'react';
import AcademicAssignments from '../../../academic-assignments';

export const metadata = { title: 'Teacher–Subject Assignment | Clicks Smart Schools' };

export default function AcademicAssignmentsPage() {
  return <Suspense fallback={<main className="css-academic-assignments css-academic-assignments--state"><p>Loading Teacher–Subject Assignment…</p></main>}><AcademicAssignments /></Suspense>;
}
