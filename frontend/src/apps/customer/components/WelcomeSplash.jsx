import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ImageWithFallback } from '../../../shared/components/ImageWithFallback';
import { getImageUrl } from '../../../shared/utils/image';

/**
 * Branded, non-blocking welcome splash screen (1.5s–2.2s max).
 * Transitions smoothly into the menu without stalling if the menu loads quickly.
 */
export const WelcomeSplash = ({
  restaurant,
  isVisible,
  brandColor = '#16A34A',
  onComplete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [canShow, setCanShow] = useState(Boolean(isVisible));

  useEffect(() => {
    if (!isVisible) {
      setCanShow(false);
      return undefined;
    }

    // Never keep the splash longer than 2.2 seconds
    const maxTimer = setTimeout(() => {
      setCanShow(false);
      onComplete?.();
    }, 2200);

    return () => clearTimeout(maxTimer);
  }, [isVisible, onComplete]);

  const restaurantName = restaurant?.restaurantName || 'Craviti Dining';
  const coverSrc = getImageUrl(restaurant?.coverImage);
  const logoSrc = getImageUrl(restaurant?.logo);

  const handleDismiss = () => {
    setCanShow(false);
    onComplete?.();
  };

  return (
    <AnimatePresence>
      {canShow && (
        <motion.div
          key="customer-welcome-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: prefersReducedMotion ? 0.15 : 0.45, ease: [0.22, 1, 0.36, 1] } }}
          onClick={handleDismiss}
          role="dialog"
          aria-label={`Welcome to ${restaurantName}`}
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-slate-950 text-white cursor-pointer select-none"
        >
          {/* Blurred Banner Background */}
          {coverSrc ? (
            <motion.img
              src={coverSrc}
              alt=""
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { scale: 1.08, opacity: 0 }}
              animate={{ scale: 1.02, opacity: 0.48 }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 w-full h-full object-cover blur-md"
              loading="eager"
              fetchPriority="high"
            />
          ) : (
            <div
              className="absolute inset-0 opacity-60"
              style={{
                background: `radial-gradient(circle at 30% 20%, ${brandColor}55 0%, transparent 55%), radial-gradient(circle at 80% 80%, #0f172a 0%, #020617 70%)`,
              }}
            />
          )}

          {/* Luxury Dark Vignette */}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-slate-950/90" />

          {/* Ambient Soft Brand Glow */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.75 }}
            animate={{ opacity: 0.32, scale: 1.15 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
            className="absolute w-72 h-72 rounded-full blur-3xl pointer-events-none"
            style={{ backgroundColor: brandColor }}
          />

          {/* Foreground Brand Content */}
          <div className="relative z-10 flex flex-col items-center text-center px-8 max-w-sm">
            {/* Namaskar Greeting Pill */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold tracking-wider uppercase text-amber-200 mb-6 shadow-lg"
            >
              <motion.span
                aria-hidden="true"
                initial={prefersReducedMotion ? false : { rotate: -6, scale: 0.9 }}
                animate={{ rotate: [0, 4, 0], scale: [1, 1.08, 1] }}
                transition={{ duration: 1.4, repeat: 0, ease: 'easeInOut' }}
                className="text-base leading-none"
              >
                🙏
              </motion.span>
              <span>Namaskar</span>
            </motion.div>

            {/* Restaurant Logo */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-24 h-24 rounded-3xl p-1 bg-white/15 backdrop-blur-md border border-white/25 shadow-2xl mb-6"
              style={{ boxShadow: `0 0 40px ${brandColor}40` }}
            >
              <ImageWithFallback
                src={logoSrc}
                alt={restaurantName}
                type="logo"
                className="w-full h-full object-cover rounded-[20px]"
                fallbackContent={
                  <div
                    className="w-full h-full rounded-[20px] flex items-center justify-center text-white font-black text-3xl tracking-tight"
                    style={{ backgroundColor: brandColor }}
                  >
                    {restaurantName.charAt(0).toUpperCase()}
                  </div>
                }
              />
            </motion.div>

            {/* Welcome Copy */}
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 0.85, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="text-xs font-medium uppercase tracking-[0.22em] text-slate-200"
            >
              Welcome to
            </motion.p>

            <motion.h1
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2 text-3xl font-black tracking-tight text-white leading-tight drop-shadow-md"
            >
              {restaurantName}
            </motion.h1>

            <motion.div
              initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.48, ease: [0.22, 1, 0.36, 1] }}
              className="w-12 h-0.5 rounded-full my-4"
              style={{ backgroundColor: brandColor }}
            />

            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 0.9, y: 0 }}
              transition={{ duration: 0.55, delay: 0.56, ease: [0.22, 1, 0.36, 1] }}
              className="text-sm font-medium text-slate-200 italic"
            >
              &ldquo;We&apos;re delighted to serve you.&rdquo;
            </motion.p>

            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              transition={{ delay: 0.9, duration: 0.4 }}
              className="mt-8 text-[10px] uppercase tracking-[0.2em] text-slate-300"
            >
              Tap to enter menu
            </motion.span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default WelcomeSplash;
