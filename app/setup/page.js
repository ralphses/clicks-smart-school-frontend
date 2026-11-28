import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Setup Center | Clicks Smart Schools',
  description: 'Complete your school setup on Clicks Smart Schools.',
};

export default function SetupPage() {
  redirect('/dashboard/setup');
}
