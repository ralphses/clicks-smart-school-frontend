import Hero from './hero';
import Features from './features';
import HowItWorks from './how-it-works';
import KeySellingFeatures from './key-selling-features';
import Testimonials from './testimonials';
import TrustedBy from './trusted-by';
import FAQ from './faq';
import FinalConversionCta from './final-conversion-cta';
import SiteFooter from './site-footer';
import HomepageMotion from './homepage-motion';

export default function Home() {
  return (
    <Hero footer={<SiteFooter />}>
      <HomepageMotion>
        <Features />
        <HowItWorks />
        <KeySellingFeatures />
        <Testimonials />
        <TrustedBy />
        <FAQ />
        <FinalConversionCta />
      </HomepageMotion>
    </Hero>
  );
}
