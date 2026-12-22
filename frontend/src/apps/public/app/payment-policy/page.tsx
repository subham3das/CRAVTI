import { notFound } from 'next/navigation';
import { constructMetadata } from '../../lib/seo';
import { LegalLayout } from '../../components/LegalLayout';
import { LEGAL_DOCS } from '../../constants/legal';

export const metadata = constructMetadata({
  title: 'Billing & Payment Policy',
  description:
    'Guide to Craviti Pay at Counter dining billing, zero sensitive credential storage, restaurant-recorded Cash/UPI/Card payments, and software subscriptions.',
  path: '/payment-policy',
});

export default function PaymentPolicyPage() {
  const doc = LEGAL_DOCS['payment-policy'];
  if (!doc) notFound();
  return <LegalLayout document={doc} />;
}

