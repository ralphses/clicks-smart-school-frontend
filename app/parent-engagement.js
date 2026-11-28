import content from './data/parent-engagement.json';

function ParentIcon({ name }) {
  const icons = {
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /></>,
    'message-square': <><path d="M4 5h16v12H8l-4 3V5Zm5 5h6m-6 3h4" /></>,
    'chart-column': <><path d="M4 20v-7h4v7m4 0V9h4v11m4 0V4h4v16M4 20h16" /></>,
    'credit-card': <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18m-13 5h4" /></>,
    'messages-square': <><path d="M4 5h13v10H8l-4 3V5Zm16 5v9l-3-2h-7" /></>,
    users: <><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M2.5 20c.8-4 2.8-6 5.5-6s4.7 2 5.5 6M10.5 20c.7-3.7 2.7-6 5.5-6 3.1 0 5.2 2 6 6" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function ParentDashboard() {
  const dashboard = content.dashboardDemo;
  return <div className="css-parent__art" role="img" aria-label="Illustrative parent communication dashboard and parent portal phone preview"><span className="css-parent__strokes" aria-hidden="true"><i /><i /><i /></span><span className="css-parent__device" aria-hidden="true"><span className="css-parent__screen"><span className="css-parent__sidebar"><b><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b><i>⌂ Dashboard</i><i>▣ Academics</i><i>▣ Attendance</i><i>▣ Fees &amp; Payments</i><i className="is-current">▣ Communication</i><i>♙ Parents</i><i>▤ Reports</i></span><span className="css-parent__dashboard"><strong>Parent Communication</strong><span className="css-parent__new">＋ New Message</span><span className="css-parent__channels">{dashboard.channels.map((channel) => <i key={channel.name}><b>{channel.name}</b>{'sent' in channel ? `Sent: ${channel.sent}` : `Published: ${channel.published}`}</i>)}</span><span className="css-parent__bottom"><span className="css-parent__announcements"><b>Recent Announcements</b>{dashboard.announcements.map((announcement) => <strong key={announcement.title}><span>{announcement.title}</span><em>{announcement.date}</em></strong>)}</span><span className="css-parent__engagement"><b>Parent Engagement</b><i><strong>{dashboard.engagement}</strong><em>Active Parents</em></i><span>{dashboard.activeParents}</span></span></span></span></span><span className="css-parent__device-base" /></span><span className="css-parent__books" aria-hidden="true"><i /><i /></span><span className="css-parent__phone" aria-hidden="true"><i /><b><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks <small>Smart Schools</small></b><span className="css-parent__phone-photo"><i /><i /></span><strong>{['My Child', 'Academic Progress', 'Fees & Payments', 'Notices'].map((item) => <em key={item}>{item}<b>›</b></em>)}</strong><small>Home　Messages　Account</small></span></div>;
}

export default function ParentEngagement() {
  return <section className="css-parent" id="parent-engagement" aria-labelledby="css-parent-title"><div className="css-parent__container"><div className="css-parent__content"><h2 id="css-parent-title" className="css-parent__title">{content.headline.prefix}<span>{content.headline.highlight}</span></h2><p className="css-parent__lead">{content.description}</p><div className="css-parent__features">{content.features.map((feature) => <article className="css-parent__feature" key={feature.id}><span className={`css-parent__icon css-parent__icon--${feature.tone}`}><ParentIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p></div></article>)}</div></div><div className="css-parent__visual"><ParentDashboard /><p className="css-parent__disclaimer">{content.dashboardDemo.disclaimer}</p><p className="css-parent__capability">{content.capabilityDisclaimer}</p></div></div></section>;
}
