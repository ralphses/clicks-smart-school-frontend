import Link from 'next/link';

function BooksIllustration() {
  return (
    <div className="css-final-cta__art" aria-hidden="true">
      {/* Temporary code-native approximation; replace with approved standalone illustration artwork before production. */}
      <span className="css-final-cta__shadow" />
      <span className="css-final-cta__book css-final-cta__book--green"><i /></span>
      <span className="css-final-cta__book css-final-cta__book--blue"><i /></span>
      <span className="css-final-cta__cap"><i /><b /></span>
    </div>
  );
}

export default function FinalConversionCta() {
  return (
    <section className="css-final-cta" aria-labelledby="css-final-cta-title">
      <div className="css-final-cta__panel">
        <BooksIllustration />
        <div className="css-final-cta__content">
          <h2 id="css-final-cta-title">Ready to run your<br />school <span>smarter?</span></h2>
          <p>Create your school account today and start managing academics, students, fees and more — all in one place.</p>
          <div className="css-final-cta__actions">
            <Link className="css-final-cta__primary" href="/register">
              <span className="css-final-cta__add" aria-hidden="true">+</span> Create School Account <span aria-hidden="true">→</span>
            </Link>
            <Link href="/login" className="css-final-cta__secondary">
              <span className="css-final-cta__login" aria-hidden="true">⇥</span> Log In
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
