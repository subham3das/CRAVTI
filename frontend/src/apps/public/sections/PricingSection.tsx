'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  PRICING_CHIPS,
  PRICING_PLAN_CARDS,
  PLAN_FEATURES_DETAILED,
  PLAN_COMPARISON_MATRIX,
  TRUST_SUPPORT_NOTE,
  ONE_TIME_SETUP_FEE,
} from '../constants/pricing';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Cloud,
  CreditCard,
  Flame,
  Monitor,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { cn } from '../lib/utils';

interface PricingSectionProps {
  isFullPage?: boolean;
}

const FEATURE_ICONS: Record<string, React.ElementType> = {
  'desktop-pos': Monitor,
  'offline-billing': WifiOff,
  'qr-ordering': QrCode,
  'live-orders': ClipboardList,
  kitchen: ChefHat,
  analytics: BarChart3,
  cloud: Cloud,
  payments: CreditCard,
  'multi-user': Users,
  support: ShieldCheck,
  updates: Sparkles,
};

export const PricingSection: React.FC<PricingSectionProps> = ({ isFullPage: _isFullPage = false }) => {
  const prefersReduced = Boolean(useReducedMotion());
  const [selectedChip, setSelectedChip] = useState<'monthly' | 'annual' | 'triennial'>('annual');

  return (
    <section
      className={cn(
        'relative overflow-hidden bg-gradient-to-b from-[#FFF8F4] via-[#FFFDFB] to-[#FFF4EC]',
        _isFullPage ? 'pt-10 pb-24 sm:pt-14 sm:pb-28' : 'py-24 sm:py-28'
      )}
      id="pricing"
    >
      {/* Subtle Restaurant-Inspired Background Geometry & Glow Orbs */}
      <div
        className="absolute inset-0 opacity-[0.35] pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,107,53,0.16) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <motion.div
        animate={prefersReduced ? undefined : { y: [0, -16, 0], scale: [1, 1.05, 1] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-24 right-[8%] w-[460px] h-[460px] rounded-full bg-[#FF6B35]/12 blur-3xl pointer-events-none"
      />
      <motion.div
        animate={prefersReduced ? undefined : { y: [0, 14, 0], scale: [1, 1.04, 1] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-24 -left-24 w-[420px] h-[420px] rounded-full bg-amber-400/10 blur-3xl pointer-events-none"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-16">
        {/* Heading + Subtitle + Animated Pricing Chips */}
        <div className="text-center max-w-3xl mx-auto space-y-5">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-[#FFD5C5] text-[#FF6B35] text-xs font-bold shadow-xs backdrop-blur-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Transparent SaaS Pricing</span>
          </motion.div>

          <motion.h2
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-[#111827] tracking-tight leading-[1.1] font-display"
          >
            Simple Pricing.{' '}
            <span className="block bg-gradient-to-r from-[#FF6B35] via-[#F25C2A] to-[#EA580C] bg-clip-text text-transparent">
              Powerful Restaurant Management.
            </span>
          </motion.h2>

          <motion.p
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="text-base sm:text-lg text-[#6B7280] leading-relaxed"
          >
            Choose the perfect plan for your restaurant and start managing billing, QR ordering, kitchen operations, analytics, and cloud sync with Craviti.
          </motion.p>

          {/* Animated Pricing Chips */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="pt-2 flex flex-wrap items-center justify-center gap-3"
          >
            {PRICING_CHIPS.map((chip) => {
              const isSelected = selectedChip === chip.id;
              return (
                <motion.button
                  key={chip.id}
                  type="button"
                  whileHover={prefersReduced ? undefined : { y: -2, scale: 1.03 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  onClick={() => setSelectedChip(chip.id)}
                  className={cn(
                    'px-4 py-2 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 flex items-center gap-2 cursor-pointer backdrop-blur-md',
                    isSelected
                      ? 'bg-[#111827] text-white border-[#111827] shadow-md'
                      : 'bg-white/85 text-slate-700 border-slate-200/90 hover:border-[#FF6B35]/50 shadow-xs'
                  )}
                >
                  <span>{chip.label}</span>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[11px] font-extrabold',
                      chip.id === 'monthly'
                        ? isSelected
                          ? 'bg-white/15 text-orange-200'
                          : 'bg-[#FFF3EC] text-[#FF6B35]'
                        : isSelected
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : 'bg-emerald-50 text-emerald-700'
                    )}
                  >
                    {chip.highlight}
                  </span>
                </motion.button>
              );
            })}
          </motion.div>
        </div>

        {/* 3 Separate Premium Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8 items-stretch pt-4">
          {PRICING_PLAN_CARDS.map((plan, index) => {
            const isPopular = Boolean(plan.highlighted);
            const isSelected = selectedChip === plan.id;

            return (
              <motion.div
                key={plan.id}
                initial={prefersReduced ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                whileHover={
                  prefersReduced
                    ? undefined
                    : { y: -8, scale: 1.04, transition: { duration: 0.3, ease: 'easeOut' } }
                }
                className={cn(
                  'group relative rounded-[26px] p-7 sm:p-8 flex flex-col justify-between transition-all duration-300 backdrop-blur-xl',
                  plan.id === 'triennial' && 'md:col-span-2 md:max-w-lg md:mx-auto md:w-full lg:col-span-1 lg:max-w-none',
                  isPopular
                    ? 'bg-gradient-to-b from-white via-[#FFFBF8] to-[#FFF4EC] border-2 border-[#FF6B35]/80 shadow-[0_24px_60px_-15px_rgba(255,107,53,0.22)] lg:scale-[1.03] lg:-translate-y-2 hover:shadow-[0_32px_75px_-15px_rgba(255,107,53,0.34)]'
                    : 'bg-white/90 border border-slate-200/90 shadow-[0_14px_38px_-14px_rgba(15,23,42,0.08)] hover:border-[#FF6B35]/60 hover:shadow-[0_26px_60px_-15px_rgba(255,107,53,0.22)]',
                  isSelected && !isPopular && 'ring-2 ring-[#FF6B35]/35 border-[#FF6B35]/60'
                )}
              >
                {/* Floating Badge for Annual (MOST POPULAR) & 3-Year (BEST VALUE) */}
                {plan.badgeType === 'popular' && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-[#FF6B35] to-[#EA580C] text-white text-[11px] font-extrabold tracking-wider uppercase shadow-md flex items-center gap-1.5 whitespace-nowrap">
                    <Star className="w-3.5 h-3.5 fill-amber-200 text-amber-200" />
                    <span>{plan.badge}</span>
                  </div>
                )}
                {plan.badgeType === 'value' && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-slate-900 text-white text-[11px] font-extrabold tracking-wider uppercase shadow-md flex items-center gap-1.5 whitespace-nowrap">
                    <Flame className="w-3.5 h-3.5 text-[#FF6B35] fill-[#FF6B35]" />
                    <span>{plan.badge}</span>
                  </div>
                )}

                <div className="space-y-6">
                  {/* Top Badge + Title */}
                  <div className="space-y-2.5">
                    {plan.badgeType === 'starter' ? (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF3EC] text-[#FF6B35] border border-[#FFD5C5]">
                        {plan.badge}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        All Features Included
                      </span>
                    )}

                    <h3 className="text-2xl font-extrabold text-[#111827] font-display">
                      {plan.title}
                    </h3>
                    <p className="text-xs text-[#6B7280] leading-relaxed">{plan.subtitle}</p>
                  </div>

                  {/* Price Block: Small Strikethrough Original Above Large Orange Gradient Price + Green Pill Savings */}
                  <div className="pb-6 border-b border-slate-100 space-y-2">
                    <div className="text-sm font-normal text-slate-400 line-through">
                      {plan.originalPrice}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1">
                        <span className="text-[46px] xl:text-[54px] leading-none font-extrabold tracking-tight font-display bg-gradient-to-r from-[#FF6B35] via-[#F25C2A] to-[#EA580C] bg-clip-text text-transparent">
                          {plan.price}
                        </span>
                        {plan.id !== 'triennial' && (
                          <span className="text-sm font-semibold text-slate-500">
                            {plan.period}
                          </span>
                        )}
                      </div>

                      <span
                        className={cn(
                          'inline-flex items-center rounded-full font-extrabold border shadow-2xs shrink-0',
                          plan.id === 'monthly'
                            ? 'px-2.5 py-0.5 text-[11px] bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'px-3 py-1 text-[11px] bg-emerald-500 text-white border-emerald-600 shadow-sm'
                        )}
                      >
                        {plan.savingsBadge}
                      </span>
                    </div>

                    {plan.effectiveNote ? (
                      <p className="text-xs font-bold text-emerald-700 pt-1">
                        {plan.effectiveNote}
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-slate-500 pt-1">
                        {plan.id === 'triennial' ? '/3 years' : 'Billed in INR • Instant setup'}
                      </p>
                    )}
                  </div>

                  {/* Feature List with Animated Lucide Icons */}
                  <ul className="space-y-2.5">
                    {PLAN_FEATURES_DETAILED.map((feat) => {
                      const FeatIcon = FEATURE_ICONS[feat.id] || Check;
                      return (
                        <li
                          key={feat.id}
                          className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 font-medium"
                        >
                          <span className="w-6 h-6 rounded-lg bg-[#FFF6F0] border border-[#FFE0D1] text-[#FF6B35] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                            <FeatIcon className="w-3.5 h-3.5" />
                          </span>
                          <span className="flex-1">{feat.label}</span>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Full-Width Orange Gradient CTA */}
                <div className="pt-8 mt-8 border-t border-slate-100">
                  <Link
                    to={plan.ctaHref}
                    className={cn(
                      'group/btn w-full inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-white transition-all duration-300 bg-gradient-to-r from-[#FF6B35] via-[#F25C2A] to-[#EA580C]',
                      'shadow-[0_12px_28px_-8px_rgba(255,107,53,0.5)] hover:shadow-[0_18px_36px_-6px_rgba(255,107,53,0.65)] hover:scale-[1.02] active:scale-[0.98]'
                    )}
                  >
                    <span>{plan.ctaText}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover/btn:translate-x-1" />
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Compact One-Time Onboarding Strip */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45 }}
          className="rounded-2xl bg-white/85 backdrop-blur-md border border-slate-200/90 px-6 py-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 max-w-5xl mx-auto"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FFD5C5] text-[#FF6B35] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm sm:text-base font-extrabold text-[#111827]">
                  {ONE_TIME_SETUP_FEE.title}:{' '}
                  <span className="text-[#FF6B35]">{ONE_TIME_SETUP_FEE.price}</span>
                </h4>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  One-time
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Includes {ONE_TIME_SETUP_FEE.includes.join(' • ')}.
              </p>
            </div>
          </div>
          <Link
            to="/contact"
            className="text-xs font-extrabold text-[#FF6B35] hover:text-[#E85A26] inline-flex items-center gap-1 shrink-0"
          >
            <span>Request Onboarding</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </motion.div>

        {/* Premium Plan Comparison Matrix */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.5 }}
          className="space-y-8 pt-2 max-w-5xl mx-auto"
          id="comparison"
        >
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="inline-flex px-3 py-1 rounded-full text-[11px] font-bold bg-white border border-slate-200 text-slate-600">
              Full Plan Comparison
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-[#111827] font-display">
              Everything Included Across Every Plan
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Never pay extra for essential restaurant tools. Compare Monthly, Annual, and 3-Year plans side by side.
            </p>
          </div>

          <div className="bg-white/95 backdrop-blur-md rounded-[26px] border border-slate-200/90 shadow-[0_18px_48px_-16px_rgba(15,23,42,0.08)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#111827] text-white">
                  <tr>
                    <th className="py-4 px-6 uppercase text-[11px] font-extrabold tracking-wider w-5/12">
                      Feature
                    </th>
                    <th className="py-4 px-4 text-center uppercase text-[11px] font-extrabold tracking-wider">
                      Monthly
                    </th>
                    <th className="py-4 px-4 text-center uppercase text-[11px] font-extrabold tracking-wider bg-[#FF6B35]/20 text-orange-200">
                      Annual
                    </th>
                    <th className="py-4 px-4 text-center uppercase text-[11px] font-extrabold tracking-wider">
                      3-Year
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PLAN_COMPARISON_MATRIX.map((feature) => (
                    <tr
                      key={feature}
                      className="hover:bg-[#FFF7F4]/75 transition-colors duration-200"
                    >
                      <td className="py-3.5 px-6 font-semibold text-slate-800">{feature}</td>
                      <td className="py-3.5 px-4 text-center">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto" />
                      </td>
                      <td className="py-3.5 px-4 text-center bg-[#FFF8F4]/60">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>

        {/* Professional Trust Note Information Card */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.45 }}
          className="max-w-5xl mx-auto rounded-[24px] bg-white/95 backdrop-blur-md border border-slate-200/90 p-7 sm:p-8 shadow-soft space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h4 className="text-base sm:text-lg font-extrabold text-[#111827] font-display">
              {TRUST_SUPPORT_NOTE.title}
            </h4>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TRUST_SUPPORT_NOTE.items.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-50/90 border border-slate-200/70 text-xs sm:text-sm font-semibold text-slate-700"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
            {TRUST_SUPPORT_NOTE.disclaimer}
          </p>
        </motion.div>
      </div>
    </section>
  );
};
