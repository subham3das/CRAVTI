'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import {
  WifiOff,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Cloud,
  Monitor,
  Smartphone,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { cn } from '../lib/utils';

export type MockupVariant =
  | 'desktop-pos'
  | 'pos-billing'
  | 'offline-billing'
  | 'qr-ordering'
  | 'live-orders'
  | 'kitchen-workflow'
  | 'razorpay-payments'
  | 'reports-analytics'
  | 'cloud-dashboard'
  | 'multi-user-access'
  | 'tables-grid';

interface MockupConfig {
  device: 'laptop' | 'tablet' | 'mobile';
  title: string;
  badge: string;
  badgeTone: 'green' | 'orange' | 'amber';
  screenshot: string;
  overlayIcon: React.ElementType;
  overlayTitle: string;
  overlayDetail: string;
}

const MOCKUP_MAP: Record<MockupVariant, MockupConfig> = {
  'desktop-pos': {
    device: 'laptop',
    title: 'Craviti POS • Windows Desktop App',
    badge: 'Live Synced',
    badgeTone: 'green',
    screenshot: '/screenshots/manual-billing.png',
    overlayIcon: Monitor,
    overlayTitle: 'Keyboard-First POS Billing',
    overlayDetail: 'F2 Search • Instant KOT • GST Ready',
  },
  'pos-billing': {
    device: 'laptop',
    title: 'Manual Billing • Spice Garden Bistro',
    badge: 'GST Invoice',
    badgeTone: 'green',
    screenshot: '/screenshots/manual-billing.png',
    overlayIcon: CheckCircle2,
    overlayTitle: 'Fast Split & Flat Discounts',
    overlayDetail: 'Cash, UPI, Card & Walk-In Orders',
  },
  'offline-billing': {
    device: 'laptop',
    title: 'Craviti POS • Offline SQLite Mode',
    badge: 'Offline Protected',
    badgeTone: 'amber',
    screenshot: '/screenshots/manual-billing.png',
    overlayIcon: WifiOff,
    overlayTitle: 'Zero Downtime Billing',
    overlayDetail: 'Queues orders locally & auto-syncs online',
  },
  'qr-ordering': {
    device: 'mobile',
    title: 'Table 01 • Guest QR Menu',
    badge: 'No App Install',
    badgeTone: 'orange',
    screenshot: '/screenshots/qr-menu.png',
    overlayIcon: Smartphone,
    overlayTitle: 'Live Guest Ordering',
    overlayDetail: 'Butter Chicken • Call Waiter • Track Order',
  },
  'live-orders': {
    device: 'tablet',
    title: 'Live Order Management • Real-Time Queue',
    badge: 'Socket.IO Live',
    badgeTone: 'green',
    screenshot: '/screenshots/orders-kitchen.png',
    overlayIcon: CheckCircle2,
    overlayTitle: 'Accepted → Preparing → Served',
    overlayDetail: 'Unified QR + Manual dine-in queue',
  },
  'kitchen-workflow': {
    device: 'tablet',
    title: 'Kitchen Station & 80mm KOT Print',
    badge: 'KOT Ready',
    badgeTone: 'orange',
    screenshot: '/screenshots/orders-kitchen.png',
    overlayIcon: ChefHat,
    overlayTitle: '80mm Thermal Kitchen Slip',
    overlayDetail: 'Large dish quantities & spice notes',
  },
  'razorpay-payments': {
    device: 'laptop',
    title: 'Payment Settlement • Razorpay + POS',
    badge: 'PAID • Verified',
    badgeTone: 'green',
    screenshot: '/screenshots/manual-billing.png',
    overlayIcon: CreditCard,
    overlayTitle: 'Instant Payment Reconciliation',
    overlayDetail: 'UPI QR, Cards & Cash mapped to invoice',
  },
  'reports-analytics': {
    device: 'laptop',
    title: 'Profit, Cost & Margin Analytics',
    badge: 'Live MongoDB',
    badgeTone: 'orange',
    screenshot: '/screenshots/analytics.png',
    overlayIcon: TrendingUp,
    overlayTitle: 'Real Revenue & Food Cost',
    overlayDetail: 'Daily/Weekly profit & live table counts',
  },
  'cloud-dashboard': {
    device: 'laptop',
    title: 'Restaurant Overview • Cloud Synced',
    badge: 'Online • Real-Time',
    badgeTone: 'green',
    screenshot: '/screenshots/dashboard.png',
    overlayIcon: Cloud,
    overlayTitle: 'Owner Overview Anywhere',
    overlayDetail: 'Monitor live orders & outlet totals',
  },
  'multi-user-access': {
    device: 'laptop',
    title: 'Staff Access Control & Role Permissions',
    badge: 'Role Protected',
    badgeTone: 'green',
    screenshot: '/screenshots/dashboard.png',
    overlayIcon: ShieldCheck,
    overlayTitle: 'Owner, Manager & Cashier Roles',
    overlayDetail: 'Encrypted session persistence on desktop',
  },
  'tables-grid': {
    device: 'tablet',
    title: 'Live Floor Tables & Auto-Release',
    badge: 'Auto-Managed',
    badgeTone: 'green',
    screenshot: '/screenshots/dashboard.png',
    overlayIcon: Monitor,
    overlayTitle: 'Available ↔ Occupied Live',
    overlayDetail: 'Automatically frees table after settlement',
  },
};

