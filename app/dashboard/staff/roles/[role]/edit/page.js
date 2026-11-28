import RoleEditorScreen from '../../../../../role-editor';

export const metadata = { title: 'Edit Role | Clicks Smart Schools', description: 'Edit a school-scoped custom role.' };

export default async function Page({ params }) {
  const { role } = await params;
  return <RoleEditorScreen roleId={role} />;
}
