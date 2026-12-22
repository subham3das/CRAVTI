import React from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { CheckCircle2, Rocket } from 'lucide-react';

const AVAILABLE_TODAY = [
  'Desktop POS',
  'Offline Billing',
  'QR Ordering',
  'Live Orders',
  'Kitchen Order Management',
  'Reports & Analytics',
  'Cloud Dashboard',
  'Multi-user Management',
  'GST-Ready Counter Billing',
];

const ROLLING_OUT = [
  'Official Swiggy Integration',
  'Official Zomato Integration',
  'Inventory Management',
  'CRM & Loyalty',
  'Marketplace',
  'Kitchen Display System (KDS)',
];

export const RoadmapSection = () => {
  return (
    <section className="py-24 bg-white relative border-t border-slate-100" id="roadmap">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <SectionHeader
          badge="Product Roadmap"
          title="Built for Today,"
          titleHighlight="Expanding With You"
          subtitle="Start immediately with core POS, offline billing, QR ordering, and analytics while upcoming capabilities roll out."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Available Today */}
          <div className="bg-slate-50/70 rounded-3xl p-8 border border-slate-200/90 shadow-soft space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-extrabold text-[#111827] font-display">
                  Available Today
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Live Now
              </span>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AVAILABLE_TODAY.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200/70 text-xs sm:text-sm font-semibold text-slate-800"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Rolling Out */}
          <div className="bg-gradient-to-b from-[#FFF7F4] to-white rounded-3xl p-8 border border-[#FFD5C5] shadow-soft space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#FFD5C5]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF6B35] text-white flex items-center justify-center shadow-2xs">
                  <Rocket className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-extrabold text-[#111827] font-display">
                  Rolling Out
                </h3>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FFF7F4] text-[#FF6B35] border border-[#FFD5C5]">
                In Progress
              </span>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ROLLING_OUT.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-[#FFD5C5]/80 text-xs sm:text-sm font-semibold text-slate-800"
                >
                  <Rocket className="w-4 h-4 text-[#FF6B35] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};
