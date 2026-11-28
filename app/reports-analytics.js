import content from './data/reports-analytics.json';

function ReportsIcon({ name }) {
  const icons = {
    'chart-no-axes-column': <><path d="M4 20V11m5 9V6m5 14v-4m5 4V3M2 20h20" /></>,
    'trending-up': <><path d="m3 17 6-6 4 4 8-9" /><path d="M15 6h6v6" /></>,
    'chart-pie': <><path d="M12 3v9h9A9 9 0 1 1 12 3Z" /><path d="M16 3a9 9 0 0 1 5 5h-5V3Z" /></>,
    users: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c.6-4 2.6-6 6-6s5.4 2 6 6M14 15c3.2-.8 5.7.7 6.5 5" /></>,
    coins: <><ellipse cx="8" cy="7" rx="5" ry="2.5" /><path d="M3 7v5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7" /><ellipse cx="16" cy="12" rx="5" ry="2.5" /><path d="M11 12v5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-5" /><path d="M8 14.5v3c0 1.4 2.2 2.5 5 2.5" /></>,
    download: <><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function ReportsDashboard() {
  const demo = content.dashboardDemo;
  return (
    <div className="css-reports__art" role="img" aria-label="Illustrative Reports and Analytics dashboard with charts, attendance overview and report preview">
      <span className="css-reports__strokes" aria-hidden="true"><i /><i /><i /></span>
      <div className="css-reports__laptop" aria-hidden="true">
        <div className="css-reports__screen">
          <aside className="css-reports__sidebar"><b className="css-reports__brand"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b>{['⌂ Dashboard','♙ Students','▣ Academics','◷ Attendance','▤ Fees & Payments','▥ Reports','⚙ Settings'].map((item,index)=><i className={index===5?'is-current':''} key={item}>{item}</i>)}</aside>
          <section className="css-reports__panel"><header><strong>Reports &amp; Analytics</strong><span>{demo.academicYear}　⌄　{demo.term}⌄</span></header>
            <div className="css-reports__metrics">{demo.metrics.map((metric)=><i key={metric.label}><b>{metric.value}</b><small>{metric.label}</small></i>)}</div>
            <div className="css-reports__charts"><div className="css-reports__chart"><b>Academic Performance</b><span>{demo.academicPerformance.map((value,index)=><i style={{height:`${value}%`}} key={index} />)}</span></div><div className="css-reports__chart css-reports__line"><b>Fee Collection Trend</b><span>{demo.feeCollection.map((value,index)=><i style={{height:`${value * 3.5}%`}} key={index} />)}</span></div></div>
            <div className="css-reports__lower"><div className="css-reports__attendance"><b>Attendance Overview</b><strong>{demo.attendance.present}%</strong><small>Overall</small><span>● Present　{demo.attendance.present}%<br />● Absent　{demo.attendance.absent}%<br />● Excused　{demo.attendance.excused}%</span></div><div className="css-reports__quick"><b>Quick Reports</b>{demo.quickReports.map((report)=><span key={report}>▤ {report}<i>›</i></span>)}</div></div>
          </section>
        </div><div className="css-reports__base" />
      </div>
      <span className="css-reports__books" aria-hidden="true"><i /><i /></span>
      <span className="css-reports__sheet" aria-hidden="true"><i /><strong>Clicks<small>Smart Schools</small></strong><b>School Report</b><span /><span /><span /><em>▥ ▥ ▥</em></span>
    </div>
  );
}

export default function ReportsAnalytics() {
  return <section className="css-reports" id="reports-analytics" aria-labelledby="css-reports-heading"><div className="css-reports__inner"><div className="css-reports__copy"><h2 id="css-reports-heading">{content.headline.prefix} <span>{content.headline.emphasis}</span></h2><p className="css-reports__intro">{content.description}</p><div className="css-reports__features">{content.features.map((feature)=><article className="css-reports__feature" key={feature.id}><span className={`css-reports__icon css-reports__icon--${feature.tone}`}><ReportsIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p></div></article>)}</div></div><div className="css-reports__visual"><ReportsDashboard /><p className="css-reports__notice">{content.dashboardDemo.label}. {content.availabilityNotice}</p></div></div></section>;
}
