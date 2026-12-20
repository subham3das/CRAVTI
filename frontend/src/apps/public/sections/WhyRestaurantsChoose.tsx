import React from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { Card } from '../components/Card';
import {
  QrCode,
  WifiOff,
  BarChart3,
  Layers,
  ChefHat,
  BadgeIndianRupee,
} from 'lucide-react';

const REASONS = [
  {
    title: 'Reduce order-taking mistakes with QR Ordering.',
    icon: QrCode,
  },
  {
    title: 'Continue billing even when internet goes down.',
    icon: WifiOff,
  },
  {
    title: 'Track revenue and business performance in real time.',
    icon: BarChart3,
  },
  {
    title: 'Manage dine-in, takeaway, and online operations from one place.',
    icon: Layers,
  },
  {
    title: 'Improve kitchen efficiency with live order updates.',
    icon: ChefHat,
  },
  {
    title: 'Modern POS without enterprise pricing.',
    icon: BadgeIndianRupee,
  },
];

export const WhyRestaurantsChoose = () => {
  return (
    <section className="py-24 bg-slate-50/60 relative border-t border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <SectionHeader
          badge="Practical Value"
          title="Why Restaurants Choose Craviti"
          subtitle="Built to solve daily floor, counter, and kitchen bottlenecks without bloated hardware costs."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {REASONS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} hoverEffect className="p-7 bg-white space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF7F4] border border-[#FFD5C5] text-[#FF6B35] flex items-center justify-center shadow-2xs">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#111827] leading-snug">
                  {item.title}
                </h3>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
};
