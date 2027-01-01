import { ArrowRight, Check, Heart, Minus, Plus, ShieldCheck, ShoppingBag, Star, Truck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { Product } from '../../types';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ProductArtwork } from '../ui/ProductArtwork';

interface QuickViewModalProps {
  product: Product | null;
  categoryName?: string;
  wishlisted: boolean;
  onClose: () => void;
  onAddToCart: (productId: string, qty: number, variant?: string) => void;
  onBuyNow: (productId: string, qty: number, variant?: string) => void;
  onToggleWishlist: (productId: string) => void;
  onViewFull: (productId: string) => void;
}

export function QuickViewModal({
  product,
  categoryName,
  wishlisted,
  onClose,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onViewFull,
}: QuickViewModalProps) {
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedVariant(product.variants?.[0] || '');
    setQty(1);
    setActiveImg(0);
    setAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  const images = product
    ? Array.from(new Set([product.image, ...(product.gallery || [])].filter(Boolean)))
    : [];
  const discount = product ? calcDiscountPercent(product.mrp, product.price) : 0;
  const savings = product ? Math.max(0, product.mrp - product.price) : 0;
  const outOfStock = !product || product.stock <= 0;

  const handleAdd = () => {
    if (!product || outOfStock) return;
    onAddToCart(product.id, qty, selectedVariant || undefined);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1100);
  };

  return (
    <AnimatePresence>
      {product && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view ${product.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-[#0B1221]/60 backdrop-blur-[3px]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.28, ease: LUXURY_EASE }}
            className="relative z-10 grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-3xl border border-[#E6ECF5] bg-white shadow-[0_32px_90px_-24px_rgba(11,18,33,0.45)] md:grid-cols-12 md:overflow-hidden"
          >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#475467] shadow-sm transition-colors hover:bg-[#F5F8FC] hover:text-[#101828]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Gallery */}
        <div className="flex flex-col gap-3 bg-[#F5F8FC] p-5 md:col-span-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white">
            <ProductArtwork
              src={images[activeImg] || product.image}
              alt={product.name}
              artworkKey={product.artworkKey}
              className="h-full w-full"
              imgClassName="h-full w-full object-cover"
            />
            {discount > 0 && !outOfStock && (
              <span className="absolute left-3 top-3 rounded-md bg-[#101828]/90 px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
                Save {discount}%
              </span>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setActiveImg(i)}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-colors ${
                    activeImg === i ? 'border-[#2563FF]' : 'border-transparent hover:border-[#BFD4FF]'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} preview ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Details */}
        <div className="flex flex-col justify-between p-6 md:col-span-6 md:max-h-[90vh] md:overflow-y-auto">
          <div>
            <p className="text-xs font-medium text-[#667085]">
              {categoryName ? `${categoryName} · ` : ''}
              {product.subcategory}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold leading-tight text-[#101828]">
              {product.name}
            </h2>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667085]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#101828] tabular-nums">
                <Star className="h-3.5 w-3.5 text-[#2563FF]" fill="#2563FF" />
                {product.rating.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{product.reviewCount} reviews</span>
              <span aria-hidden="true">·</span>
              <span className={outOfStock ? 'font-semibold text-[#B42318]' : 'font-semibold text-[#059669]'}>
                {outOfStock ? 'Out of stock' : `${product.stock} in stock`}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-2.5 border-y border-[#E6ECF5] py-3.5 tabular-nums">
              <span className="font-display text-3xl font-bold text-[#101828]">
                {formatINR(product.price)}
              </span>
              {product.mrp > product.price && (
                <span className="text-sm text-[#98A2B3] line-through">
                  {formatINR(product.mrp)}
                </span>
              )}
              {savings > 0 && (
                <span className="text-xs font-semibold text-[#2563FF]">
                  You save {formatINR(savings)}
                </span>
              )}
            </div>

            <p className="mt-3.5 text-sm leading-relaxed text-[#475467] line-clamp-3">
              {product.description}
            </p>

            {/* Variants */}
            {product.variants && product.variants.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#101828]">
                  Option: <span className="font-normal text-[#667085]">{selectedVariant}</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        selectedVariant === v
                          ? 'border-[#2563FF] bg-[#EFF6FF] text-[#2563FF]'
                          : 'border-[#E6ECF5] bg-white text-[#344054] hover:border-[#101828]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Qty + Actions */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <div className="inline-flex h-11 items-center rounded-xl border border-[#E6ECF5] bg-[#F5F8FC]">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-10 items-center justify-center rounded-l-xl text-[#101828] hover:bg-[#E6ECF5]/60"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="flex h-11 w-10 items-center justify-center rounded-r-xl text-[#101828] hover:bg-[#E6ECF5]/60"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className={`btn-luxury-sweep flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold transition-colors whitespace-nowrap ${
                  outOfStock
                    ? 'bg-[#F5F8FC] text-[#98A2B3] cursor-not-allowed'
                    : added
                      ? 'bg-[#059669] text-white'
                      : 'bg-[#101828] text-white hover:bg-[#2563FF]'
                }`}
              >
                {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                {outOfStock ? 'Out of Stock' : added ? 'Added to Bag' : 'Add to Bag'}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  wishlisted
                    ? 'border-[#2563FF] bg-[#EFF6FF] text-[#2563FF]'
                    : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]'
                }`}
              >
                <Heart className="h-4 w-4" fill={wishlisted ? 'currentColor' : 'none'} />
              </button>
            </div>

            {!outOfStock && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBuyNow(product.id, qty, selectedVariant || undefined);
                }}
                className="mt-2.5 h-11 w-full rounded-xl border border-[#2563FF] bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-[#2563FF] hover:text-white"
              >
                Buy Now — Express Checkout
              </button>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6ECF5] pt-4 text-[11px] text-[#667085]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Truck className="h-3.5 w-3.5 text-[#2563FF]" /> Free delivery ₹999+
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2563FF]" /> Buyer protection
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewFull(product.id);
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563FF] hover:underline whitespace-nowrap"
            >
              View full details <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
