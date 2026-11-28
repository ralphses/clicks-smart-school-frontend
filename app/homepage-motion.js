'use client';

import { useEffect, useRef } from 'react';

export default function HomepageMotion({ children }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    container.classList.add('homepage-sections--motion');
    const sections = Array.from(container.children).filter((child) => child.tagName === 'SECTION');
    if (!('IntersectionObserver' in window)) {
      sections.forEach((section) => section.classList.add('is-visible'));
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });

    sections.forEach((section, index) => {
      section.style.setProperty('--homepage-motion-delay', `${Math.min(index * 70, 280)}ms`);
      observer.observe(section);
    });

    return () => observer.disconnect();
  }, []);

  return <div ref={containerRef} className="homepage-sections">{children}</div>;
}
