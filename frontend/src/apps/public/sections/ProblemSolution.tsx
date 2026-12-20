import React from 'react';
import { SectionHeader } from '../components/SectionHeader';
import {
  XCircle,
  CheckCircle,
  Clock,
  Printer,
  CreditCard,
  AlertTriangle,
} from 'lucide-react';

const WHY_CHOOSE_BULLETS = [
  'Modern and intuitive interface',
  'Desktop + Cloud experience',
  'Offline billing support',
  'QR ordering',
  'Live order tracking',
  'Kitchen order management',
  'Razorpay payment integration',
  'Affordable pricing',
  'Free lifetime software support',
  'Continuous product updates',
  'Built specifically for Indian restaurants',
];

export const ProblemSolution = () => {
  return (
    <section className="py-24 bg-white relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        <SectionHeader
          badge="Why Choose Craviti"
          title="Replace Operational Friction"
          titleHighlight="With Craviti"
          subtitle="Move past outdated billing tools and disconnected workflows with a unified system built specifically for Indian restaurants."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Left Card: Common POS Pain Points */}
          <div className="bg-gradient-to-b from-rose-50/50 to-white rounded-3xl p-6 sm:p-10 border border-rose-200/80 shadow-soft space-y-8">
            <div className="flex items-center justify-between pb-4 border-b border-rose-200/60">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Traditional &amp; Legacy Setups</h3>
                  <p className="text-xs text-rose-600 font-semibold">Manual Bottlenecks &amp; Fragmented Tools</p>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              {[
                {
                  title: 'Slow Order Taking & Table Delays',
                  desc: 'Waiting on manual order entry during busy dining hours slows down service and leads to avoidable mistakes.',
                  icon: Clock,
                },
                {
                  title: 'Internet Dropouts Halting Billing',
                  desc: 'Browser-only tools stall when Wi-Fi disconnects, delaying customer checkouts and receipts.',
                  icon: AlertTriangle,
                },
                {
                  title: 'Misheard Notes Between Floor & Kitchen',
                  desc: 'Handwritten slips or informal handoffs cause missing items, incorrect spice levels, and kitchen confusion.',
                  icon: Printer,
                },
                {
                  title: 'Dated Interfaces & Expensive Add-ons',
                  desc: 'Many traditional POS platforms charge high add-on fees for QR ordering, cloud access, or support.',
                  icon: CreditCard,
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div key={idx} className="flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Card: Why Choose Craviti (Exact 11 Bullets) */}
          <div className="bg-gradient-to-b from-[#FFF7F4] to-white rounded-3xl p-6 sm:p-10 border border-[#FFD5C5] shadow-soft space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#FFD5C5]">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#FF6B35] text-white flex items-center justify-center font-bold shadow-soft">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Why Choose Craviti</h3>
                  <p className="text-xs text-[#FF6B35] font-semibold">Fast, Reliable &amp; Transparent</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FF6B35]/15 text-[#FF6B35]">
                All-in-One OS
              </span>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {WHY_CHOOSE_BULLETS.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#FFD5C5]/70 shadow-2xs"
                >
                  <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">{bullet}</span>
                </li>
              ))}
            </ul>

            <p className="text-[11px] text-slate-500 pt-2 border-t border-[#FFD5C5]/60">
              Free Lifetime Software Support refers to product assistance, bug fixes, and updates only.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
