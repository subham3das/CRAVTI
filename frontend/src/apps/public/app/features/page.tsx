'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { constructMetadata } from '../../lib/seo';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { CORE_FEATURES } from '../../constants/features';
import { LiveProductMockup, MockupVariant } from '../../components/LiveProductMockups';
import { RestaurantFlowTimeline } from '../../sections/RestaurantFlowTimeline';
import { CTABanner } from '../../sections/CTABanner';
import { Reveal } from '../../components/MotionPrimitives';
import {
  Receipt,
  Monitor,
  WifiOff,
  QrCode,
  Activity,
  ChefHat,
  CreditCard,
  BarChart3,
  Cloud,
  Users,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { cn } from '../../lib/utils';

export const metadata = constructMetadata({
  title: 'Features & Capabilities',
  description:
    'Explore Craviti features: POS Billing, Desktop POS, Offline Billing, QR Ordering, Live Order Management, Kitchen Order Management, Razorpay Payments, Reports & Analytics, Cloud Dashboard, and Multi-user Access.',
  path: '/features',
});

const ICON_MAP: Record<string, React.ElementType> = {
  Receipt,
  Monitor,
  WifiOff,
  QrCode,
  Activity,
  ChefHat,
  CreditCard,
  BarChart3,
  Cloud,
  Users,
};

const FEATURE_SHOWCASE_META: Record<
  string,
  { variant: MockupVariant; label: string; workflow: string[] }
> = {
  'desktop-pos': {
    variant: 'desktop-pos',
    label: 'Desktop POS Experience',
    workflow: ['Open Craviti POS', 'Press F2 to search', 'Assign table & cart', 'Send order live'],
  },
  'pos-billing': {
    variant: 'pos-billing',
    label: 'POS Billing & GST Invoices',
    workflow: ['Select served table', 'Apply discount', 'Calculate CGST/SGST', 'Generate PAID bill'],
  },
  'offline-billing': {
    variant: 'offline-billing',
    label: 'Offline Billing',
    workflow: ['Wi-Fi disconnects', 'Save order to SQLite', 'Print local KOT & bill', 'Auto-sync on reconnect'],
  },
  'qr-ordering': {
    variant: 'qr-ordering',
    label: 'QR Ordering',
    workflow: ['Customer scans QR', 'Picks dishes on phone', 'Places order direct', 'Tracks live progress'],
  },
  'live-orders': {
    variant: 'live-orders',
    label: 'Live Order Management',
    workflow: ['Unified QR & POS board', 'Edit active orders', 'Advance prep stages', 'Auto-release table'],
  },
  'kitchen-management': {
    variant: 'kitchen-workflow',
    label: 'Kitchen Workflow',
    workflow: ['Generate 80mm KOT', 'Highlight spice notes', 'Track prep stage', 'Reprint in one click'],
  },
  'razorpay-payments': {
    variant: 'razorpay-payments',
    label: 'Razorpay Payments',
    workflow: ['Choose UPI, Card or Cash', 'Verify Razorpay signature', 'Update bill to PAID', 'Settle to bank'],
  },
  'reports-analytics': {
    variant: 'reports-analytics',
    label: 'Restaurant Analytics',
    workflow: ['Track sales & cost price', 'Inspect profit margins', 'Spot peak rush hours', 'Check live tables'],
  },
  'cloud-dashboard': {
    variant: 'cloud-dashboard',
    label: 'Cloud Dashboard',
    workflow: ['Sign in remotely', 'Edit menu & offer prices', 'Monitor daily totals', 'Sync with Desktop POS'],
  },
  'multi-user-access': {
    variant: 'multi-user-access',
    label: 'Multi-user Access',
    workflow: ['Create staff account', 'Assign role permissions', 'Track shift actions', 'Manage access anytime'],
  },
};

export default function FeaturesPage() {
  const prefersReduced = useReducedMotion();

  return (
    <div className="pt-28 pb-12 bg-white">
      {/* Hero Header */}
      <section className="py-16 sm:py-22 bg-gradient-to-b from-[#FFF7F4] via-white to-white border-b border-slate-100 relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6 relative z-10">
          <Reveal>
            <Badge variant="primary" size="md">
              Platform Capabilities
            </Badge>
          </Reveal>

          <Reveal delay={0.05}>
            <h1 className="text-4xl sm:text-6xl font-extrabold text-[#111827] tracking-tight font-display max-w-4xl mx-auto leading-[1.1]">
              Every Craviti Screen,{' '}
              <span className="text-[#FF6B35]">Built for Real Service</span>
            </h1>
          </Reveal>

          <Reveal delay={0.1}>
            <p className="text-base sm:text-lg text-[#6B7280] max-w-2xl mx-auto font-normal">
              Explore interactive product mockups for Desktop POS, Offline Billing, QR Ordering, Kitchen Slips, Razorpay Payments, Analytics, and Cloud Sync.
            </p>
          </Reveal>

          <Reveal delay={0.15} className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button href="/contact" size="lg" variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Book Free Demo
            </Button>
            <Button href="/pricing" size="lg" variant="outline">
              View Pricing &amp; Plans
            </Button>
          </Reveal>

          {/* Quick Jump Anchor Bar */}
          <Reveal delay={0.2} className="pt-6">
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-5xl mx-auto">
              {CORE_FEATURES.map((f) => {
                const Icon = ICON_MAP[f.iconName] || QrCode;
                return (
                  <a
                    key={f.id}
                    href={`#${f.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 hover:border-[#FF6B35]/50 hover:text-[#FF6B35] text-xs font-bold text-slate-700 shadow-2xs transition-all"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#FF6B35]" />
                    <span>{f.title}</span>
                  </a>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Scroll-Driven Restaurant Flow Timeline */}
      <RestaurantFlowTimeline />

      {/* Alternating Interactive Feature Showcases */}
      <section className="py-12 sm:py-20 bg-slate-50/40 border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-24 sm:space-y-32">
          {CORE_FEATURES.map((feature, idx) => {
            const Icon = ICON_MAP[feature.iconName] || QrCode;
            const meta = FEATURE_SHOWCASE_META[feature.id] || {
              variant: 'desktop-pos' as MockupVariant,
              label: feature.title,
              workflow: [],
            };
            const isEven = idx % 2 === 0;

            return (
              <div
                key={feature.id}
                id={feature.id}
                className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
              >
                {/* Explanation, Benefits & Example Workflow Column */}
                <Reveal className={cn('space-y-6 lg:col-span-5', !isEven && 'lg:order-2')}>
                  <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#FFF7F4] border border-[#FFD5C5] text-[#FF6B35] text-xs font-bold">
                    <Icon className="w-4 h-4" />
                    <span>{meta.label}</span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight font-display">
                      {feature.title}
                    </h2>
                    <p className="text-sm font-semibold text-[#FF6B35]">{feature.tagline}</p>
                  </div>

                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">
                    {feature.description}
                  </p>

                  {/* Benefits List */}
                  <div className="space-y-2.5 pt-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                      Key Benefits
                    </span>
                    <ul className="space-y-2">
                      {feature.bulletPoints.map((bp) => (
                        <li key={bp} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 font-medium">
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                          <span>{bp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Example Workflow Pills */}
                  {meta.workflow.length > 0 && (
                    <div className="pt-3 border-t border-slate-200/70 space-y-2.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                        Example Workflow
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {meta.workflow.map((step, sIdx) => (
                          <React.Fragment key={step}>
                            <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-800 shadow-2xs">
                              {sIdx + 1}. {step}
                            </span>
                            {sIdx < meta.workflow.length - 1 && (
                              <span className="text-slate-400 text-xs">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                </Reveal>

                {/* Interactive Animated UI Preview Column */}
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.55 }}
                  whileHover={prefersReduced ? undefined : { y: -4 }}
                  className={cn('lg:col-span-7', !isEven && 'lg:order-1')}
                >
                  <LiveProductMockup variant={meta.variant} />
                </motion.div>
              </div>
            );
          })}
        </div>
      </section>

      <CTABanner />
    </div>
  );
}
