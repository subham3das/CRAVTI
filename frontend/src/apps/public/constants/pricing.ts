export interface BillingCycleOption {
  id: 'monthly' | 'annual' | 'triennial';
  label: string;
  price: string;
  period: string;
  savingsBadge?: string;
  note: string;
}

export interface PricingPlanCardData {
  id: 'monthly' | 'annual' | 'triennial';
  badge: string;
  badgeType: 'starter' | 'popular' | 'value';
  title: string;
  subtitle: string;
  originalPrice: string;
  originalPeriod?: string;
  price: string;
  period: string;
  savingsBadge: string;
  effectiveNote?: string;
  ctaText: string;
  ctaHref: string;
  highlighted?: boolean;
}

export const PRICING_CHIPS = [
  { id: 'monthly', label: 'Monthly', highlight: '₹799/month' },
  { id: 'annual', label: 'Annual', highlight: 'Save ₹1,089' },
  { id: 'triennial', label: '3-Year', highlight: 'Save ₹3,765' },
] as const;

export const PRICING_PLAN_CARDS: PricingPlanCardData[] = [
  {
    id: 'monthly',
    badge: 'Starter',
    badgeType: 'starter',
    title: 'Monthly Plan',
    subtitle: 'Flexible month-to-month software access for modern restaurants.',
    originalPrice: '₹999',
    price: '₹799',
    period: '/month',
    savingsBadge: 'Save ₹200/month',
    ctaText: 'Book Free Demo',
    ctaHref: '/contact',
  },
  {
    id: 'annual',
    badge: 'MOST POPULAR',
    badgeType: 'popular',
    title: 'Annual Plan',
    subtitle: 'Our #1 choice for growing restaurants locking in yearly savings.',
    originalPrice: '₹9,588/year',
    price: '₹8,499',
    period: '/year',
    savingsBadge: 'SAVE ₹1,089',
    ctaText: 'Start Annual Plan',
    ctaHref: '/contact',
    highlighted: true,
  },
  {
    id: 'triennial',
    badge: 'BEST VALUE',
    badgeType: 'value',
    title: '3-Year Plan',
    subtitle: 'Maximum multi-year discount and lowest effective monthly rate.',
    originalPrice: '₹28,764',
    price: '₹24,999',
    period: '/3 years',
    savingsBadge: 'SAVE ₹3,765',
    effectiveNote: 'Only ₹694/month (effective)',
    ctaText: 'Choose 3-Year Plan',
    ctaHref: '/contact',
  },
];

export const PLAN_FEATURES_DETAILED = [
  { id: 'desktop-pos', label: 'Desktop POS' },
  { id: 'offline-billing', label: 'Offline Billing' },
  { id: 'qr-ordering', label: 'QR Ordering' },
  { id: 'live-orders', label: 'Live Order Management' },
  { id: 'kitchen', label: 'Kitchen Management' },
  { id: 'analytics', label: 'Reports & Analytics' },
  { id: 'cloud', label: 'Cloud Dashboard' },
  { id: 'payments', label: 'Counter Billing (Cash, UPI, Card)' },
  { id: 'multi-user', label: 'Multi-user Access' },
  { id: 'support', label: 'Free Lifetime Software Support' },
  { id: 'updates', label: 'Regular Feature Updates' },
] as const;

export const PLAN_COMPARISON_MATRIX = [
  'Desktop POS',
  'Offline Billing',
  'QR Ordering',
  'Cloud Dashboard',
  'Analytics',
  'Kitchen Management',
  'Live Orders',
  'Counter Billing',
  'Multi-user Access',
  'Lifetime Software Support',
  'Regular Updates',
] as const;

export const TRUST_SUPPORT_NOTE = {
  title: 'Free Lifetime Software Support includes:',
  items: [
    'Product assistance',
    'Bug fixes',
    'Software updates',
    'Online technical support',
  ],
  disclaimer:
    'On-site visits, hardware installation, third-party integrations, and custom development are optional paid services.',
};

