import React from 'react';
import { SectionHeader } from '../components/SectionHeader';
import { CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

const INTEGRATIONS = [
  { name: 'Counter Billing (Cash/UPI/Card)', status: 'Available' as const },
  { name: 'Swiggy', status: 'Launching Soon' as const },
  { name: 'Zomato', status: 'Launching Soon' as const },
  { name: 'WhatsApp', status: 'Coming Soon' as const },
  { name: 'Marketplace', status: 'Coming Soon' as const },
];

export const IntegrationsSection = () => {
  return (
    <section className="py-24 bg-white relative border-t border-slate-100" id="integrations">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <SectionHeader
          badge="Connected Ecosystem"
          title="Restaurant Integrations"
          subtitle="Honest visibility into what is live today and what is rolling out next."
        />

        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#111827] text-white">
                <tr>
                  <th className="py-4 px-6 uppercase text-[11px] font-extrabold tracking-wider">
                    Integration
                  </th>
                  <th className="py-4 px-6 text-right uppercase text-[11px] font-extrabold tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {INTEGRATIONS.map((row) => {
                  const isAvailable = row.status === 'Available';
                  const isLaunching = row.status === 'Launching Soon';

                  return (
                    <tr key={row.name} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-4 px-6 font-bold text-slate-900">{row.name}</td>
                      <td className="py-4 px-6 text-right">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border',
                            isAvailable
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isLaunching
                              ? 'bg-[#FFF7F4] text-[#FF6B35] border-[#FFD5C5]'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          )}
                        >
                          {isAvailable ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : isLaunching ? (
                            <Sparkles className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{row.status}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="p-5 sm:p-6 bg-slate-50 border-t border-slate-200/80 text-xs sm:text-sm text-slate-600 leading-relaxed">
            We&apos;re actively enabling official Swiggy and Zomato integrations through our integration partner to bring seamless online order management to Craviti.
          </div>
        </div>
      </div>
    </section>
  );
};
