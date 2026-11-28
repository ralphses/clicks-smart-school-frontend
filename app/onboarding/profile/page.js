import { redirect } from 'next/navigation';

export const metadata = {
  title: 'School Profile & Branding | Clicks Smart Schools',
  description: 'Complete your school profile during onboarding.',
};

export default function OnboardingProfilePage() {
  redirect('/dashboard/setup/profile');
}
