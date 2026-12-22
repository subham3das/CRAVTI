import { FeatureItem } from '../types';

export const CORE_FEATURES: FeatureItem[] = [
  {
    id: 'pos-billing',
    title: 'POS Billing',
    tagline: 'Fast and easy billing with GST-ready invoices.',
    description:
      'Fast and easy billing with GST-ready invoices. Built for high-speed counter and table settlements with clear tax breakdowns and printable receipts.',
    iconName: 'Receipt',
    bulletPoints: [
      'GST-ready invoices with CGST/SGST tax breakdown',
      'Flat and percentage discount controls before settlement',
      'Instant print and digital receipt generation',
      'Keyboard-friendly POS workflow for billing staff',
    ],
    mockupType: 'receipt',
  },
  {
    id: 'desktop-pos',
    title: 'Desktop POS',
    tagline: 'Dedicated Windows desktop app for speed and reliability.',
    description:
      'A dedicated Windows desktop application designed for speed and reliability, giving your front-desk counter instant startup and distraction-free POS performance.',
    iconName: 'Monitor',
    bulletPoints: [
      'Native Windows Craviti POS desktop experience',
      'Direct thermal receipt & 80mm kitchen slip printing',
      'Persistent desktop session for fast shift startups',
      'Seamless sync with your Craviti cloud workspace',
    ],
    mockupType: 'dashboard',
  },
  {
    id: 'offline-billing',
    title: 'Offline Billing',
    tagline: 'Keep billing when internet drops.',
    description:
      'Continue billing even during internet interruptions. Data automatically syncs when internet returns.',
    iconName: 'WifiOff',
    bulletPoints: [
      'Create manual dine-in & counter orders completely offline',
      'Local SQLite storage for menu, tables, bills, and payments',
      'Offline kitchen slip and customer bill printing',
      'Automatic background synchronization on reconnect with duplicate protection',
    ],
    mockupType: 'receipt',
  },
  {
    id: 'qr-ordering',
    title: 'QR Ordering',
    tagline: 'Direct table ordering from guest phones.',
    description:
      'Customers scan a QR code to browse the menu and place orders directly from their phones.',
    iconName: 'QrCode',
    bulletPoints: [
      'Zero app download required — opens in mobile browsers',
      'Custom per-table QR codes with live dining status',
      'Dietary notes, customization, and instant cart updates',
      'Live order status tracking from guest phones',
    ],
    mockupType: 'qr',
  },
  {
    id: 'live-orders',
    title: 'Live Order Management',
    tagline: 'Real-time visibility from placement to completion.',
    description:
      'Track every order from placement to completion in real time.',
    iconName: 'Activity',
    bulletPoints: [
      'Unified board for QR and manual counter orders',
      'Clear order stages: Placed, Accepted, Preparing, Served, Completed',
      'Edit ongoing orders before payment with instant recalculation',
      'Automatic table occupancy release on settlement',
    ],
    mockupType: 'tables',
  },
  {
    id: 'kitchen-management',
    title: 'Kitchen Order Management',
    tagline: 'Clear kitchen handoffs and preparation tracking.',
    description:
      'Send orders directly to the kitchen and manage preparation efficiently.',
    iconName: 'ChefHat',
    bulletPoints: [
      'Instant printable 80mm thermal kitchen slips (KOT)',
      'Clear dish quantities, table numbers, and preparation notes',
      'One-click kitchen slip generation & reprint options',
      'Real-time status coordination with front-of-house staff',
    ],
    mockupType: 'kds',
  },
  {
    id: 'counter-billing',
    title: 'Counter Billing',
    tagline: 'Simple Pay at Counter tracking with Cash, UPI, and Card.',
    description:
      'Record counter bill payments quickly with Cash, UPI, or Card and automatically generate GST-ready invoices.',
    iconName: 'CreditCard',
    bulletPoints: [
      'Side-by-side Cash, UPI, and Card payment recording',
      'Instant automatic receipt generation on payment confirmation',
      'Dynamic GST and service charge calculations on every bill',
      'Clear paid vs. pending status across live and historical orders',
    ],
    mockupType: 'receipt',
  },
  {
    id: 'reports-analytics',
    title: 'Reports & Analytics',
    tagline: 'Clear sales, cost, and profit visibility.',
    description:
      'Monitor sales, revenue, and business performance from one dashboard.',
    iconName: 'BarChart3',
    bulletPoints: [
      'Daily, weekly, and monthly revenue and profit tracking',
      'Cost price vs. selling price margin insights per menu item',
      'Discount impact and payment method breakdown',
      'Live table occupancy and operational summaries',
    ],
    mockupType: 'analytics',
  },
  {
    id: 'cloud-dashboard',
    title: 'Cloud Dashboard',
    tagline: 'Monitor operations remotely anytime.',
    description:
      'Access restaurant data securely from anywhere.',
    iconName: 'Cloud',
    bulletPoints: [
      'Real-time menu, table, and order management from web or desktop',
      'View live daily totals and completed order history remotely',
      'Update prices, offers, and item availability on the fly',
      'Centralized restaurant profile, tax settings, and invoices',
    ],
    mockupType: 'dashboard',
  },
  {
    id: 'multi-user-access',
    title: 'Multi-user Access',
    tagline: 'Role-based staff access control.',
    description:
      'Create staff accounts with different roles and permissions.',
    iconName: 'Users',
    bulletPoints: [
      'Dedicated accounts for Owners, Managers, Cashiers, and Staff',
      'Role-scoped visibility across billing, menu, and analytics',
      'Cleaner accountability across shifts and counters',
      'Manage and update staff access anytime from settings',
    ],
    mockupType: 'dashboard',
  },
];
