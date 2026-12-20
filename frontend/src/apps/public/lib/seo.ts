import { SITE_CONFIG } from '../constants/site';

interface SEOProps {
  title?: string;
  description?: string;
  path?: string;
  ogImage?: string;
  keywords?: string[];
}

export function constructMetadata({
  title,
  description = SITE_CONFIG.description,
  path = '',
  ogImage = SITE_CONFIG.ogImage,
  keywords = [
    'Restaurant POS',
    'QR Code Ordering',
    'Contactless Dining',
    'Kitchen Display System',
    'KDS',
    'Razorpay Restaurant Settlement',
    'Digital Menu',
    'Restaurant Analytics',
    'Craviti',
  ],
}: SEOProps = {}) {
  const fullTitle = title
    ? `${title} | ${SITE_CONFIG.name}`
    : `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`;

  return {
    title: fullTitle,
    description,
    keywords,
    path,
    ogImage,
  };
}
