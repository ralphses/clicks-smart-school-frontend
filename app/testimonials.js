'use client';

import { useEffect, useState } from 'react';

// Illustrative preview-only fixtures from the approved design reference.
// Replace every field with verified, consented testimonial data before production.
const testimonials = [
  {
    id: 'chidi',
    quote: '“Clicks Smart Schools has completely simplified our school operations. From academics to fees and reporting, everything is now in one place and highly efficient.”',
    name: 'Mr. Chidi Okonkwo',
    role: 'School Administrator',
    organization: 'Excellent Heights College, Enugu',
    initials: 'CO',
  },
  {
    id: 'ifeoma',
    quote: '“The career guide and prediction feature is a game changer for our students. It gives them clear direction on suitable courses and JAMB requirements.”',
    name: 'Mrs. Ifeoma Nwosu',
    role: 'Academic Head',
    organization: 'Gracevine Schools, Awka',
    initials: 'IN',
  },
  {
    id: 'tolu',
    quote: '“As a parent, I love the real-time updates on my child’s attendance, results and fees. It keeps me informed and more involved in his learning journey.”',
    name: 'Mrs. Tolu Adebayo',
    role: 'Parent',
    organization: 'Lighthouse Academy, Lagos',
    initials: 'TA',
  },
];

function getVisibleCount() {
  if (window.matchMedia('(max-width: 650px)').matches) {
    return 1;
  }

  if (window.matchMedia('(max-width: 1100px)').matches) {
    return 2;
  }

  return 3;
}

export default function Testimonials() {
  const [visibleCount, setVisibleCount] = useState(3);
  const [startIndex, setStartIndex] = useState(0);
  const maxStart = Math.max(0, testimonials.length - visibleCount);
  const visibleTestimonials = testimonials.slice(startIndex, startIndex + visibleCount);

  useEffect(() => {
    function updateVisibleCount() {
      setVisibleCount(getVisibleCount());
    }

    updateVisibleCount();
    window.addEventListener('resize', updateVisibleCount);
    return () => window.removeEventListener('resize', updateVisibleCount);
  }, []);

  useEffect(() => {
    setStartIndex((currentIndex) => Math.min(currentIndex, maxStart));
  }, [maxStart]);

  function showPrevious() {
    setStartIndex((currentIndex) => Math.max(0, currentIndex - 1));
  }

  function showNext() {
    setStartIndex((currentIndex) => Math.min(maxStart, currentIndex + 1));
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') {
      showPrevious();
    }

    if (event.key === 'ArrowRight') {
      showNext();
    }
  }

  return (
    <section className="css-testimonials" id="testimonials" aria-labelledby="css-testimonials-title" onKeyDown={handleKeyDown}>
      <div className="css-testimonials__inner">
        <p className="css-testimonials__badge"><span aria-hidden="true">❞</span> Testimonials</p>
        <h2 id="css-testimonials-title" className="css-testimonials__title">Trusted by Schools, <em>Loved by Educators</em></h2>
        <p className="css-testimonials__intro">Hear what school administrators, teachers and parents are saying about Clicks Smart Schools.</p>
        <span className="sr-only">Illustrative testimonial preview. Quotes and identities require replacement with verified consented content before production.</span>

        <div className="css-testimonials__grid" aria-live="polite">
          {visibleTestimonials.map((testimonial, index) => (
            <figure className={`css-testimonials__card css-testimonials__card--${index % 3}`} key={testimonial.id}>
              <span className="css-testimonials__quote-icon" aria-hidden="true">“</span>
              <blockquote>{testimonial.quote}</blockquote>
              <figcaption className="css-testimonials__profile">
                <span className="css-testimonials__avatar" aria-hidden="true">{testimonial.initials}</span>
                <span><strong>{testimonial.name}</strong><small>{testimonial.role}<br />{testimonial.organization}</small></span>
              </figcaption>
            </figure>
          ))}
        </div>

        <div className="css-testimonials__controls" aria-label="Testimonial navigation">
          <button type="button" onClick={showPrevious} disabled={startIndex === 0} aria-label="Previous testimonials">←</button>
          <span className="css-testimonials__desktop-dots" aria-hidden="true"><i /><i className="is-active" /><i /></span>
          <span className="css-testimonials__dots" aria-label={`Showing testimonial group ${startIndex + 1} of ${maxStart + 1}`}>
            {Array.from({ length: maxStart + 1 }, (_, index) => (
              <button type="button" key={index} className={index === startIndex ? 'is-active' : ''} onClick={() => setStartIndex(index)} aria-label={`Show testimonial group ${index + 1}`} aria-current={index === startIndex ? 'true' : undefined} />
            ))}
          </span>
          <button type="button" onClick={showNext} disabled={startIndex === maxStart} aria-label="Next testimonials">→</button>
        </div>
      </div>
      <svg className="css-testimonials__wave" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50C260 110 450 10 730 65S1150 100 1440 24V110H0Z" fill="#E9F6FF" />
        <path d="M0 65C210 110 360 20 570 75S1070 100 1440 60V110H0Z" fill="#E8F9EA" />
      </svg>
    </section>
  );
}
