import Link from 'next/link';

const features = [
  ['academics', 'violet', 'Academics & Results', 'Set up classes, manage assessments, grading and student results.'],
  ['students', 'green', 'Students & Admissions', 'Handle admissions, registration, student records and class placements.'],
  ['attendance', 'blue', 'Attendance Management', 'Track and report student and staff attendance in real time.'],
  ['fees', 'orange', 'Fees & Payments', 'Create fee plans, generate invoices and receive payments securely.'],
  ['parents', 'blue', 'Parent Engagement', 'Keep parents informed with results, attendance, fees and important updates.'],
  ['calendar', 'violet', 'Timetable & Calendar', 'Create class timetables, manage school events and term calendars easily.'],
  ['reports', 'green', 'Reports & Analytics', 'Get real-time insights on academics, finances and overall school performance.'],
  ['career', 'pink', 'Career Guidance', 'Help students explore career paths, course requirements and future opportunities.'],
];

function FeatureIcon({ name }) {
  const icons = {
    academics: <><path d="m2 9 10-5 10 5-10 5L2 9Z" /><path d="M6 11v6c4 3 8 3 12 0v-6M22 9v8" /></>,
    students: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M2 20v-2a7 7 0 0 1 14 0v2H2ZM16 14a6 6 0 0 1 6 6h-4" /></>,
    attendance: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6M17 2v6M3 10h18m-13 5 3 3 5-5" /></>,
    fees: <><ellipse cx="9" cy="6" rx="6" ry="3" /><path d="M3 6v5c0 2 12 2 12 0V6M3 11v5c0 2 12 2 12 0v-5" /><ellipse cx="18" cy="16" rx="4" ry="2" /><path d="M14 16v4c0 2 8 2 8 0v-4" /></>,
    parents: <path d="M4 4h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 7h2m3 0h2m3 0h1" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6M17 2v6M3 10h18M7 14h3m4 0h3M7 18h3" /></>,
    reports: <><path d="M3 21h18M5 18v-5h4v5M11 18V9h4v9M17 18V4h4v14" /><path d="m4 10 6-4 4 2 7-6" /></>,
    career: <><path d="m2 9 10-5 10 5-10 5L2 9Z" /><path d="M6 11v6c4 3 8 3 12 0v-6M22 9v8" /></>,
  };

  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

export default function Features() {
  return (
    <section className="css-features" aria-labelledby="css-features-title" id="homepage-features">
      <div className="css-features-inner">
        <header className="css-features-heading">
          <h2 id="css-features-title">
            Everything Your School Needs<br className="css-features-desktop-break" /> in One{' '}
            <span className="css-features-highlight">
              Powerful Platform
              <svg viewBox="0 0 350 24" preserveAspectRatio="none" aria-hidden="true"><path d="M6 18Q173 -3 344 15" /></svg>
            </span>
          </h2>
          <p>Manage academics, students, fees, communication and school operations seamlessly — all in one place.</p>
        </header>

        <div className="css-features-grid">
          {features.map(([icon, tone, title, description]) => (
            <article className={`css-features-card css-features-tone-${tone}`} key={title}>
              <span className="css-features-icon"><FeatureIcon name={icon} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>

        <div className="css-features-actions">
          <Link href="/features" className="css-features-cta">
            Explore All Features <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
