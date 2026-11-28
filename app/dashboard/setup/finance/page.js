import { redirect } from 'next/navigation';

export const metadata = { title: 'Finance Settings | Clicks Smart Schools', description: 'Configure fee categories and fee structures after onboarding.' };

export default function Page() { redirect('/dashboard/fees'); }