// Preserved existing exports so dependent pages/metadata remain intact
export const STARTER_PLAN = {
  id: 'starter',
  name: 'Starter Plan',
  badge: 'Complete Restaurant OS',
  tagline:
    'Everything your restaurant needs — Desktop POS, Offline Billing, QR Ordering, Live Orders, Analytics, and GST-Ready Billing.',
  priceDisplay: '₹799',
  pricePeriod: '/month',
  billingCycles: [
    {
      id: 'monthly',
      label: 'Monthly Plan',
      price: '₹799',
      period: '/month',
      note: 'Flexible monthly software subscription',
    },
    {
      id: 'annual',
      label: 'Annual Plan',
      price: '₹8,499',
      period: '/year',
      savingsBadge: 'Save ₹1,089',
      note: 'Billed annually • Best value for growing restaurants',
    },
    {
      id: 'triennial',
      label: '3-Year Plan',
      price: '₹24,999',
      period: '/3 years',
      savingsBadge: 'Save ₹3,765',
      note: 'Long-term rate lock for multi-year peace of mind',
    },
  ] as BillingCycleOption[],
  features: PLAN_FEATURES_DETAILED.map((f) => f.label),
  ctaText: 'Book Free Demo',
  ctaHref: '/contact',
};

export const ONE_TIME_SETUP_FEE = {
  title: 'One-Time Setup Fee',
  price: '₹3,000',
  subtitle: 'Hands-on onboarding so your team goes live smoothly without technical headaches.',
  includes: [
    'Restaurant onboarding',
    'Complete menu setup',
    'QR code generation',
    'Billing configuration',
    'Staff onboarding',
    'Priority setup assistance',
  ],
};

export interface PosComparisonRow {
  feature: string;
  craviti: string;
  traditional: string;
}

export const POS_COMPARISON_ROWS: PosComparisonRow[] = [
  { feature: 'Modern UI', craviti: '✅', traditional: 'Often Dated' },
  { feature: 'Desktop POS', craviti: '✅', traditional: 'Usually Available' },
  { feature: 'Cloud Dashboard', craviti: '✅', traditional: 'Often Add-on' },
  { feature: 'Offline Billing', craviti: '✅', traditional: 'Usually Available' },
  { feature: 'QR Ordering', craviti: '✅', traditional: 'Often Add-on' },
  { feature: 'Live Order Management', craviti: '✅', traditional: 'Varies' },
  { feature: 'Kitchen Order Management', craviti: '✅', traditional: 'Varies' },
  { feature: 'Counter Billing (Cash, UPI, Card)', craviti: '✅', traditional: 'Varies' },
  { feature: 'Reports & Analytics', craviti: '✅', traditional: 'Usually Available' },
  { feature: 'Free Lifetime Software Support', craviti: '✅', traditional: 'Often Add-on' },
  { feature: 'Transparent Pricing', craviti: '✅', traditional: 'Varies' },
];

export const PRICING_FAQ = [
  {
    question: 'What is included in the Starter Plan pricing?',
    answer:
      'Starter Plan is ₹799/month (or ₹8,499/year to save ₹1,089, or ₹24,999 for 3 years to save ₹3,765). It includes Desktop POS, Cloud Dashboard, Offline Billing, QR Ordering, Live Order Management, Kitchen Order Management, Reports & Analytics, GST-Ready Billing, Multi-user Access, Free Lifetime Software Support, and Regular Feature Updates.',
  },
  {
    question: 'What does the ₹3,000 One-Time Setup Fee cover?',
    answer:
      'The ₹3,000 One-Time Setup Fee covers complete restaurant onboarding, full menu setup, custom QR code generation, GST/billing configuration, staff account onboarding, and priority setup assistance.',
  },
  {
    question: 'What does Free Lifetime Software Support include?',
    answer:
      'Free Lifetime Software Support refers to product assistance, bug fixes, and software updates only so your Craviti POS and dashboard stay reliable as your restaurant grows.',
  },
  {
    question: 'How do customer dining payments work?',
    answer:
      'Guests scan the table QR code, place their order, and pay your restaurant directly at the counter using Cash, UPI, or Card. Staff simply mark the bill as paid inside Craviti POS.',
  },
  {
    question: 'Does billing continue if the internet disconnects?',
    answer:
      'Yes. With Offline Billing in our Windows Desktop POS, manual orders, bills, and kitchen slips continue locally in SQLite and automatically sync back when internet returns.',
  },
];
