'use client';

import { useState } from 'react';
import faqContent from './data/faqs.json';

function FaqIcon({ itemId }) {
  const icons = {
    'faq-01': <><circle cx="9" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M3 20c.7-4 3-6 6-6s5.3 2 6 6M11 20c.6-3 2.3-5 5-5 3.2 0 5.3 2 6 5" /></>,
    'faq-02': <><circle cx="12" cy="13" r="7" /><path d="M12 9v4l3 2M9 3h6M12 3v3M5 6 3.5 4.5M19 6l1.5-1.5" /></>,
    'faq-03': <><path d="m3 8 9-5 9 5-9 5-9-5ZM6 12l6 3 6-3M6 16l6 3 6-3" /></>,
    'faq-04': <><path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" /><path d="m8.7 12.2 2.2 2.2 4.5-4.5" /></>,
    'faq-05': <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    'faq-06': <><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M2.5 20c.8-4 2.8-6 5.5-6s4.7 2 5.5 6M10.5 20c.7-3.7 2.7-6 5.5-6 3.1 0 5.2 2 6 6" /></>,
    'faq-07': <><path d="M12 16V4M8 8l4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></>,
  };

  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[itemId]}</svg>;
}

function FaqIllustration() {
  return (
    <div className="css-faq__illustration" aria-hidden="true">
      {/* Temporary code-native approximation; replace with approved standalone illustration art before production. */}
      <span className="css-faq__ray css-faq__ray--one" />
      <span className="css-faq__ray css-faq__ray--two" />
      <span className="css-faq__ray css-faq__ray--three" />
      <span className="css-faq__plant"><i /><i /><i /><b /></span>
      <span className="css-faq__book css-faq__book--blue"><i /></span>
      <span className="css-faq__book css-faq__book--green"><i /></span>
      <span className="css-faq__laptop"><span className="css-faq__screen"><img src="/brand/clicks-graduation-cap.png" alt="" /></span><b /></span>
      <span className="css-faq__cup"><i /><i /><i /></span>
    </div>
  );
}

export default function FAQ() {
  const [openItemId, setOpenItemId] = useState(faqContent.items[faqContent.initiallyOpen]?.id ?? null);

  const toggleItem = (itemId) => {
    setOpenItemId((currentItemId) => (currentItemId === itemId ? null : itemId));
  };

  return (
    <section className="css-faq" id="faq" aria-labelledby="css-faq-title">
      <div className="css-faq__container">
        <h2 id="css-faq-title" className="css-faq__title">{faqContent.heading} <em>{faqContent.headingHighlight}</em></h2>
        <p className="css-faq__subtitle">{faqContent.subtitle}</p>

        <div className="css-faq__layout">
          <div className="css-faq__visual"><FaqIllustration /></div>
          <div className="css-faq__items">
            {faqContent.items.map((item) => {
              const isOpen = item.id === openItemId;
              const panelId = `css-faq-panel-${item.id}`;
              const buttonId = `css-faq-button-${item.id}`;

              return (
                <article className={`css-faq__item${isOpen ? ' is-open' : ''}`} key={item.id}>
                  <h3>
                    <button id={buttonId} type="button" aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggleItem(item.id)}>
                      <span className={`css-faq__icon css-faq__icon--${item.tone}`}><FaqIcon itemId={item.id} /></span>
                      <span className="css-faq__question">{item.question}</span>
                      <span className="css-faq__chevron" aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={panelId} className="css-faq__answer" role="region" aria-labelledby={buttonId} hidden={!isOpen}>
                    <p>{item.answer}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
