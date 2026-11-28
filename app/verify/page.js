import { Suspense } from 'react';
import RegistrationFlow from '../registration-flow';

export const metadata = {
  title: 'Verify Account | Clicks Smart Schools',
  description: 'Verify your Clicks Smart Schools account contact.',
};

export default function VerifyPage() {
  return <Suspense fallback={<main className="css-registration-loading">Loading verification…</main>}><RegistrationFlow initialStep={1} /></Suspense>;
}
