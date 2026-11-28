'use client';

import SiteFooter from './site-footer';
import SiteHeader from './site-header';

export default function AuthShell({
  children,
  title,
  description,
  headingId,
  className = '',
}) {
  return <div className={`auth-public-shell ${className}`.trim()}>
    <SiteHeader activeItem="" />
    <main className="auth-public-main" aria-labelledby={headingId}>
      <div className="auth-public-decoration" aria-hidden="true" />
      <section className="auth-public-intro">
        <h1 id={headingId}>{title}</h1>
        <span className="auth-public-underline" aria-hidden="true" />
        <p>{description}</p>
      </section>
      <section className="auth-public-card">{children}</section>
    </main>
    <SiteFooter />
  </div>;
}
