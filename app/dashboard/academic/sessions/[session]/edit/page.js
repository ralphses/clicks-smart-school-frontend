import AcademicSessionEditor from '../../../../../academic-session-editor';

export const metadata = { title: 'Edit Academic Session | Clicks Smart Schools' };

export default async function EditAcademicSessionPage({ params }) {
  const resolved = await params;
  return <AcademicSessionEditor sessionId={resolved.session} />;
}
