import content from './data/administration-security-access.json';

function AdminIcon({ name }) {
  const icons = {
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1h-2.6v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H6.4v-2.6h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5v-.1H15v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1V14h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
    users: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c.6-4 2.6-6 6-6s5.4 2 6 6M14 15c3.2-.8 5.7.7 6.5 5" /></>,
    network: <><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4m-6 4v-2h12v2M6 12h12" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.3 8-8 10-4.7-2-8-5-8-10V6l8-3Z" /><path d="m8 12 2.5 2.5L16 9" /></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" /></>,
    cloud: <><path d="M7 19h10a4 4 0 0 0 .8-7.9A6 6 0 0 0 6 9.5 4.5 4.5 0 0 0 7 19Z" /><path d="M12 11v6m0 0 2.5-2.5M12 17l-2.5-2.5" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function AdminDashboard() {
  const demo = content.demo;
  return <div className="css-admin__art" role="img" aria-label="Illustrative school administration dashboard and role access phone preview">
    <span className="css-admin__strokes" aria-hidden="true"><i /><i /><i /></span>
    <div className="css-admin__laptop" aria-hidden="true"><div className="css-admin__screen"><aside className="css-admin__sidebar"><b className="css-admin__brand"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b>{['⌂ Dashboard','▣ Schools','♙ Users & Roles','▤ Academic Setup','⚙ Administration','▥ Audit Logs','◈ Backups','⚙ Settings'].map((item,index)=><i className={index===0?'is-current':''} key={item}>{item}</i>)}</aside><section className="css-admin__panel"><header><strong>School Administration</strong><span>{demo.school}　⌄</span></header><div className="css-admin__metrics">{[[demo.schools,'Schools'],[demo.users,'Users'],[demo.classes,'Classes'],[demo.subjects,'Subjects'],[demo.systemStatus,'System']].map(([value,label])=><i key={label}><b>{value}</b><small>{label}</small></i>)}</div><div className="css-admin__lower"><div className="css-admin__setup"><b>School Setup</b>{['School Profile','Academic Structure','Sessions & Terms','Classes & Subjects'].map((item)=><span key={item}>{item}<i>›</i></span>)}</div><div className="css-admin__health"><b>System Health</b><strong>{demo.systemHealth}</strong><small>Illustrative</small><span>✓ System Security<br />✓ Data Backup <em>{demo.lastBackup}</em><br />✓ Uptime <em>{demo.uptime}</em></span></div></div></section></div><div className="css-admin__base" /></div>
    <span className="css-admin__books" aria-hidden="true"><i /><i /></span><span className="css-admin__shield" aria-hidden="true"><i>●</i><b>▣</b></span><span className="css-admin__phone" aria-hidden="true"><strong><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></strong><b>Role Access</b>{demo.roles.map((role)=><em key={role}>{role}<i>›</i></em>)}</span>
  </div>;
}

export default function AdministrationSecurityAccess() {
  return <section className="css-admin" id="administration-security-access" aria-labelledby="css-admin-heading"><div className="css-admin__inner"><div className="css-admin__copy"><h2 id="css-admin-heading">{content.heading.before}<span>{content.heading.highlight}</span></h2><p className="css-admin__intro">{content.description}</p><div className="css-admin__features">{content.features.map((feature)=><article className="css-admin__feature" key={feature.id}><span className={`css-admin__icon css-admin__icon--${feature.tone}`}><AdminIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p><small>Verify before publication</small></div></article>)}</div></div><div className="css-admin__visual"><AdminDashboard /><p className="css-admin__notice">{content.demo.disclaimer}</p></div></div></section>;
}
