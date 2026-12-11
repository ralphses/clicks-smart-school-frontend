import content from './data/academic-management.json';

function AcademicIcon({ name }) {
  const icons = {
    layers: <><path d="m3 8 9-5 9 5-9 5-9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    'file-text': <><path d="M6 3h9l3 3v15H6z" /><path d="M9 11h6M9 15h6M9 7h3" /></>,
    'clipboard-check': <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5V3h6v1.5M8 13l2 2 5-5" /></>,
    'book-open': <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5ZM20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5A2.5 2.5 0 0 1 20 22V5.5Z" /></>,
    'chart-no-axes-column-increasing': <><path d="M4 20V10h4v10M10 20V5h4v15M16 20V2h4v18M2 20h20" /></>,
    monitor: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  };

  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[name]}</svg>;
}

export default function AcademicManagementMarketing() {
  return (
    <section className="css-academic-marketing" id="academic-management" aria-labelledby="academic-marketing-title">
      <div className="css-academic-marketing__container">
        <div className="css-academic-marketing__content">
          <p className="css-academic-marketing__eyebrow">{content.eyebrow}</p>
          <h2 id="academic-marketing-title">Streamline Teaching, Assessment and <span>Results</span></h2>
          <p className="css-academic-marketing__lead">{content.description}</p>
          <div className="css-academic-marketing__features">
            {content.features.map((feature) => (
              <article key={feature.id} className={`css-academic-marketing__feature css-academic-marketing__feature--${feature.tone}`}>
                <span><AcademicIcon name={feature.icon} /></span>
                <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
              </article>
            ))}
          </div>
        </div>
        <div className="css-academic-marketing__visual" aria-hidden="true">
          <div className="css-academic-marketing__art">
            <span className="css-academic-marketing__book css-academic-marketing__book--blue" />
            <span className="css-academic-marketing__book css-academic-marketing__book--green" />
            <span className="css-academic-marketing__cap" />
            <span className="css-academic-marketing__paper"><i /><i /><i /></span>
          </div>
        </div>
      </div>
    </section>
  );
}
