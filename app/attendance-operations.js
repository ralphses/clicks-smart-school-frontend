import content from './data/attendance-operations.json';

function AttendanceIcon({ name }) {
  const icons = {
    'calendar-check': <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-9 5 2 2 4-4" /></>,
    users: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c.8-4 2.8-6 6-6s5.2 2 6 6m-2.5-5c2.9-.4 5.2 1.3 6 5" /></>,
    'calendar-days': <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-11 4h2m2 0h2m-6 3h2m2 0h2" /></>,
    'calendar-star': <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-8 3 1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2-1.5-1.5 2-.3 1-2" /></>,
    'calendar-range': <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-10 4h4m-6 3h8" /></>,
    'chart-no-axes-column-increasing': <><path d="M4 20v-7h4v7m4 0V8h4v12m4 0V4h4v16" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function AttendanceDashboard() {
  const dashboard = content.sampleDashboardData;
  return (
    <div className="css-att__art" role="img" aria-label="Illustrative attendance dashboard showing a class attendance summary and sample records">
      {/* Code-native approximation pending approved standalone dashboard artwork. */}
      <span className="css-att__strokes" aria-hidden="true"><i /><i /><i /></span>
      <span className="css-att__plant" aria-hidden="true"><i /><i /><i /><b /></span>
      <span className="css-att__device" aria-hidden="true">
        <span className="css-att__screen">
          <span className="css-att__sidebar"><b><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b><i>⌂ Dashboard</i><i>♙ Students</i><i>▣ Academics</i><i className="is-current">▣ Attendance</i><i>▦ Timetable</i><i>▦ Calendar</i><i>▤ Reports</i></span>
          <span className="css-att__dashboard"><strong>Attendance</strong><span className="css-att__filters"><i>{dashboard.class}⌄</i><i>▣ {dashboard.dateLabel}⌄</i></span><span className="css-att__metrics"><i><b>{dashboard.present}</b>Present</i><i><b>{dashboard.absent}</b>Absent</i><i><b>{dashboard.attendanceRate}</b>Attendance Rate</i></span><span className="css-att__table"><b>{dashboard.class} — Today&apos;s Attendance</b><strong><em>#</em><em>Student</em><em>Status</em></strong>{dashboard.rows.map((row, index) => <strong key={row.student}><em>{index + 1}</em><span>{row.student}</span><em className={row.status === 'Present' ? 'is-present' : 'is-absent'}>{row.status}</em></strong>)}</span></span>
        </span>
        <span className="css-att__device-base" />
      </span>
      <span className="css-att__calendar" aria-hidden="true"><i>•••</i><b>{Array.from({ length: 20 }, (_, index) => <em key={index}>{index === 13 ? '✓' : ''}</em>)}</b></span>
      <span className="css-att__books" aria-hidden="true"><i /><i /><b /></span>
    </div>
  );
}

export default function AttendanceOperations() {
  return (
    <section className="css-att" id="attendance-operations" aria-labelledby="css-att-title">
      <div className="css-att__container">
        <div className="css-att__content">
          <h2 id="css-att-title" className="css-att__title">{content.headline.map((part) => <span className={part.highlight ? 'css-att__accent' : undefined} key={part.text}>{part.text}</span>)}</h2>
          <p className="css-att__lead">{content.description}</p>
          <div className="css-att__features">{content.features.map((feature) => <article className="css-att__feature" key={feature.id}><span className={`css-att__icon css-att__icon--${feature.tone}`}><AttendanceIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p></div></article>)}</div>
        </div>
        <div className="css-att__visual"><AttendanceDashboard /><p className="css-att__disclaimer">{content.sampleDashboardData.disclaimer}</p></div>
      </div>
    </section>
  );
}
