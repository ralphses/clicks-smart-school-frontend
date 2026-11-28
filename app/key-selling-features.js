const benefits = [
  ['school', 'green', 'All-in-One Management', 'Handle academics, students, fees, attendance and more in one place.'],
  ['engagement', 'blue', 'Stronger Engagement', 'Keep parents, teachers and students connected with real-time updates.'],
  ['career', 'yellow', 'Career Guide & Prediction', 'Help students explore career paths, course requirements and JAMB options.'],
  ['security', 'purple', 'Secure & Reliable', 'Your school data is safe, private and always accessible.'],
];

function SellingFeatureIcon({ kind }) {
  if (kind === 'school') {
    return <svg viewBox="0 0 112 112" aria-hidden="true"><rect x="16" y="43" width="80" height="53" rx="5" fill="#d8f5e1" stroke="#0B1B4D" strokeWidth="3" /><path d="M10 44 56 13l46 31" stroke="#16B33E" strokeWidth="9" strokeLinejoin="round" /><rect x="46" y="67" width="20" height="29" rx="3" fill="#1264F4" /><path d="M27 57h12m34 0h12" stroke="#0B1B4D" strokeWidth="7" /></svg>;
  }

  if (kind === 'engagement') {
    return <svg viewBox="0 0 112 112" aria-hidden="true"><circle cx="40" cy="39" r="17" fill="#f0bf8f" /><circle cx="78" cy="39" r="17" fill="#e6aa81" /><path d="M13 94c0-24 11-37 27-37s27 13 27 37" fill="#1264F4" /><path d="M50 94c0-24 11-37 27-37s27 13 27 37" fill="#16B33E" /><path d="m47 24 9-9 9 9" stroke="#0B1B4D" strokeWidth="4" strokeLinecap="round" /></svg>;
  }

  if (kind === 'career') {
    return <svg viewBox="0 0 112 112" aria-hidden="true"><rect x="17" y="16" width="78" height="80" rx="10" fill="#fff" stroke="#0B1B4D" strokeWidth="3" /><path d="M28 74 46 54l16 10 22-32" stroke="#16B33E" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><path d="m71 32 13 0 0 13" stroke="#16B33E" strokeWidth="6" strokeLinecap="round" /><path d="M30 84h48" stroke="#1264F4" strokeWidth="4" strokeLinecap="round" /></svg>;
  }

  return <svg viewBox="0 0 112 112" aria-hidden="true"><rect x="27" y="46" width="58" height="54" rx="8" fill="#e5dbff" stroke="#0B1B4D" strokeWidth="4" /><path d="M38 46V34a18 18 0 0 1 36 0v12" stroke="#7B2FEA" strokeWidth="8" /><circle cx="56" cy="71" r="7" fill="#7B2FEA" /><path d="M56 78v9" stroke="#7B2FEA" strokeWidth="5" /></svg>;
}

export default function KeySellingFeatures() {
  return (
    <section className="css-pub004" id="why-choose-clicks" aria-labelledby="css-pub004-title">
      <div className="css-pub004__container">
        <h2 id="css-pub004-title" className="css-pub004__title">The Smarter Way to Run <span>Your School</span></h2>
        <p className="css-pub004__subtitle">A modern, secure and all-in-one solution that helps your school work smarter, engage better and prepare students for the future.</p>
        <div className="css-pub004__grid">
          {benefits.map(([icon, tone, title, description]) => (
            <article className={`css-pub004__card css-pub004__card--${tone}`} key={title}>
              <div className="css-pub004__illustration"><SellingFeatureIcon kind={icon} /></div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
      <svg className="css-pub004__waves" viewBox="0 0 1600 150" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 56Q390 130 760 90T1600 53V150H0Z" fill="#e7f5ff" />
        <path d="M0 90Q240 152 520 130T1120 123T1600 87V150H0Z" fill="#e3f9e7" />
      </svg>
    </section>
  );
}
