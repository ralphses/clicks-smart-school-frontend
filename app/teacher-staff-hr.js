import content from './data/teacher-staff-hr.json';

function HrIcon({ name }) {
  const icons = {
    'graduation-cap': <><path d="m3 9 9-5 9 5-9 5-9-5Z" /><path d="M7 11v5c2.8 2.3 7.2 2.3 10 0v-5M21 9v6" /></>,
    users: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c.6-4 2.6-6 6-6s5.4 2 6 6M14 15c3.2-.8 5.7.7 6.5 5" /></>,
    'calendar-days': <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18M7 14h.01M12 14h.01M17 14h.01M7 18h.01M12 18h.01" /></>,
    'briefcase-business': <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5h8v2m-13 5h18M10 12v2h4v-2" /></>,
    'book-open': <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5Zm16 0A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z" /></>,
    'chart-no-axes-column-increasing': <><path d="M4 20V10m5 10V6m5 14v-4m5 4V3M2 20h20" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function StaffDashboard() {
  const dashboard = content.dashboardSample;
  return (
    <div className="css-hr__art" role="img" aria-label="Illustrative Clicks Smart Schools staff and human resources dashboard preview">
      <span className="css-hr__strokes" aria-hidden="true"><i /><i /><i /></span>
      <div className="css-hr__laptop" aria-hidden="true">
        <div className="css-hr__screen">
          <aside className="css-hr__sidebar">
            <b className="css-hr__brand"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b>
            {['⌂ Dashboard', '▣ Academics', '♙ Students', '♟ Staff & HR', '▤ Timetable', '▥ Reports', '⚙ Settings'].map((item, index) => <i className={index === 3 ? 'is-current' : ''} key={item}>{item}</i>)}
          </aside>
          <section className="css-hr__panel">
            <header><strong>Staff &amp; HR</strong><span>{dashboard.academicSession}　⌄　{dashboard.term}⌄</span></header>
            <div className="css-hr__stats">
              <i><b>{dashboard.totalStaff}</b><small>Total Staff</small></i>
              <i><b>{dashboard.teachers}</b><small>Teachers</small></i>
              <i><b>{dashboard.nonTeaching}</b><small>Non-Teaching</small></i>
              <i><b>{dashboard.attendanceRate}</b><small>Attendance</small></i>
            </div>
            <div className="css-hr__directory">
              <header><b>Staff Directory</b><span>＋ Add Staff</span></header>
              <div className="css-hr__row css-hr__thead"><b>Staff Member</b><b>Role</b><b>Status</b></div>
              {dashboard.staff.map((staff) => <div className="css-hr__row" key={staff.name}><span>{staff.name}</span><span>{staff.role}</span><em>{staff.status}</em></div>)}
            </div>
          </section>
        </div>
        <div className="css-hr__base" />
      </div>
      <span className="css-hr__books" aria-hidden="true"><i /><i /><b /></span>
      <span className="css-hr__id-card" aria-hidden="true"><i /><strong>Clicks<small>Smart Schools</small></strong><b>●</b><em>Staff ID</em><span>▥▥▥▥▥</span></span>
    </div>
  );
}

export default function TeacherStaffHR() {
  return (
    <section className="css-hr" id="teacher-staff-hr" aria-labelledby="css-hr-heading">
      <div className="css-hr__inner">
        <div className="css-hr__copy">
          <h2 id="css-hr-heading">{content.headline.prefix} <span>{content.headline.highlight}</span></h2>
          <p className="css-hr__intro">{content.description}</p>
          <div className="css-hr__features">
            {content.features.map((feature, index) => <article className="css-hr__feature" key={feature.id}>
              <span className={`css-hr__icon css-hr__icon--${feature.tone}`}><HrIcon name={feature.icon} /></span>
              <div><h3>{feature.title}</h3><p>{feature.description}</p>{index >= 2 && <small className="css-hr__status">Coming soon</small>}</div>
            </article>)}
          </div>
        </div>
        <div className="css-hr__visual"><StaffDashboard /><p className="css-hr__note">{content.publicationNote}</p></div>
      </div>
    </section>
  );
}
