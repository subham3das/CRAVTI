import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { PublicLayout } from './PublicLayout';
import { Loader } from '../../shared/components/Loader';
import { NotFoundPage } from '../../shared/components/NotFoundPage';

const HomePage = lazy(() => import('./app/page'));
const AboutPage = lazy(() => import('./app/about/page'));
const FeaturesPage = lazy(() => import('./app/features/page'));
const PricingPage = lazy(() => import('./app/pricing/page'));
const JoinPage = lazy(() => import('./app/join/page'));
const ContactPage = lazy(() => import('./app/contact/page'));
const HelpPage = lazy(() => import('./app/help/page'));
const ResourcesPage = lazy(() => import('./app/resources/page'));
const SecurityPage = lazy(() => import('./app/security/page'));
const BlogPage = lazy(() => import('./app/blog/page'));
const BlogSlugPage = lazy(() => import('./app/blog/[slug]/page'));
const CaseStudiesPage = lazy(() => import('./app/case-studies/page'));
const CaseStudySlugPage = lazy(() => import('./app/case-studies/[slug]/page'));

const AcceptableUsePolicyPage = lazy(() => import('./app/acceptable-use-policy/page'));
const CancellationPolicyPage = lazy(() => import('./app/cancellation-policy/page'));
const CcpaPage = lazy(() => import('./app/ccpa/page'));
const CookiePolicyPage = lazy(() => import('./app/cookie-policy/page'));
const CustomerTermsPage = lazy(() => import('./app/customer-terms/page'));
const DataProcessingAgreementPage = lazy(() => import('./app/data-processing-agreement/page'));
const DisclaimerPage = lazy(() => import('./app/disclaimer/page'));
const GdprPage = lazy(() => import('./app/gdpr/page'));
const MerchantAgreementPage = lazy(() => import('./app/merchant-agreement/page'));
const MerchantTermsPage = lazy(() => import('./app/merchant-terms/page'));
const PaymentPolicyPage = lazy(() => import('./app/payment-policy/page'));
const PrivacyPolicyPage = lazy(() => import('./app/privacy-policy/page'));
const RefundPolicyPage = lazy(() => import('./app/refund-policy/page'));
const SecurityPolicyPage = lazy(() => import('./app/security-policy/page'));
const ShippingPolicyPage = lazy(() => import('./app/shipping-policy/page'));
const TermsAndConditionsPage = lazy(() => import('./app/terms-and-conditions/page'));

export const PublicRoutes = () => {
  return (
    <Suspense fallback={<Loader fullScreen message="Loading page..." />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="features" element={<FeaturesPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="blog" element={<BlogPage />} />
          <Route path="blog/:slug" element={<BlogSlugPage />} />
          <Route path="case-studies" element={<CaseStudiesPage />} />
          <Route path="case-studies/:slug" element={<CaseStudySlugPage />} />
          <Route path="acceptable-use-policy" element={<AcceptableUsePolicyPage />} />
          <Route path="cancellation-policy" element={<CancellationPolicyPage />} />
          <Route path="ccpa" element={<CcpaPage />} />
          <Route path="cookie-policy" element={<CookiePolicyPage />} />
          <Route path="customer-terms" element={<CustomerTermsPage />} />
          <Route path="data-processing-agreement" element={<DataProcessingAgreementPage />} />
          <Route path="disclaimer" element={<DisclaimerPage />} />
          <Route path="gdpr" element={<GdprPage />} />
          <Route path="merchant-agreement" element={<MerchantAgreementPage />} />
          <Route path="merchant-terms" element={<MerchantTermsPage />} />
          <Route path="payment-policy" element={<PaymentPolicyPage />} />
          <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="refund-policy" element={<RefundPolicyPage />} />
          <Route path="security-policy" element={<SecurityPolicyPage />} />
          <Route path="shipping-policy" element={<ShippingPolicyPage />} />
          <Route path="terms-and-conditions" element={<TermsAndConditionsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
};

export default PublicRoutes;
