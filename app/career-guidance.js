import content from './data/career-guidance.json';

function CareerIcon({ name }) {
  const icons = {
    target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><path d="m15 9 5-5m-3 0h3v3" /></>,
    'graduation-cap': <><path d="m3 9 9-5 9 5-9 5-9-5Z" /><path d="M7 11v5c2.8 2.3 7.2 2.3 10 0v-5M21 9v6" /></>,
    'chart-no-axes-column-increasing': <><path d="M4 20V10m5 10V6m5 14v-4m5 4V3M2 20h20" /></>,
    compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.3 4.7-4.7 2.3 2.3-4.7 4.7-2.3Z" /></>,
    'book-open': <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Zm16 0A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z" /></>,
    school: <><path d="m3 10 9-5 9 5-9 5-9-5Zm3 3v5h12v-5M9 18v-4m6 4v-4M21 10v7" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function CareerDashboard() {
  const dashboard = content.illustrativeDashboard;
  return (
    <div className="css-career__art" role="img" aria-label="Illustrative Career Guide dashboard and student career journey phone preview">
      <span className="css-career__strokes" aria-hidden="true"><i /><i /><i /></span>
      <div className="css-career__laptop" aria-hidden="true">
        <div className="css-career__screen">
          <aside className="css-career__sidebar">
            <b className="css-career__brand"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b>
            {['⌂ Dashboard', '♙ Students', '▣ Academics', '♟ Career Guide', '◈ JAMB & Admission', '▤ Reports', '⚙ Settings'].map((item, index) => <i className={index === 3 ? 'is-current' : ''} key={item}>{item}</i>)}
          </aside>
          <section className="css-career__panel">
            <header><strong>Career Guide</strong><span>Illustrative preview</span></header>
            <div className="css-career__student"><span className="css-career__avatar">●</span><b>{dashboard.student}<small>{dashboard.class}　|　Age: {dashboard.age}</small></b><strong>Career Match <em>{dashboard.careerMatchPercent}%</em></strong></div>
            <div className="css-career__dashboard-grid">
              <div className="css-career__paths"><b>Recommended Career Paths</b>{dashboard.recommendedPaths.map((path) => <span key={path.name}><i>{path.name}</i><em>{path.match}% Match</em></span>)}</div>
              <div className="css-career__steps"><b>Next Steps</b>{dashboard.nextSteps.map((step) => <span key={step}>✓ {step}</span>)}</div>
            </div>
            <div className="css-career__subjects"><b>Subject Requirements (JAMB)</b>{dashboard.jambSubjectExample.map((subject) => <span key={subject}>{subject}</span>)}</div>
          </section>
        </div>
        <div className="css-career__base" />
      </div>
      <span className="css-career__books" aria-hidden="true"><i /><i /><b /></span>
      <span className="css-career__phone" aria-hidden="true"><i /><strong><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></strong><b>My Career Journey</b>{['Career Match', 'JAMB Info', 'Schools & Courses', 'Study Plan'].map((item) => <em key={item}>{item}<i>›</i></em>)}</span>
    </div>
  );
}

export default function CareerGuidance() {
  return (
    <section className="css-career" id="career-guidance" aria-labelledby="css-career-heading">
      <div className="css-career__inner">
        <div className="css-career__copy">
          <h2 id="css-career-heading">{content.headline.before}<span>{content.headline.highlight}</span></h2>
          <p className="css-career__intro">{content.description}</p>
          <div className="css-career__features">
            {content.features.map((feature) => <article className="css-career__feature" key={feature.id}>
              <span className={`css-career__icon css-career__icon--${feature.tone}`}><CareerIcon name={feature.icon} /></span>
              <div><h3>{feature.title}</h3><p>{feature.description}</p><small className="css-career__status">Coming soon</small></div>
            </article>)}
          </div>
        </div>
        <div className="css-career__visual"><CareerDashboard /><div className="css-career__notices"><p>{content.notices.availability}</p><p>{content.notices.prediction}</p><p>{content.notices.admissions}</p></div></div>
      </div>
    </section>
  );
}
