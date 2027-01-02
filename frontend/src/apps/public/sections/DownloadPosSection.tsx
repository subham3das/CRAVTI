'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download,
  Monitor,
  Zap,
  Receipt,
  QrCode,
  ClipboardList,
  ChefHat,
  UtensilsCrossed,
  BarChart3,
  Cloud,
  FileCheck2,
  WifiOff,
  CheckCircle2,
  FileText,
  BookOpen,
  Cpu,
  HeadphonesIcon,
  X,
  ArrowRight,
  ShieldCheck,
  HardDrive,
  Calendar,
  Tag,
} from 'lucide-react';
import { Badge } from '../components/Badge';
import env from '../config/env';

const POS_FEATURES = [
  { icon: Zap, label: 'Fast Desktop POS', desc: 'Native Windows speed for peak-hour billing.' },
  { icon: Receipt, label: 'Manual Billing', desc: 'Quick walk-in, dine-in, and takeaway bills.' },
  { icon: QrCode, label: 'QR Ordering', desc: 'Live table QR orders flow straight into POS.' },
  { icon: ClipboardList, label: 'Live Order Management', desc: 'Accept, track, and complete orders in real time.' },
  { icon: ChefHat, label: 'Kitchen Display', desc: 'Instant kitchen slips and preparation tracking.' },
  { icon: UtensilsCrossed, label: 'Menu Management', desc: 'Update prices, items, and stock effortlessly.' },
  { icon: BarChart3, label: 'Analytics & Reports', desc: 'Unified Overview, Analytics, and Finance hub.' },
  { icon: Cloud, label: 'Cloud Sync', desc: 'Automatic background sync across all devices.' },
  { icon: FileCheck2, label: 'GST Ready', desc: 'Configurable GST & service charge invoices.' },
  { icon: WifiOff, label: 'Offline Support', desc: 'Keep billing smoothly even if internet drops.' },
];

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'Download Craviti POS',
    desc: 'Click the Download for Windows button to grab the official Craviti POS installer.',
  },
  {
    step: '02',
    title: 'Install the application',
    desc: 'Run the downloaded executable on your Windows counter PC — ready in under a minute.',
  },
  {
    step: '03',
    title: 'Login with your restaurant account',
    desc: 'Sign in with your Craviti credentials to sync your menu, tables, and live orders instantly.',
  },
];

const RELEASE_NOTES = [
  'Unified Reports hub combining Overview, Analytics, and Finance tabs.',
  'Customer QR ordering session isolation for multi-guest tables.',
  'Configurable GST & service charge engine with immutable receipt snapshots.',
  'Automatic online/offline reconnect sync with local SQLite persistence.',
  'Real-time Socket.IO live order updates and kitchen slip workflow.',
];

const SYSTEM_REQUIREMENTS = [
  { label: 'Operating System', min: 'Windows 10 (64-bit)', rec: 'Windows 11 (64-bit)' },
  { label: 'Processor', min: 'Intel Core i3 / AMD Ryzen 3', rec: 'Intel Core i5 / AMD Ryzen 5' },
  { label: 'Memory (RAM)', min: '4 GB RAM', rec: '8 GB RAM' },
  { label: 'Storage', min: '300 MB free space', rec: '1 GB free SSD space' },
  { label: 'Display', min: '1280 × 720 resolution', rec: '1920 × 1080 Full HD' },
  { label: 'Printer (Optional)', min: '58mm / 80mm USB Thermal', rec: '80mm Thermal POS Printer' },
];

