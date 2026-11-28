import { Suspense } from 'react';
import RegistrationFlow from '../registration-flow';

export const metadata = {
  title: 'Create Account | Clicks Smart Schools',
  description: 'Create your personal Clicks Smart Schools account.',
};

export default function RegisterRoute() {
  return <Suspense fallback={<main className="css-registration-loading">Loading registration…</main>}><RegistrationFlow initialStep={0} /></Suspense>;
}
