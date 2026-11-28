import content from './data/student-management-admissions.json';

function StudentIcon({ name }) {
  const icons = {
    'user-round-plus': <><circle cx="10" cy="8" r="3" /><path d="M4 20c.7-4 2.7-6 6-6s5.3 2 6 6M19 9v6m-3-3h6" /></>,
    'contact-round': <><rect x="4" y="4" width="16" height="16" rx="2" /><circle cx="10" cy="10" r="2" /><path d="M7 16c.5-2 1.5-3 3-3s2.5 1 3 3m2-6h2m-2 3h2m-2 3h2" /></>,
    'graduation-cap': <><path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6c3.6 2.5 8.4 2.5 12 0v-6M22 9v7" /></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" /></>,
    'users-round': <><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M2.5 20c.8-4 2.8-6 5.5-6s4.7 2 5.5 6M10.5 20c.7-3.7 2.7-6 5.5-6 3.1 0 5.2 2 6 6" /></>,
    'cloud-upload': <><path d="M7 18H6a4 4 0 0 1-.5-8A6.5 6.5 0 0 1 18 8.5 4.5 4.5 0 0 1 18 18h-1M12 20V10m-4 4 4-4 4 4" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function StudentDashboard() {
  return (
    <div className="css-students__art" aria-hidden="true">
      {/* Temporary code-native dashboard reconstruction; replace with approved standalone source artwork before production. */}
      <span className="css-students__strokes"><i /><i /><i /></span>
      <span className="css-students__device">
        <span className="css-students__screen">
          <span className="css-students__sidebar"><b><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b><i>⌂ Dashboard</i><i className="is-current">♙ Students</i><i>▱ Admissions</i><i>▣ Academics</i><i>◷ Attendance</i><i>▤ Fees</i><i>▤ Reports</i></span>
          <span className="css-students__dashboard"><strong>Students</strong><span className="css-students__screen-actions"><i>⇧ Import Students</i><b>＋ Add Student</b></span><span className="css-students__metrics"><i><b>1,248</b>Total Students</i><i><b>86</b>New Applications</i><i><b>1,162</b>Admitted</i><i><b>42</b>Graduating</i></span><span className="css-students__table"><b>All Students</b><i>By Class</i><i>By Status</i><strong>Student <em>Class</em><em>Status</em></strong><strong><span>Student A</span><em>JSS 2A</em><em>Active</em></strong><strong><span>Student B</span><em>SSS 1B</em><em>Active</em></strong><strong><span>Student C</span><em>JSS 3A</em><em>Active</em></strong></span></span>
        </span>
        <span className="css-students__device-base" />
      </span>
      <span className="css-students__books"><i /><i /><b /></span>
    </div>
  );
}

export default function StudentManagementAdmissions() {
  return (
    <section className="css-students" id="student-management-admissions" aria-labelledby="css-students-title">
      <div className="css-students__container">
        <div className="css-students__content">
          <h2 id="css-students-title" className="css-students__title">{content.headline.map((part) => <span className={part.highlight ? 'css-students__accent' : undefined} key={part.text}>{part.text}</span>)}</h2>
          <p className="css-students__lead">{content.description}</p>
          <div className="css-students__features">
            {content.features.map((feature) => <article className="css-students__feature" key={feature.id}><span className={`css-students__icon css-students__icon--${feature.tone}`}><StudentIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p></div></article>)}
          </div>
        </div>
        <div className="css-students__visual"><StudentDashboard /></div>
      </div>
    </section>
  );
}
