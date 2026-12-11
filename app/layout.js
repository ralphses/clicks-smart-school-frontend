import '@fullcalendar/react/skeleton.css';
import './globals.css';

export const metadata = {
  title: 'Clicks Smart Schools | All-in-One School Management Platform',
  description:
    'A static Clicks Smart Schools hero prototype for modern school management.',
  icons: {
    icon: '/brand/clicks-graduation-cap.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
