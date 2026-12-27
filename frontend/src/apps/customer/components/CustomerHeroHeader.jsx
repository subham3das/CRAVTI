import { motion } from 'framer-motion';
import { FiMapPin, FiClock, FiStar } from 'react-icons/fi';
import { MdRestaurantMenu } from 'react-icons/md';
import { ImageWithFallback } from '../../../shared/components/ImageWithFallback';
import { getImageUrl } from '../../../shared/utils/image';

/**
 * Premium restaurant hero banner header with gradient overlay, logo, cuisine,
 * rating (when available), live open/closed status, prep time, and location.
 */
export const CustomerHeroHeader = ({
  restaurant,
  table,
  activeTable,
  settings,
  brandColor = '#16A34A',
}) => {
  const restaurantName = restaurant?.restaurantName ?? 'Craviti Restaurant';
  const coverSrc = getImageUrl(restaurant?.coverImage);
  const logoSrc = getImageUrl(restaurant?.logo);
  const city = restaurant?.address?.city || restaurant?.address?.state || '';
  const cuisineText = Array.isArray(restaurant?.cuisine)
    ? restaurant.cuisine.filter(Boolean).slice(0, 3).join(' • ')
    : restaurant?.cuisine || '';
  const rating = Number(restaurant?.rating || restaurant?.averageRating || 0);
  const prepTime = settings?.estimatedPreparationTime || 15;
  const status = settings?.restaurantStatus || 'open';

  const statusMeta =
    status === 'closed'
      ? { label: 'Closed', dot: 'bg-rose-400', bg: 'bg-rose-500/20 border-rose-300/40 text-rose-50' }
      : status === 'pause_orders'
      ? { label: 'Paused', dot: 'bg-purple-300', bg: 'bg-purple-500/20 border-purple-300/40 text-purple-50' }
      : status === 'busy'
      ? { label: 'Busy', dot: 'bg-amber-300', bg: 'bg-amber-500/25 border-amber-300/40 text-amber-50' }
      : { label: 'Open Now', dot: 'bg-emerald-300', bg: 'bg-emerald-500/25 border-emerald-300/40 text-emerald-50' };

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="relative w-full h-60 sm:h-72 overflow-hidden rounded-b-[28px] shadow-lg bg-slate-900"
    >
      {/* Banner Image (eager + high fetchPriority for fast LCP) */}
      {coverSrc ? (
        <img
          src={coverSrc}
          alt={restaurantName}
          loading="eager"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, #0f172a 0%, ${brandColor}cc 55%, #064e3b 100%)`,
          }}
        >
          <MdRestaurantMenu className="absolute right-6 bottom-6 w-28 h-28 text-white/10" />
        </div>
      )}

      {/* Rich Gradient Overlay for High Text Contrast */}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/35" />

      {/* Top Glassmorphic Badges */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 z-10">
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border backdrop-blur-md text-[11px] font-bold tracking-wide shadow-sm ${statusMeta.bg}`}
        >
          <span className={`w-2 h-2 rounded-full ${statusMeta.dot} animate-pulse`} />
          <span>{statusMeta.label}</span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md text-slate-900 text-xs font-extrabold shadow-sm border border-white/60">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: brandColor }}
          />
          <span>Table {table?.tableNumber || activeTable}</span>
        </div>
      </div>

      {/* Bottom Restaurant Identity */}
      <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 z-10 flex items-end gap-3.5 sm:gap-4">
        {/* Elevated Logo */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-0.5 shadow-xl ring-2 ring-white/40 shrink-0 overflow-hidden">
          <ImageWithFallback
            src={logoSrc}
            alt={restaurantName}
            type="logo"
            className="w-full h-full object-cover rounded-[14px]"
            fallbackContent={
              <div
                className="w-full h-full rounded-[14px] text-white flex items-center justify-center font-black text-2xl"
                style={{ backgroundColor: brandColor }}
              >
                {restaurantName.charAt(0).toUpperCase()}
              </div>
            }
          />
        </div>

        {/* Name & Metadata */}
        <div className="min-w-0 flex-1 text-white space-y-1.5">
          <h1 className="font-black text-xl sm:text-2xl tracking-tight leading-tight truncate drop-shadow-sm">
            {restaurantName}
          </h1>

          {(cuisineText || restaurant?.description) && (
            <p className="text-xs sm:text-[13px] text-slate-200/90 truncate font-medium">
              {cuisineText || restaurant.description}
            </p>
          )}

          {/* Glass Meta Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {rating > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-bold text-white">
                <FiStar className="w-3 h-3 text-amber-300 fill-amber-300" />
                {rating.toFixed(1)}
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white">
              <FiClock className="w-3 h-3 text-emerald-300" />
              ~{prepTime} min
            </span>

            {city && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white max-w-[160px]">
                <FiMapPin className="w-3 h-3 text-rose-300 shrink-0" />
                <span className="truncate">{city}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
};

export default CustomerHeroHeader;
