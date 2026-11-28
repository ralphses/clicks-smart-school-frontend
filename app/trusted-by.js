const illustrativeSchools = [
  { name: 'Gracefield College', tone: 'gold', initials: 'GC' },
  { name: 'BrightFuture Academy', tone: 'green', initials: 'BA' },
  { name: 'Kingsville High School', tone: 'violet', initials: 'KH' },
  { name: 'Cedarwood Academy', tone: 'blue', initials: 'CA' },
  { name: 'Heritage College', tone: 'red', initials: 'HC' },
  { name: 'Lighthouse Academy', tone: 'navy', initials: 'LA' },
];

function SchoolCrest({ initials }) {
  return (
    <svg viewBox="0 0 120 126" aria-hidden="true" focusable="false">
      <path d="M60 5 105 21v35c0 31-20 51-45 64C35 107 15 87 15 56V21L60 5Z" className="css-trusted__crest-shield" />
      <path d="M29 58h62M38 47l22-12 22 12M43 58v17m17-17v17m17-17v17M34 77h52" className="css-trusted__crest-school" />
      <text x="60" y="104" textAnchor="middle" className="css-trusted__crest-initials">{initials}</text>
    </svg>
  );
}

export default function TrustedBy() {
  return (
    <section className="css-trusted" id="trusted-by" aria-labelledby="css-trusted-title">
      {/* Prototype-only fictional fixtures chosen by the user. Replace with approved partner data before production. */}
      <div className="css-trusted__inner">
        <p className="css-trusted__badge"><span aria-hidden="true">♣</span> Trusted by Schools</p>
        <h2 id="css-trusted-title">Trusted by <em>Leading Schools</em></h2>
        <p className="css-trusted__intro">Powering schools across Nigeria to deliver better learning and school management.</p>
        <span className="sr-only">Illustrative partner preview. The schools shown are not verified customers or endorsements and require approved data before production.</span>

        <ul className="css-trusted__grid" aria-label="Illustrative school partner placeholders">
          {illustrativeSchools.map((school) => (
            <li className={`css-trusted__card css-trusted__card--${school.tone}`} key={school.name}>
              <SchoolCrest initials={school.initials} />
              <span>{school.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
