import FeesScreen from '../../fees';
import { Suspense } from 'react';

export const metadata = { title: 'Fees & Financial Settings | Clicks Smart Schools', description: 'Configure school fee categories and plans.' };

export default function Page() { return <Suspense fallback={<main className="css-finance-module css-finance-module--state"><p>Loading fee settings…</p></main>}><FeesScreen /></Suspense>; }
