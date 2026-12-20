'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { LiveProductMockup, MockupVariant } from '../components/LiveProductMockups';
import {
  Monitor,
  WifiOff,
  Smartphone,
  ChefHat,
  BarChart3,
  CreditCard,
  ArrowRight,
} from 'lucide-react';
import { cn } from '../lib/utils';

const PRODUCT_TABS: Array<{ id: MockupVariant; label: string; icon: React.ElementType }> = [
  { id: 'desktop-pos', label: 'Desktop POS', icon: Monitor },
  { id: 'offline-billing', label: 'Offline Billing', icon: WifiOff },
  { id: 'qr-ordering', label: 'QR Ordering (Mobile)', icon: Smartphone },
  { id: 'kitchen-workflow', label: 'Kitchen Ticket (KOT)', icon: ChefHat },
  { id: 'razorpay-payments', label: 'Billing & Razorpay', icon: CreditCard },
  { id: 'reports-analytics', label: 'Reports & Analytics', icon: BarChart3 },
];

export const ProductPreviews = () => {
  const [activeTab, setActiveTab] = useState<MockupVariant>('desktop-pos');
  const prefersReduced = Boolean(useReducedMotion());

  return (
    <section className="py-24 bg-slate-900 text-white relative overflow-hidden" id="product-showcase">
      {/* Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[520px] bg-[#FF6B35]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative z-10">
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <Badge variant="primary" size="md">
            Live Product Mockups
          </Badge>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white font-display">
            Designed for Speed Across{' '}
            <span className="text-[#FF6B35]">Every Screen</span>
          </h2>
          <p className="text-sm sm:text-base text-slate-400 font-normal">
            Switch between Desktop POS, Offline Billing, Mobile QR Menu, 80mm Kitchen Slips, Razorpay Billing, and Analytics.
          </p>
        </div>

        {/* Animated Tab Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 p-1.5 rounded-2xl bg-slate-800/80 max-w-5xl mx-auto border border-slate-700">
          {PRODUCT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative px-4 py-2.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer',
                  isActive ? 'text-white' : 'text-slate-400 hover:text-white'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="product-showcase-tab"
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="absolute inset-0 rounded-xl bg-[#FF6B35] shadow-soft"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Interactive Mockup Stage */}
        <div className="max-w-4xl mx-auto min-h-[380px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              <LiveProductMockup variant={activeTab} />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Action Link */}
        <div className="text-center flex flex-wrap items-center justify-center gap-3">
          <Button href="/contact" size="md" variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
            Book Free Demo For Your Restaurant
          </Button>
          <Button href="/features" size="md" variant="outline" className="text-slate-900">
            Explore Full Feature Walkthrough
          </Button>
        </div>
      </div>
    </section>
  );
};
