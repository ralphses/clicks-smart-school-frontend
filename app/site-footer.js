const productLinks = [
  ['Features', '#homepage-features'],
  ['How It Works', '#how-it-works'],
  ['Testimonials', '#testimonials'],
];

export default function SiteFooter() {
  return (
    <footer className="css-footer" id="site-footer">
      <svg className="css-footer__wave" viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H1440V78C1205 121 995 111 739 98S247 126 0 72Z" fill="#e5f6ff" />
        <path d="M0 74C247 128 485 88 739 100s465 22 701-22v72H0Z" fill="#081a4a" />
        <path d="M0 74C247 128 485 88 739 100s465 22 701-22" fill="none" stroke="#61d42f" strokeWidth="9" />
      </svg>
      <div className="css-footer__inner">
        <div className="css-footer__content">
          <section className="css-footer__brand" aria-label="Clicks Smart Schools">
            <div className="css-footer__brand-lockup">
              {/* Official Clicks Smart Schools symbol supplied by the user. */}
              <img src="/brand/clicks-graduation-cap.png" alt="" className="css-footer__logo" width="96" height="84" />
              <strong>Clicks<br />Smart Schools</strong>
            </div>
            <p>A modern, all-in-one school management solution for Nigerian schools—academics, operations, engagement and student success.</p>
          </section>

          <nav className="css-footer__nav" aria-label="Product links">
            <h2>Product</h2>
            <ul>{productLinks.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul>
          </nav>

          <section className="css-footer__newsletter" aria-labelledby="css-footer-newsletter-title">
            <h2 id="css-footer-newsletter-title">Stay in the Loop</h2>
            <p>Get product updates, school tips and announcements from Clicks Smart Schools.</p>
            <form aria-describedby="css-footer-newsletter-notice">
              <label className="sr-only" htmlFor="footer-email">Email address</label>
              <input id="footer-email" type="email" placeholder="Enter your email address" autoComplete="email" disabled />
              <button type="button" disabled>Subscribe</button>
            </form>
            <p id="css-footer-newsletter-notice" className="css-footer__notice">Newsletter subscriptions are coming soon.</p>
          </section>
        </div>

        <div className="css-footer__bottom">
          <p>© 2026 Clicks Smart Schools. All rights reserved.</p>
          <p className="css-footer__powered">Powered by <strong>Clicks Technology Limited</strong></p>
        </div>
      </div>
    </footer>
  );
}
