import content from './data/financial-management.json';

function FinanceIcon({ name }) {
  const icons = {
    'credit-card': <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-13 5h4" /></>,
    receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6m-6 4h6m-6 4h4" /></>,
    layers: <><path d="m3 7 9-4 9 4-9 4-9-4Zm0 5 9 4 9-4m-18 5 9 4 9-4" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /></>,
    chart: <><path d="M4 20V10h5v10m3 0V4h5v16M4 20h16" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Zm-3.5 9 2.2 2.2 4.8-4.8" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function FinancialDashboard() {
  const dashboard = content.demoDashboard;
  return (
    <div className="css-fin__art" role="img" aria-label="Illustrative fees dashboard with billing totals, collection chart, and recent payment records">
      {/* Code-native approximation pending approved standalone financial dashboard artwork. */}
      <span className="css-fin__strokes" aria-hidden="true"><i /><i /><i /></span>
      <span className="css-fin__device" aria-hidden="true"><span className="css-fin__screen"><span className="css-fin__sidebar"><b><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b><i>⌂ Dashboard</i><i>♙ Students</i><i>▣ Academics</i><i>▣ Attendance</i><i className="is-current">▣ Fees &amp; Payments</i><i>▤ Reports</i></span><span className="css-fin__dashboard"><strong>Fees &amp; Payments</strong><span className="css-fin__filters"><i>{dashboard.academicSession}⌄</i><i>{dashboard.term}⌄</i></span><span className="css-fin__metrics">{dashboard.stats.map((stat) => <i key={stat.label}><b>{stat.value}</b>{stat.label}</i>)}</span><span className="css-fin__bottom"><span className="css-fin__chart"><b>Fee Collection Overview</b><span>{[33, 49, 54, 68, 78, 92].map((height, index) => <i key={height} style={{ height: `${height}%` }}><em>{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'][index]}</em></i>)}</span></span><span className="css-fin__payments"><b>Recent Payments</b>{dashboard.recentPayments.map((payment) => <strong key={payment.name}><span>{payment.name}</span><em>{payment.amount}</em><i>✓</i></strong>)}</span></span></span></span><span className="css-fin__device-base" /></span>
      <span className="css-fin__calculator" aria-hidden="true"><i /><b>{Array.from({ length: 12 }, (_, index) => <em key={index} />)}</b></span><span className="css-fin__coins" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}

export default function FinancialManagement() {
  return (
    <section className="css-fin" id="financial-management" aria-labelledby="css-fin-title">
      <div className="css-fin__container"><div className="css-fin__content"><h2 id="css-fin-title" className="css-fin__title">{content.headline.before}<span>{content.headline.highlight}</span></h2><p className="css-fin__lead">{content.description}</p><div className="css-fin__features">{content.features.map((feature) => <article className="css-fin__feature" key={feature.id}><span className={`css-fin__icon css-fin__icon--${feature.tone}`}><FinanceIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p></div></article>)}</div></div><div className="css-fin__visual"><FinancialDashboard /><p className="css-fin__disclaimer">{content.disclaimer}</p></div></div>
    </section>
  );
}
