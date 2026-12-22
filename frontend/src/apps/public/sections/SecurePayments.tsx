import React from 'react';
import Link from 'next/link';
import { SectionHeader } from '../components/SectionHeader';
import { Card } from '../components/Card';
import {
  ShieldCheck,
  Receipt,
  CreditCard,
  ArrowRight,
  ArrowDown,
  Lock,
  CheckCircle2,
  Smartphone,
  Banknote,
} from 'lucide-react';

const SUPPORTED_METHODS = [
  { name: 'Cash at Counter', icon: Banknote },
  { name: 'UPI (Direct to Restaurant)', icon: Smartphone },
  { name: 'Card (Restaurant POS Terminal)', icon: CreditCard },
];

const NEVER_STORED = [
  'Full Card Numbers (PAN)',
  'Card CVV / CVC Details',
  'UPI PIN Numbers',
  'Internet Banking Passwords',
  'One-Time Passwords (OTPs)',
  'Bank Login Credentials',
];

const FLOW_STEPS = [
  { step: '1', title: 'Customer', desc: 'Scans table QR & browses menu' },
  { step: '2', title: 'Place Order', desc: 'Sent live to kitchen & counter' },
  { step: '3', title: 'Kitchen Prepares & Serves', desc: '80mm KOT & real-time status' },
  { step: '4', title: 'Pay at Counter', desc: 'Guest pays restaurant directly' },
  { step: '5', title: 'Staff Marks Paid', desc: 'Cash, UPI, or Card recorded' },
  { step: '6', title: 'Digital Receipt Ready', desc: 'GST-ready PDF invoice delivered' },
];

export const SecurePayments = () => {
  return (
    <section className="py-24 bg-slate-50/70 relative border-t border-b border-slate-200/70" id="payments-billing">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        <SectionHeader
          badge="Simple Counter Billing"
          title="Pay at Counter &"
          titleHighlight="GST-Ready Receipts"
          subtitle="Customers order straight from their phones and pay your restaurant directly at the counter — zero card data stored, zero checkout friction."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <Card
            hoverEffect
            className="flex flex-col justify-between p-7 sm:p-9 bg-white border border-slate-200/90 shadow-soft rounded-3xl"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFF7F4] border border-[#FFD5C5] text-[#FF6B35] flex items-center justify-center shadow-2xs">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF6B35]">
                      Counter Billing
                    </span>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#111827] tracking-tight font-display">
                      Direct Pay at Counter
                    </h3>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Lock className="w-3 h-3 text-emerald-600" />
                  Zero Data Stored
                </span>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                With Craviti, dining guests order effortlessly from their table QR menu and pay your restaurant directly at the counter. Staff simply record the payment mode and generate a GST-ready receipt in one tap.
              </p>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-[#FF6B35]" />
                  <span>Restaurant-Recorded Payment Modes</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SUPPORTED_METHODS.map((method) => {
                    const MethodIcon = method.icon;
                    return (
                      <div
                        key={method.name}
                        className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-700"
                      >
                        <MethodIcon className="w-3.5 h-3.5 text-[#FF6B35] shrink-0" />
                        <span className="truncate">{method.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Zero Sensitive Credential Storage Policy</span>
                </div>
                <p className="text-xs text-amber-950/80 leading-relaxed font-medium">
                  <strong>Craviti never collects or stores:</strong>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {NEVER_STORED.map((item) => (
                    <div key={item} className="flex items-center gap-1.5 text-xs text-amber-900/90 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Have questions about billing?</span>
              <Link
                href="/payment-policy"
                className="font-bold text-[#FF6B35] hover:text-[#e0531f] inline-flex items-center gap-1 transition-colors"
              >
                <span>Read Billing Policy</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          <Card
            hoverEffect
            className="flex flex-col justify-between p-7 sm:p-9 bg-white border border-slate-200/90 shadow-soft rounded-3xl"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shadow-2xs">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">
                      Order-to-Receipt Flow
                    </span>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#111827] tracking-tight font-display">
                      How Dining Billing Works
                    </h3>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                {FLOW_STEPS.map((s, idx) => (
                  <div key={s.step}>
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-colors border border-slate-200/60">
                      <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                        {s.step}
                      </span>
                      <div className="flex-1 min-w-0 flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{s.title}</span>
                        <span className="text-[11px] text-slate-500 hidden sm:inline truncate">{s.desc}</span>
                      </div>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    </div>
                    {idx < FLOW_STEPS.length - 1 && (
                      <div className="flex justify-center my-0.5">
                        <ArrowDown className="w-3 h-3 text-slate-300" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Onboarding a new restaurant?</span>
              <Link
                href="/merchant-terms"
                className="font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 transition-colors"
              >
                <span>View Merchant Terms</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
};
