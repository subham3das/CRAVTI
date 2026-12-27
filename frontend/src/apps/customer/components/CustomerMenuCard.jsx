import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiPlus, FiMinus, FiClock, FiStar, FiThumbsUp } from 'react-icons/fi';
import { CustomerVegBadge } from './CustomerVegBadge';
import { formatCurrency, safeNumber } from '../../../shared/utils/formatters';
import { ImageWithFallback } from '../../../shared/components/ImageWithFallback';
import { getImageUrl } from '../../../shared/utils/image';

export const CustomerMenuCard = React.memo(
  ({
    item = {},
    quantity = 0,
    disabled = false,
    brandColor = '#16A34A',
    onAdd,
    onUpdateQuantity,
    onSelect,
    onOpenModal,
  }) => {
    const isOutOfStock = item?.availability === 'out_of_stock';
    const hasDiscount =
      item?.discountType && item.discountType !== 'none' && safeNumber(item.discountValue) > 0;
    const isPopular = Boolean(item?.popular);
    const isRecommended = Boolean(item?.recommended);
    const originalPrice = safeNumber(item?.price);
    const sellingPrice = safeNumber(item?.sellingPrice) || originalPrice;
    const discountPercent =
      hasDiscount && item.discountType === 'percentage'
        ? Math.round(safeNumber(item.discountValue))
        : hasDiscount && originalPrice > 0
        ? Math.round(((originalPrice - sellingPrice) / originalPrice) * 100)
        : 0;

    const handleCardClick = () => {
      if (disabled) return;
      if (onSelect) onSelect(item);
      else if (onOpenModal) onOpenModal(item);
    };

    const handleAddClick = (e) => {
      e.stopPropagation();
      if (isOutOfStock || disabled) return;
      onAdd && onAdd(item);
    };

    const handleIncrement = (e) => {
      e.stopPropagation();
      if (disabled) return;
      onUpdateQuantity && onUpdateQuantity(item?._id, quantity + 1);
    };

    const handleDecrement = (e) => {
      e.stopPropagation();
      if (disabled) return;
      onUpdateQuantity && onUpdateQuantity(item?._id, quantity - 1);
    };

    return (
      <motion.article
        onClick={handleCardClick}
        whileTap={{ scale: disabled ? 1 : 0.988 }}
        whileHover={{ y: disabled ? 0 : -2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className={`group w-full bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-100/90 shadow-[0_2px_12px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] hover:border-slate-200 transition-shadow cursor-pointer flex gap-3.5 sm:gap-4 relative overflow-hidden select-none ${
          isOutOfStock ? 'opacity-70' : ''
        } ${disabled ? 'pointer-events-none opacity-80' : ''}`}
      >
        {/* Left: Details */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            {/* Type & Badges */}
            <div className="flex items-center gap-1.5 mb-2 flex-wrap">
              <CustomerVegBadge type={item?.foodType} />

              {isPopular && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/80 shrink-0">
                  <FiStar className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Bestseller
                </span>
              )}

              {isRecommended && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80 shrink-0">
                  <FiThumbsUp className="w-2.5 h-2.5 text-emerald-600" /> Chef&apos;s Pick
                </span>
              )}
            </div>

            {/* Dish Name */}
            <h3
              className="font-extrabold text-[15px] sm:text-base text-slate-900 leading-snug break-words"
              title={item?.itemName}
            >
              {item?.itemName ?? 'Dish'}
            </h3>

            {/* Description */}
            {item?.description && (
              <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed font-normal">
                {item.description}
              </p>
            )}
          </div>

          {/* Price & Prep Time */}
          <div className="mt-3.5 flex items-end justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-black text-base sm:text-[17px] text-slate-900 tracking-tight">
                {formatCurrency(sellingPrice)}
              </span>

              {hasDiscount && (
                <span className="text-xs text-slate-400 line-through font-medium">
                  {formatCurrency(originalPrice)}
                </span>
              )}

              {discountPercent > 0 && (
                <span className="text-[10px] font-extrabold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-100">
                  {discountPercent}% OFF
                </span>
              )}
            </div>

            {item?.preparationTime && (
              <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 shrink-0">
                <FiClock className="w-3 h-3" /> {item.preparationTime}m
              </span>
            )}
          </div>
        </div>

        {/* Right: Larger Rounded Image + Overlapping Floating ADD / Stepper */}
        <div className="w-28 sm:w-32 shrink-0 flex flex-col items-center justify-start pb-2.5 relative">
          <div
            className={`w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden relative bg-slate-100 shadow-sm ring-1 ring-slate-900/5 shrink-0 ${
              isOutOfStock ? 'grayscale-[55%]' : ''
            }`}
          >
            <ImageWithFallback
              src={getImageUrl(item?.image)}
              alt={item?.itemName}
              type="menu"
              className="w-full h-full object-cover rounded-2xl transition-transform duration-500 ease-out group-hover:scale-105"
            />

            {isOutOfStock && (
              <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-white bg-rose-600/95 px-2.5 py-1 rounded-full shadow">
                  Sold Out
                </span>
              </div>
            )}
          </div>

          {/* Floating Add Button / Stepper anchored cleanly below image */}
          <div className="-mt-4 z-10 w-[92px] sm:w-[100px]">
            {isOutOfStock ? (
              <div className="w-full py-1.5 text-[11px] font-bold text-slate-500 bg-white border border-slate-200 rounded-xl shadow-sm text-center">
                Unavailable
              </div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                {quantity === 0 ? (
                  <motion.button
                    key="add"
                    type="button"
                    disabled={disabled}
                    onClick={handleAddClick}
                    whileTap={{ scale: disabled ? 1 : 0.92 }}
                    className="w-full py-2 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl text-xs font-black tracking-wider shadow-[0_4px_12px_rgba(15,23,42,0.1)] flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ color: brandColor }}
                  >
                    <FiPlus className="w-3.5 h-3.5 stroke-[3]" />
                    <span>ADD</span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="stepper"
                    initial={{ scale: 0.88, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.88, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                    className="w-full flex items-center justify-between text-white rounded-xl px-1 py-1 shadow-[0_4px_14px_rgba(22,163,74,0.3)]"
                    style={{ backgroundColor: brandColor }}
                  >
                    <motion.button
                      type="button"
                      disabled={disabled}
                      onClick={handleDecrement}
                      whileTap={{ scale: disabled ? 1 : 0.8 }}
                      aria-label="Decrease quantity"
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-black/15 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <FiMinus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </motion.button>
                    <motion.span
                      key={quantity}
                      initial={{ scale: 1.25 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.16 }}
                      className="text-xs font-black min-w-[18px] text-center"
                    >
                      {quantity}
                    </motion.span>
                    <motion.button
                      type="button"
                      disabled={disabled}
                      onClick={handleIncrement}
                      whileTap={{ scale: disabled ? 1 : 0.8 }}
                      aria-label="Increase quantity"
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-black/15 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <FiPlus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>
      </motion.article>
    );
  },
  (prev, next) => {
    return (
      prev.item?._id === next.item?._id &&
      prev.quantity === next.quantity &&
      prev.disabled === next.disabled &&
      prev.brandColor === next.brandColor &&
      prev.item?.sellingPrice === next.item?.sellingPrice &&
      prev.item?.price === next.item?.price &&
      prev.item?.availability === next.item?.availability
    );
  }
);

export default CustomerMenuCard;
