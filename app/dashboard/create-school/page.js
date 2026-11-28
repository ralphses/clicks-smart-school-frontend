import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Create School | Clicks Smart Schools',
  description: 'Create a school workspace from your authenticated account.',
};

export default function CreateSchoolPage() {
  redirect('/dashboard');
}
