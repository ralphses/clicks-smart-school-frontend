import Link from 'next/link';

export const metadata = {
  title: 'Registration link retired | Clicks Smart Schools',
  description: 'This registration link is no longer active.',
};

export default function SetPasswordPage() {
  return <main className="css-registration-loading"><h1>This registration link is no longer active</h1><p>New accounts now register with a password before verification.</p><Link href="/register">Start personal registration</Link></main>;
}
