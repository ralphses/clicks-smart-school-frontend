import Link from 'next/link';

const steps = [
  {
    number: '1',
    tone: 'green',
    title: 'Set Up Your School',
    description: 'Create your school account, add key details and configure preferences.',
    illustration: '/how-it-works/setup-approximation.svg',
    alt: 'Illustration of a laptop showing school setup steps',
  },
  {
    number: '2',
    tone: 'blue',
    title: 'Add People & Information',
    description: 'Import or add students, teachers, classes and other essential school data.',
    illustration: '/how-it-works/people-approximation.svg',
    alt: 'Illustration of school staff and student profiles',
  },
  {
    number: '3',
    tone: 'purple',
    title: 'Manage & Grow',
    description: 'Run academic, financial and daily operations, engage parents and track school performance.',
    illustration: '/how-it-works/manage-approximation.svg',
    alt: 'Illustration of a laptop dashboard with school performance charts',
  },
];

export default function HowItWorks() {
  return (
    <section className="css-hiw" id="how-it-works" aria-labelledby="css-hiw-heading">
      <div className="css-hiw__inner">
        <p className="css-hiw__badge"><span aria-hidden="true">▶</span> How It Works</p>
        <h2 id="css-hiw-heading" className="css-hiw__heading">
          Get Your School Running in <span className="css-hiw__highlight">3 Simple Steps</span>
        </h2>
        <p className="css-hiw__intro">Set up, manage and engage your school community quickly and easily.</p>

        <ol className="css-hiw__steps">
          {steps.map((step, index) => (
            <li className={`css-hiw__step css-hiw__step--${step.tone}`} key={step.number}>
              <div className="css-hiw__step-heading">
                <span className="css-hiw__number">{step.number}</span>
                <h3>{step.title}</h3>
              </div>
              {/* Reconstructed approximation from the supplied PUB-003 asset pack. */}
              <img className="css-hiw__illustration" src={step.illustration} alt={step.alt} width="360" height="210" />
              <p className="css-hiw__description">{step.description}</p>
              {index < steps.length - 1 && <span className="css-hiw__connector" aria-hidden="true">›</span>}
            </li>
          ))}
        </ol>

        <div className="css-hiw__actions">
          <Link href="/register" className="css-hiw__cta">
            Get Started Today <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

    </section>
  );
}
