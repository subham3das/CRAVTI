import { Hero } from '../sections/Hero';
import { LogoCloud } from '../sections/LogoCloud';
import { ProblemSolution } from '../sections/ProblemSolution';
import { FeatureGrid } from '../sections/FeatureGrid';
import { RestaurantFlowTimeline } from '../sections/RestaurantFlowTimeline';
import { WhyRestaurantsChoose } from '../sections/WhyRestaurantsChoose';
import { IntegrationsSection } from '../sections/IntegrationsSection';
import { HowItWorks } from '../sections/HowItWorks';
import { ProductPreviews } from '../sections/ProductPreviews';
import { SecurePayments } from '../sections/SecurePayments';
import { PricingSection } from '../sections/PricingSection';
import { RoadmapSection } from '../sections/RoadmapSection';
import { FAQSection } from '../sections/FAQSection';
import { CTABanner } from '../sections/CTABanner';

export default function HomePage() {
  return (
    <>
      <Hero />
      <LogoCloud />
      <RestaurantFlowTimeline />
      <FeatureGrid />
      <WhyRestaurantsChoose />
      <IntegrationsSection />
      <ProblemSolution />
      <HowItWorks />
      <ProductPreviews />
      <SecurePayments />
      <PricingSection />
      <RoadmapSection />
      <FAQSection />
      <CTABanner />
    </>
  );
}
