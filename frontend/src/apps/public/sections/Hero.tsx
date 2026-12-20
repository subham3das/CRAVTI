'use client';

import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useInView, useReducedMotion } from 'framer-motion';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';
import {
  ArrowRight,
  QrCode,
  ChefHat,
  TrendingUp,
  CheckCircle,
  Play,
  Flame,
  CreditCard,
  Footprints,
  Smartphone,
  Sparkles,
  Receipt,
  Printer,
  Cloud,
} from 'lucide-react';
import { cn } from '../lib/utils';

const HeroScene3D = lazy(() => import('../components/HeroScene3D'));

const STORY_STEPS = [
  {
    id: 'walk',
    label: 'Customer walks to table',
    detail: 'Guest arrives at Table 01 • Warm dining floor ready',
    status: 'Table Occupied',
    device: 'Table Tent',
    screenshot: '/screenshots/qr-menu.png',
    icon: Footprints,
    accent: 'text-[#FF6B35] bg-[#FF6B35]/10 border-[#FF6B35]/30',
  },
  {
    id: 'scan',
    label: 'Phone scans QR',
    detail: 'Instant browser scan • Zero app install required',
    status: 'QR Scanned',
    device: 'Mobile Camera',
    screenshot: '/screenshots/qr-menu.png',
    icon: QrCode,
    accent: 'text-[#FF6B35] bg-[#FF6B35]/10 border-[#FF6B35]/30',
  },
  {
    id: 'menu',
    label: 'Menu opens',
    detail: 'Spice Garden Bistro menu • Butter Chicken & Naan added',
    status: 'Live Menu',
    device: 'Mobile QR Menu',
    screenshot: '/screenshots/qr-menu.png',
    icon: Smartphone,
    accent: 'text-[#16A34A] bg-emerald-50 border-emerald-200',
  },
  {
    id: 'particles',
    label: 'Order travels live',
    detail: 'Encrypted real-time order packet routed via Socket.IO',
    status: 'Streaming',
    device: 'Socket Relay',
    screenshot: '/screenshots/qr-menu.png',
    icon: Sparkles,
    accent: 'text-[#FF6B35] bg-[#FF6B35]/10 border-[#FF6B35]/30',
  },
  {
    id: 'kitchen-ticket',
    label: 'Kitchen receives ticket',
    detail: 'Order #CRV-107 arrives at Kitchen Pass tablet + KOT slip',
    status: 'New KOT',
    device: 'Kitchen Tablet',
    screenshot: '/screenshots/orders-kitchen.png',
    icon: Receipt,
    accent: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  {
    id: 'chef-accept',
    label: 'Chef accepts order',
    detail: 'Chef marks ACCEPTED -> PREPARING • Guest notified live',
    status: 'ACCEPTED',
    device: 'Kitchen Station',
    screenshot: '/screenshots/orders-kitchen.png',
    icon: ChefHat,
    accent: 'text-[#16A34A] bg-emerald-50 border-emerald-200',
  },
  {
    id: 'pos-payment',
    label: 'POS receives payment',
    detail: 'Desktop POS • Razorpay UPI / Cash settled • Table released',
    status: 'PAID • UPI',
    device: 'Desktop POS',
    screenshot: '/screenshots/manual-billing.png',
    icon: CreditCard,
    accent: 'text-[#16A34A] bg-emerald-50 border-emerald-200',
  },
  {
    id: 'receipt-print',
    label: 'Receipt prints',
    detail: '80mm GST thermal invoice + Kitchen Slip printed automatically',
    status: 'Printed 80mm',
    device: 'Thermal Printer',
    screenshot: '/screenshots/manual-billing.png',
    icon: Printer,
    accent: 'text-slate-700 bg-slate-100 border-slate-300',
  },
  {
    id: 'cloud-sync',
    label: 'Cloud sync animation',
    detail: 'SQLite desktop queue synced cleanly to Craviti Cloud & MongoDB',
    status: 'Cloud Synced',
    device: 'Cloud Hub',
    screenshot: '/screenshots/dashboard.png',
    icon: Cloud,
    accent: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  {
    id: 'analytics',
    label: 'Analytics dashboard updates',
    detail: 'Revenue, cost profit margin & table occupancy updated live',
    status: 'Live Metrics',
    device: 'Analytics Panel',
    screenshot: '/screenshots/analytics.png',
    icon: TrendingUp,
    accent: 'text-[#FF6B35] bg-[#FF6B35]/10 border-[#FF6B35]/30',
  },
];

class CanvasErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const Hero = () => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(stageRef, { amount: 0.12 });
  const prefersReduced = Boolean(useReducedMotion());
  const [activeStep, setActiveStep] = useState(0);
  const [canWebGL, setCanWebGL] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      setCanWebGL(Boolean(gl));
    } catch {
      setCanWebGL(false);
    }
  }, []);

  useEffect(() => {
    if (prefersReduced || !inView) return undefined;
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % STORY_STEPS.length);
    }, 2100);
    return () => clearInterval(timer);
  }, [prefersReduced, inView]);

  const currentStory = STORY_STEPS[activeStep];
  const StoryIcon = currentStory.icon;

  const fallbackStage = (
    <div className="w-full h-full flex items-center justify-center p-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 w-full max-w-4xl">
        {STORY_STEPS.map((st, idx) => {
          const StIcon = st.icon;
          const isCurrent = idx === activeStep;
          return (
            <div
              key={st.id}
              className={cn(
                'p-3.5 rounded-2xl border text-left transition-all',
                isCurrent
                  ? 'bg-white border-[#FF6B35] shadow-md'
                  : 'bg-white/80 border-[#E9D7C4]'
              )}
            >
              <StIcon className={cn('w-4 h-4 mb-1.5', isCurrent ? 'text-[#FF6B35]' : 'text-slate-500')} />
              <p className="text-[11px] font-bold text-slate-900">{st.label}</p>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="relative pt-32 pb-20 lg:pt-36 lg:pb-24 overflow-hidden bg-gradient-to-b from-[#FFF7F4] via-white to-white">
      {/* Subtle Ambient Glow Blobs */}
      <motion.div
        animate={prefersReduced ? undefined : { y: [0, -14, 0], scale: [1, 1.04, 1] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[620px] h-[620px] bg-gradient-to-tr from-[#FF6B35]/15 to-[#FF8A60]/10 rounded-full blur-3xl pointer-events-none -z-10"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-4xl mx-auto space-y-6">
          {/* Top Pill Kicker */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center"
          >
            <Badge variant="primary" size="md" icon={<Flame className="w-3.5 h-3.5 text-[#FF6B35]" />}>
              Built for Modern Indian Restaurants
            </Badge>
          </motion.div>

          {/* Hero Main Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-[#111827] tracking-tight leading-[1.08] font-display"
          >
            Run Your Restaurant,{' '}
            <span className="text-[#FF6B35] relative inline-block">
              Not Your Problems.
              <svg
                className="absolute -bottom-2 left-0 w-full h-3 text-[#FF6B35]/25 -z-10"
                viewBox="0 0 100 20"
                preserveAspectRatio="none"
              >
                <path d="M0,15 Q50,0 100,15" stroke="currentColor" strokeWidth="8" fill="none" />
              </svg>
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg sm:text-xl text-[#6B7280] leading-relaxed max-w-3xl mx-auto font-normal"
          >
            The modern restaurant operating system with Desktop POS, QR Ordering, Live Order Management, Kitchen Management, Analytics, Razorpay Payments, and Cloud Sync—all at an affordable price.
          </motion.p>

          {/* CTA Group */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2"
          >
            <Button
              href="/contact"
              size="lg"
              variant="primary"
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full sm:w-auto text-base shadow-glow"
            >
              Book Free Demo
            </Button>
            <Button
              href="#product-showcase"
              size="lg"
              variant="outline"
              leftIcon={<Play className="w-4 h-4 fill-slate-700" />}
              className="w-full sm:w-auto text-base"
            >
              Watch Demo
            </Button>
          </motion.div>

          {/* Trust Guarantees */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.4 }}
            className="pt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 font-medium"
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Desktop POS + Cloud Sync</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Offline Billing Support</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Razorpay Payments</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>Free Lifetime Software Support</span>
            </span>
          </motion.div>
        </div>

        {/* Isometric 3D Restaurant Ecosystem Stage */}
        <motion.div
          ref={stageRef}
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.35 }}
          className="mt-10 lg:mt-14 relative max-w-6xl mx-auto"
        >
          <div className="bg-white rounded-3xl p-3 sm:p-4 shadow-2xl border border-[#E9D8C6] ring-1 ring-black/5 overflow-hidden relative">
            {/* Clean Studio Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 px-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-bold text-slate-800">
                  Interactive 3D Restaurant Ecosystem
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF7F4] border border-[#FF6B35]/25 text-[11px] font-semibold text-[#FF6B35]">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
                <span>Dining Table • Kitchen Pass • POS Counter • Cloud Sync</span>
              </div>
              <span className="text-[11px] text-slate-400 font-medium hidden sm:block">
                Subtle cursor tilt
              </span>
            </div>

            {/* Warm Bistro 3D Viewport + Live Real-Screen Card */}
            <div className="relative h-[390px] sm:h-[470px] lg:h-[510px] w-full rounded-2xl bg-[radial-gradient(ellipse_at_top,#FFFDF9_0%,#FCEEE1_65%,#F5DFCA_100%)] border border-[#F2DFCA] overflow-hidden mt-3">
              {canWebGL ? (
                <CanvasErrorBoundary fallback={fallbackStage}>
                  <Suspense fallback={fallbackStage}>
                    <HeroScene3D
                      activeStep={activeStep}
                      reducedMotion={prefersReduced}
                      isVisible={inView}
                    />
                  </Suspense>
                </CanvasErrorBoundary>
              ) : (
                fallbackStage
              )}

              {/* Bottom-left Live Step + Real Craviti Screenshot Card */}
              <div className="absolute bottom-3.5 left-3.5 right-3.5 sm:right-auto sm:max-w-lg pointer-events-none">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentStory.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="backdrop-blur-md bg-white/95 border border-white rounded-2xl p-3 shadow-xl flex items-center gap-3 ring-1 ring-black/5"
                  >
                    {/* Live real screenshot thumbnail for active device */}
                    <div className="w-16 h-12 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-slate-100 hidden xs:block sm:block">
                      <img
                        src={currentStory.screenshot}
                        alt={currentStory.device}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className={cn('w-9 h-9 rounded-xl border flex items-center justify-center shrink-0', currentStory.accent)}>
                      <StoryIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {activeStep + 1}. {currentStory.label}
                        </span>
                        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0', currentStory.accent)}>
                          {currentStory.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">{currentStory.detail}</p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Interactive 10-Step Workflow Bar */}
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {STORY_STEPS.map((st, idx) => {
                const Icon = st.icon;
                const isActive = idx === activeStep;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={cn(
                      'px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 relative overflow-hidden',
                      isActive
                        ? 'bg-[#FFF7F4] border-[#FF6B35] text-slate-900 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-white hover:border-slate-300'
                    )}
                  >
                    <Icon className={cn('w-3.5 h-3.5 shrink-0', isActive ? 'text-[#FF6B35]' : 'text-slate-400')} />
                    <span className="text-[11px] font-bold truncate">
                      {idx + 1}. {st.label}
                    </span>
                    {isActive && (
                      <motion.span
                        layoutId="hero-story-indicator"
                        className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FF6B35]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
