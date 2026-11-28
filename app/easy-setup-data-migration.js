import content from './data/easy-setup-data-migration.json';

function SetupIcon({ name }) {
  const icons = {
    zap: <><path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z" /></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" /></>,
    'file-spreadsheet': <><path d="M6 3h9l3 3v15H6zM15 3v4h4M8 11h8M8 15h8M8 19h8M12 11v8" /></>,
    'check-square': <><path d="M5 3h14v18H5z" /><path d="m8 13 2.5 2.5L16 10" /></>,
    school: <><path d="m3 10 9-5 9 5-9 5-9-5Zm3 3v5h12v-5M9 18v-4m6 4v-4M21 10v7" /></>,
    'refresh-cw': <><path d="M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

function SetupDashboard() {
  const dashboard = content.illustrativeDashboard;
  return <div className="css-setup__art" role="img" aria-label="Illustrative school setup and data migration dashboard preview">
    <span className="css-setup__strokes" aria-hidden="true"><i /><i /><i /></span>
    <div className="css-setup__laptop" aria-hidden="true"><div className="css-setup__screen"><aside className="css-setup__sidebar"><b className="css-setup__brand"><img src="/brand/clicks-graduation-cap.png" alt="" />Clicks<small>Smart Schools</small></b>{['⌂ Dashboard','▣ Schools','♙ Students','▤ Academic Setup','⇧ Data Migration','▥ Reports','⚙ Settings'].map((item,index)=><i className={index===4?'is-current':''} key={item}>{item}</i>)}</aside><section className="css-setup__panel"><header><strong>{dashboard.title}</strong><span>Illustrative preview</span></header><div className="css-setup__steps">{dashboard.steps.map((step,index)=><span className={index<2?'is-done':''} key={step}><b>{index+1}</b>{step}</span>)}</div><div className="css-setup__import"><div><b>{dashboard.heading}</b><p>{dashboard.description}</p><button type="button" disabled aria-label="Browse file is disabled in this static preview">⇧ {dashboard.uploadLabel}</button></div><div className="css-setup__progress"><b>Migration Progress</b>{dashboard.progress.map((item)=><span key={item.label}><i>{item.label}</i><em><strong style={{width:`${item.percent}%`}} /></em><small>{item.percent}%</small></span>)}</div></div></section></div><div className="css-setup__base" /></div>
    <span className="css-setup__books" aria-hidden="true"><i /><i /></span><span className="css-setup__cloud" aria-hidden="true">⇧</span>
  </div>;
}

export default function EasySetupDataMigration() {
  return <section className="css-setup" id="easy-setup-data-migration" aria-labelledby="css-setup-heading"><div className="css-setup__inner"><div className="css-setup__copy"><h2 id="css-setup-heading">{content.headline.before}<span>{content.headline.highlight}</span></h2><p className="css-setup__intro">{content.description}</p><div className="css-setup__features">{content.features.map((feature)=><article className="css-setup__feature" key={feature.id}><span className={`css-setup__icon css-setup__icon--${feature.tone}`}><SetupIcon name={feature.icon} /></span><div><h3>{feature.title}</h3><p>{feature.description}</p><small>Verify before publication</small></div></article>)}</div></div><div className="css-setup__visual"><SetupDashboard /><div className="css-setup__notes"><p>{content.illustrativeDashboard.disclaimer}</p>{content.publicationNotes.map((note)=><p key={note}>{note}</p>)}</div></div></div></section>;
}