export const DownloadPosSection = () => {
  const [version, setVersion] = useState(env.POS_VERSION);
  const [activeModal, setActiveModal] = useState<'release-notes' | 'requirements' | null>(null);

  // Optionally fetch live version from existing backend /api/health endpoint (zero backend changes)
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    fetch(`${env.API_URL}/health`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.version && typeof data.version === 'string') {
          setVersion(data.version);
        }
      })
      .catch(() => {
        // Silently keep configured version fallback
      })
      .finally(() => clearTimeout(timer));

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const scrollToInstallGuide = () => {
    const el = document.getElementById('pos-install-guide');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <section
      id="download-pos"
      className="py-20 lg:py-28 bg-gradient-to-b from-slate-50 via-white to-[#FFF7F4] relative overflow-hidden"
    >
      {/* Subtle Background Accents */}
      <div className="absolute top-12 -left-24 w-96 h-96 bg-[#FF6B35]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-12 -right-24 w-96 h-96 bg-emerald-500/8 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-16">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex">
            <Badge variant="primary" size="md">
              Official Desktop Software
            </Badge>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 font-display leading-[1.12]">
            Run Your Restaurant Faster with{' '}
            <span className="bg-gradient-to-r from-[#FF6B35] to-[#FF8A60] bg-clip-text text-transparent">
              Craviti POS
            </span>
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Download the official Craviti Desktop POS and manage your restaurant with powerful billing, QR ordering, kitchen management, analytics, and cloud sync.
          </p>
        </div>

        {/* Main Grid: Premium Download Card + Feature Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Premium Glassmorphic Download Card */}
          <div className="lg:col-span-5 flex">
            <div className="relative w-full rounded-3xl bg-gradient-to-br from-[#0F172A] via-slate-900 to-[#1E293B] p-7 sm:p-8 text-white shadow-2xl border border-slate-700/70 overflow-hidden flex flex-col justify-between">
              {/* Glows */}
              <div className="absolute -top-20 -right-20 w-56 h-56 bg-[#FF6B35]/25 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 space-y-6">
                {/* App Identity */}
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#FF6B35] to-[#FF8A60] flex items-center justify-center shadow-lg shadow-[#FF6B35]/30 shrink-0">
                    <Monitor className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-extrabold font-display tracking-tight text-white">
                      Craviti POS
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Official Windows App
                      </span>
                    </div>
                  </div>
                </div>

                {/* Metadata Grid (Glassmorphism) */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3.5">
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                      <Monitor className="w-3 h-3 text-[#FF8A60]" /> Platform
                    </span>
                    <p className="text-sm font-bold text-white mt-1">Windows (64-bit)</p>
                  </div>

                  <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3.5">
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                      <Tag className="w-3 h-3 text-emerald-400" /> Current Version
                    </span>
                    <p className="text-sm font-bold text-white mt-1 font-mono">v{version}</p>
                  </div>

                  <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3.5">
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                      <HardDrive className="w-3 h-3 text-blue-400" /> App Size
                    </span>
                    <p className="text-sm font-bold text-white mt-1">{env.POS_SIZE}</p>
                  </div>

                  <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3.5">
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                      <Calendar className="w-3 h-3 text-amber-400" /> Release Date
                    </span>
                    <p className="text-sm font-bold text-white mt-1">{env.POS_RELEASE_DATE}</p>
                  </div>
                </div>

                {/* Compact System Requirements */}
                <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3.5 flex items-start gap-2.5 text-xs text-slate-300">
                  <Cpu className="w-4 h-4 text-[#FF8A60] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-white">System Requirements: </span>
                    Windows 10 / 11 (64-bit), 4 GB RAM, 300 MB free disk space.
                  </div>
                </div>
              </div>

              {/* Primary CTA + Secondary Actions */}
              <div className="relative z-10 mt-7 space-y-3.5">
                <a
                  href={env.POS_DOWNLOAD_URL}
                  download
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#FF6B35] to-[#E85A26] hover:brightness-105 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-xl shadow-[#FF6B35]/30 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Download className="w-5 h-5" />
                  <span>Download for Windows</span>
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal('release-notes')}
                    className="py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#FF8A60]" />
                    <span>Release Notes</span>
                  </button>

                  <button
                    type="button"
                    onClick={scrollToInstallGuide}
                    className="py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Installation Guide</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal('requirements')}
                    className="py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Cpu className="w-3.5 h-3.5 text-blue-400" />
                    <span>System Requirements</span>
                  </button>

                  <Link
                    href="/contact"
                    className="py-2.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <HeadphonesIcon className="w-3.5 h-3.5 text-amber-400" />
                    <span>Contact Support</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right: 10 Feature Highlights Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {POS_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="group rounded-2xl bg-white/85 backdrop-blur-md p-4 border border-slate-200/80 hover:border-[#FF6B35]/40 hover:shadow-lg hover:shadow-[#FF6B35]/5 transition-all flex items-start gap-3.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#FFF3ED] text-[#FF6B35] group-hover:bg-[#FF6B35] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{feat.label}</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3-Step Installation Guide */}
        <div
          id="pos-install-guide"
          className="rounded-3xl bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-sm p-6 sm:p-8 lg:p-10 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B35]">
                Quick Setup
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display mt-0.5">
                Get started in 3 simple steps
              </h3>
            </div>
            <Link
              href="/contact"
              className="text-xs font-bold text-[#FF6B35] hover:underline inline-flex items-center gap-1"
            >
              <span>Need help installing? Contact us</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {INSTALL_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl bg-slate-50/80 border border-slate-200/70 p-5 space-y-2.5"
              >
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-[#FF6B35] to-[#FF8A60] text-white font-black text-xs shadow-sm font-mono">
                  {item.step}
                </span>
                <h4 className="text-sm font-extrabold text-slate-900">{item.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal: Release Notes / System Requirements */}
      <AnimatePresence>
        {activeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveModal(null)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 font-display">
                    {activeModal === 'release-notes'
                      ? `Release Notes — v${version}`
                      : 'System Requirements'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeModal === 'release-notes'
                      ? `Craviti POS for Windows • ${env.POS_RELEASE_DATE}`
                      : 'Hardware & software specs for Craviti POS Desktop'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Close modal"
                  className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeModal === 'release-notes' ? (
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                  {RELEASE_NOTES.map((note) => (
                    <li key={note} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] tracking-wider">
                        <th className="pb-2 font-bold">Component</th>
                        <th className="pb-2 font-bold">Minimum</th>
                        <th className="pb-2 font-bold">Recommended</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {SYSTEM_REQUIREMENTS.map((row) => (
                        <tr key={row.label}>
                          <td className="py-2.5 font-bold text-slate-800">{row.label}</td>
                          <td className="py-2.5 text-slate-600">{row.min}</td>
                          <td className="py-2.5 text-emerald-700 font-semibold">{row.rec}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={env.POS_DOWNLOAD_URL}
                  download
                  className="px-4 py-2 rounded-xl bg-[#FF6B35] hover:bg-[#E85A26] text-xs font-bold text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default DownloadPosSection;
