import { redirect } from 'next/navigation';

export const metadata = { title: 'Staff & Permissions | Clicks Smart Schools', description: 'Configure staff profiles and school roles after onboarding.' };

export default function Page() { redirect('/dashboard/staff'); }
