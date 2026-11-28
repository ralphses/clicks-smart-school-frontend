'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const navigationItems = ['Home', 'Features', 'Solutions', 'Resources', 'Pricing'];

function InactiveControl({ children, className, description }) {
  return (
    <button type="button" className={className} aria-disabled="true" aria-describedby="integration-pending" title={description}>
      {children}
    </button>
  );
}

export default function SiteHeader({ activeItem = 'Home' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    let frame = 0;
    function updateScrollState() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setIsScrolled(window.scrollY > 16));
    }

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', updateScrollState);
    };
  }, []);

  return (
    <>
      <header className={isScrolled ? 'site-header is-scrolled' : 'site-header'}>
        <div className="header-inner">
          <span className="brand-mark" aria-label="Clicks Smart Schools">
            {/* Approved Clicks Smart Schools navbar logo supplied in the project assets. */}
            <img src="/hero/clicks-smart-schools-logo-reference.png" alt="Clicks Smart Schools" width="305" height="92" />
          </span>

          <button className="menu-toggle" type="button" aria-label="Toggle navigation" aria-controls="primary-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen((isOpen) => !isOpen)}>
            <span />
            <span />
            <span />
          </button>

          <nav id="primary-navigation" className={menuOpen ? 'primary-nav is-open' : 'primary-nav'} aria-label="Primary navigation">
            {navigationItems.map((item) => (
              item === 'Home' || item === 'Features' ? (
                <Link key={item} href={item === 'Home' ? '/' : '/features'} className={activeItem === item ? 'nav-item is-active' : 'nav-item'} aria-current={activeItem === item ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                  {item}
                </Link>
              ) : (
                <InactiveControl key={item} className={activeItem === item ? 'nav-item is-active' : 'nav-item'} description={`${item} is not connected in this static preview.`}>
                  {item}
                </InactiveControl>
              )
            ))}
            <Link className="mobile-nav-link mobile-nav-link--login" href="/login" onClick={() => setMenuOpen(false)}>Log In</Link>
            <Link className="mobile-nav-link mobile-nav-link--cta" href="/register" onClick={() => setMenuOpen(false)}>Get Started</Link>
          </nav>

          <div className="header-actions">
            <Link className="login-button" href="/login" onClick={() => setMenuOpen(false)}>Log In</Link>
            <Link className="header-cta" href="/register" onClick={() => setMenuOpen(false)}>Get Started</Link>
          </div>
        </div>
      </header>
      <span id="integration-pending" className="sr-only">This control is visible for the static preview and is not connected yet.</span>
    </>
  );
}
