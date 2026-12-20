import React from 'react';
import { Monitor, WifiOff, QrCode, CreditCard, Cloud, ShieldCheck } from 'lucide-react';

const PLATFORM_PILLARS = [
  { label: 'Desktop POS', icon: Monitor },
  { label: 'Offline Billing', icon: WifiOff },
  { label: 'QR Ordering', icon: QrCode },
  { label: 'Razorpay Payments', icon: CreditCard },
  { label: 'Cloud Sync', icon: Cloud },
  { label: 'GST-Ready Invoices', icon: ShieldCheck },
];

export const LogoCloud = () => {
  return (
    <div className="py-12 bg-white border-y border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-2 mb-8">
          <p className="text-base sm:text-lg font-extrabold text-[#111827] tracking-tight font-display">
            Built for modern Indian restaurants.
          </p>
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Currently onboarding our early restaurant partners.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-center">
          {PLATFORM_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/60 hover:border-[#FF6B35]/30 hover:bg-white hover:shadow-2xs transition-all text-center space-y-2 group"
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-600 group-hover:text-[#FF6B35] group-hover:border-[#FFD5C5] mx-auto flex items-center justify-center transition-colors">
                  <Icon className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-slate-800">{item.label}</h4>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