export const LiveProductMockup: React.FC<{ variant: MockupVariant }> = ({ variant }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(rootRef, { amount: 0.2 });
  const prefersReduced = Boolean(useReducedMotion());
  const [pulse, setPulse] = useState(false);

  const cfg = MOCKUP_MAP[variant];
  const OverlayIcon = cfg.overlayIcon;

  useEffect(() => {
    if (prefersReduced || !inView) return undefined;
    const t = setInterval(() => setPulse((p) => !p), 2200);
    return () => clearInterval(t);
  }, [prefersReduced, inView]);

  const toneClasses =
    cfg.badgeTone === 'orange'
      ? 'bg-[#FF6B35]/15 text-[#FF6B35] border-[#FF6B35]/30'
      : cfg.badgeTone === 'amber'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';

  if (cfg.device === 'mobile') {
    return (
      <div ref={rootRef} className="w-full flex justify-center">
        <div className="relative w-full max-w-[300px] rounded-[2.4rem] bg-slate-900 p-3 border border-slate-800 shadow-2xl ring-1 ring-white/10">
          <div className="w-20 h-1.5 rounded-full bg-slate-800 mx-auto mb-2.5" />
          <div className="rounded-[1.75rem] bg-white overflow-hidden border border-slate-200">
            <div className="px-3.5 py-2 bg-slate-950 text-white flex items-center justify-between text-[10px]">
              <span className="font-bold truncate">{cfg.title}</span>
              <span className={cn('px-2 py-0.5 rounded-full text-[9px] font-bold border shrink-0', toneClasses)}>
                {cfg.badge}
              </span>
            </div>
            <div className="relative aspect-[9/15] bg-slate-50 overflow-hidden">
              <img
                src={cfg.screenshot}
                alt={cfg.title}
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>
          {/* Floating Live Callout */}
          <motion.div
            animate={prefersReduced ? undefined : { y: pulse ? -3 : 0 }}
            transition={{ duration: 0.6 }}
            className="mt-2.5 rounded-2xl bg-slate-800/95 border border-slate-700 px-3 py-2 flex items-center gap-2.5 text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-[#FF6B35]/20 text-[#FF6B35] flex items-center justify-center shrink-0">
              <OverlayIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-white truncate">{cfg.overlayTitle}</p>
              <p className="text-[10px] text-slate-300 truncate">{cfg.overlayDetail}</p>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="w-full">
      <div
        className={cn(
          'rounded-3xl bg-slate-950 p-3 sm:p-4 border border-slate-800 shadow-2xl ring-1 ring-white/10',
          cfg.device === 'tablet' && 'max-w-3xl mx-auto'
        )}
      >
        {/* Hardware Window Top Chrome */}
        <div className="flex items-center justify-between gap-2 pb-2.5 px-2 border-b border-slate-800">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 shrink-0" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 shrink-0" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 shrink-0" />
            <span className="ml-2 text-[11px] font-mono text-slate-300 truncate">{cfg.title}</span>
          </div>
          <span className={cn('px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0', toneClasses)}>
            {cfg.badge}
          </span>
        </div>

        {/* Real Product Screenshot Viewport */}
        <div className="mt-3 relative rounded-2xl overflow-hidden border border-slate-800 bg-white aspect-[16/10]">
          <img
            src={cfg.screenshot}
            alt={cfg.title}
            className="w-full h-full object-cover object-top"
          />

          {/* Floating Framer Motion Glass Live Callout */}
          <motion.div
            animate={prefersReduced ? undefined : { y: pulse ? -3 : 0 }}
            transition={{ duration: 0.7 }}
            className="absolute bottom-3 right-3 max-w-xs backdrop-blur-md bg-slate-900/95 text-white rounded-2xl p-2.5 sm:p-3 border border-slate-700/80 shadow-2xl flex items-center gap-2.5"
          >
            <div className="w-8 h-8 rounded-xl bg-[#FF6B35]/20 text-[#FF6B35] border border-[#FF6B35]/30 flex items-center justify-center shrink-0">
              <OverlayIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0 text-left">
              <p className="text-[11px] font-bold text-white truncate">{cfg.overlayTitle}</p>
              <p className="text-[10px] text-slate-300 truncate">{cfg.overlayDetail}</p>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
