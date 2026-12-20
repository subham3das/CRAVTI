/** @type {import('tailwindcss').Config} */
const withOpacity = (varName) => `rgb(var(${varName}) / <alpha-value>)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: withOpacity('--craviti-primary-50'),
          100: withOpacity('--craviti-primary-100'),
          200: withOpacity('--craviti-primary-200'),
          300: withOpacity('--craviti-primary-300'),
          400: withOpacity('--craviti-primary-400'),
          500: withOpacity('--craviti-primary-500'),
          600: withOpacity('--craviti-primary-600'),
          700: withOpacity('--craviti-primary-700'),
          800: withOpacity('--craviti-primary-800'),
          900: withOpacity('--craviti-primary-900'),
          950: withOpacity('--craviti-primary-950'),
          DEFAULT: withOpacity('--craviti-primary-default'),
          hover: '#E85A26',
          active: '#D24B1A',
        },
        surface: {
          bg: '#F8FAFC',
          card: '#FFFFFF',
          border: '#E2E8F0',
          DEFAULT: '#FFFFFF',
        },
        background: '#F8FAFC',
        textMain: '#0F172A',
        content: {
          DEFAULT: '#0F172A',
          muted: '#64748B',
          light: '#94A3B8',
        },
        danger: {
          DEFAULT: '#EF4444',
          light: '#FEE2E2',
        },
        warning: {
          DEFAULT: '#F59E0B',
          light: '#FEF3C7',
        },
        success: {
          DEFAULT: '#22C55E',
          light: '#DCFCE7',
        },
        craviti: {
          dark: '#111827',
          text: '#1F2937',
          gray: '#6B7280',
          muted: '#9CA3AF',
          bg: '#FFFFFF',
          light: '#F9FAFB',
          border: '#E5E7EB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '0.75rem',
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(17, 24, 39, 0.05)',
        subtle: '0 2px 10px 0 rgba(17, 24, 39, 0.04)',
        glow: '0 0 35px -5px rgba(255, 107, 53, 0.25)',
        elevated: '0 20px 40px -15px rgba(17, 24, 39, 0.08)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.8' },
        },
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
