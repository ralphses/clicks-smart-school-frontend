import DepartmentDetailsScreen from '../../../department-details';

export const metadata = { title: 'Department Details | Clicks Smart Schools' };

export default async function Page({ params }) {
  const resolvedParams = await params;

  return <DepartmentDetailsScreen departmentId={resolvedParams.department} />;
}
