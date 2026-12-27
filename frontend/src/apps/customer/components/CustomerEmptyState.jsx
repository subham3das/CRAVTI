import { motion } from 'framer-motion';
import { FiSearch, FiWifiOff, FiClock, FiRefreshCw } from 'react-icons/fi';
import { MdRestaurantMenu, MdOutlineStorefront } from 'react-icons/md';

const VARIANTS = {
  no_items: {
    icon: MdRestaurantMenu,
    ring: 'bg-emerald-50 text-[#16A34A] border-emerald-100',
    glow: 'bg-emerald-200/40',
    title: 'Menu is being prepared',
    message: 'Our kitchen is updating today’s selections. Please check back in a moment.',
  },
  search_empty: {
    icon: FiSearch,
    ring: 'bg-slate-100 text-slate-600 border-slate-200',
    glow: 'bg-slate-200/60',
    title: 'No matching dishes found',
    message: 'Try a different keyword or browse all categories to discover something delicious.',
  },
  closed: {
    icon: MdOutlineStorefront,
    ring: 'bg-rose-50 text-rose-500 border-rose-100',
    glow: 'bg-rose-200/40',
    title: 'Restaurant is currently closed',
    message: 'We are not accepting orders right now. Please visit us again during operating hours.',
  },
  paused: {
    icon: FiClock,
    ring: 'bg-purple-50 text-purple-600 border-purple-100',
    glow: 'bg-purple-200/40',
    title: 'Orders temporarily paused',
    message: 'The restaurant has briefly paused new orders while active tables are being served.',
  },
  network_error: {
    icon: FiWifiOff,
    ring: 'bg-amber-50 text-amber-600 border-amber-100',
    glow: 'bg-amber-200/40',
    title: 'Unable to load menu',
    message: 'Please check your internet connection or scan the table QR code again.',
  },
};

export const CustomerEmptyState = ({
  variant = 'no_items',
  title,
  message,
  actionLabel,
  onAction,
  secondaryAction,
  fullScreen = false,
  brandColor = '#16A34A',
}) => {
  const cfg = VARIANTS[variant] || VARIANTS.no_items;
  const Icon = cfg.icon;

  const content = (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center justify-center text-center px-6 py-12"
    >
      <div className="relative mb-5">
        <div className={`absolute inset-0 scale-125 rounded-full blur-xl opacity-70 ${cfg.glow}`} />
        <div
          className={`relative w-20 h-20 rounded-[26px] border shadow-sm flex items-center justify-center ${cfg.ring}`}
        >
          <Icon className="w-9 h-9" />
        </div>
      </div>

      <h3 className="font-extrabold text-slate-900 text-lg tracking-tight">
        {title || cfg.title}
      </h3>
      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-xs leading-relaxed">
        {message || cfg.message}
      </p>

      {(actionLabel && onAction) || secondaryAction ? (
        <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              style={{ backgroundColor: brandColor }}
              className="px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-md hover:brightness-95 active:scale-95 transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              {variant === 'network_error' || variant === 'no_items' ? (
                <FiRefreshCw className="w-3.5 h-3.5" />
              ) : null}
              <span>{actionLabel}</span>
            </button>
          )}
          {secondaryAction}
        </div>
      ) : null}
    </motion.div>
  );

  if (fullScreen) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        {content}
      </div>
    );
  }

  return content;
};

export default CustomerEmptyState;
