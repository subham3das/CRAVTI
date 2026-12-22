'use client';

import React, { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { SectionHeader } from '../components/SectionHeader';
import {
  User,
  QrCode,
  ShoppingBag,
  Bell,
  ChefHat,
  Receipt,
  CreditCard,
  BarChart3,
} from 'lucide-react';

const TIMELINE_STEPS = [
  { step: '01', label: 'Customer', desc: 'Arrives at dining table', icon: User },
  { step: '02', label: 'Scans QR', desc: 'Opens digital menu instantly', icon: QrCode },
  { step: '03', label: 'Places Order', desc: 'Submits dishes & spice notes', icon: ShoppingBag },
  { step: '04', label: 'Kitchen Receives Order', desc: 'Live order & KOT ticket ready', icon: Bell },
  { step: '05', label: 'Chef Prepares', desc: 'Moves smoothly to Served', icon: ChefHat },
  { step: '06', label: 'Billing', desc: 'Discounts & GST calculated', icon: Receipt },
  { step: '07', label: 'Pay at Counter', desc: 'Cash, UPI, or Card recorded', icon: CreditCard },
  { step: '08', label: 'Analytics Updated', desc: 'Sales, profit & tables refreshed', icon: BarChart3 },
];

export const RestaurantFlowTimeline = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 80%', 'end 45%'],
  });
  const lineScaleX = useTransform(scrollYProgress, [0, 1], [0.05, 1]);

  return (
    <section
      ref={containerRef}
      className="py-24 bg-white relative border-t border-slate-100 overflow-hidden"
      id="workflow-timeline"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <SectionHeader
          badge="End-to-End Flow"
          title="Every Order Connects"
          titleHighlight="Front to Back"
          subtitle="Follow how one table scan moves seamlessly from guest phone to kitchen ticket, GST billing, payment, and analytics."
        />

        <div className="relative">
          {/* Desktop Scroll Progress Track */}
          <div className="hidden lg:block absolute top-11 left-8 right-8 h-1 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              style={{ scaleX: prefersReduced ? 1 : lineScaleX, transformOrigin: 'left' }}
              className="w-full h-full bg-gradient-to-r from-[#FF6B35] to-[#16A34A]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 relative z-10">
            {TIMELINE_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.08 }}
                  transition={{ duration: 0.45, delay: idx * 0.05 }}
                  whileHover={prefersReduced ? undefined : { y: -4 }}
                  className="bg-slate-50/80 hover:bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#FF6B35]/40 hover:shadow-soft transition-all text-center flex flex-col items-center space-y-2.5"
                >
                  <div className="w-11 h-11 rounded-2xl bg-white border border-[#FFD5C5] text-[#FF6B35] shadow-2xs flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-mono font-extrabold text-slate-400">
                    {item.step}
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#111827] leading-tight">
                    {item.label}
                  </h3>
                  <p className="text-[11px] text-slate-500 leading-snug">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
