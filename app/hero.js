import Link from 'next/link';
import SiteHeader from './site-header';

function InactiveControl({ children, className, description }) {
  return (
    <button
      type="button"
      className={className}
      aria-disabled="true"
      aria-describedby="integration-pending"
      title={description}
    >
      {children}
    </button>
  );
}

export default function Hero({ children, footer }) {
  return (
    <div className="site-shell">
      <SiteHeader activeItem="Home" />

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              <span>Manage Your School</span>
              <span>in One Simple,</span>
              <span className="hero-highlight">Powerful Platform</span>
            </h1>
            <p className="hero-description">
              Handle academics, students, fees, communication and more — securely and efficiently, all in one place.
            </p>

            <div className="hero-actions">
              <Link className="primary-cta" href="/register">
                Get Started for Your School <span aria-hidden="true">→</span>
              </Link>
              <InactiveControl className="secondary-cta" description="Watch Demo is not connected in this static preview.">
                <span className="play-icon" aria-hidden="true">▶</span> Watch Demo
              </InactiveControl>
            </div>
          </div>

          <div className="hero-visual">
            {/* Screenshot-derived dashboard crop. Replace with clean, approved source artwork before production. */}
            <img src="/hero/minimal-dashboard-reference-crop.png" alt="School management dashboard displayed on a laptop with academic summaries" width="990" height="700" />
          </div>
          <svg className="hero-wave" viewBox="0 0 1672 130" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C390 84 650 151 940 118S1380 17 1672 40V130H0Z" fill="#e0f9e7" /></svg>
        </section>
        {children}
      </main>

      {footer}
    </div>
  );
}
