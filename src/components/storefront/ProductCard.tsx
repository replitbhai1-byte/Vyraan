import { Check, Eye, GitCompareArrows, Heart, ShoppingBag, Star } from 'lucide-react';
import { useState } from 'react';
import { ASSETS, calcDiscountPercent, formatINR } from '../../data/seed';
import { Product } from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';

interface ProductCardProps {
  product: Product;
  categoryName?: string;
  wishlisted: boolean;
  compared?: boolean;
  staggerIndex?: number;
  onSelect: () => void;
  onAddToCart: () => void;
  onToggleWishlist: () => void;
  onToggleCompare?: () => void;
  onQuickView?: () => void;
}

function getSecondaryImage(product: Product): string | null {
  const realAlt = (product.gallery || []).find((url) => url && url !== product.image);
  if (realAlt) return realAlt;
  if (product.id === 'prod-101') return ASSETS.catFashion;
  if (product.id === 'prod-102') return ASSETS.dealsBanner;
  if (product.id === 'prod-103') return ASSETS.hero;
  if (product.id === 'prod-104') return ASSETS.catHome;
  if (product.categoryId === 'cat-fashion' && product.image !== ASSETS.catFashion) return ASSETS.catFashion;
  if (product.categoryId === 'cat-mobile' && product.image !== ASSETS.catMobile) return ASSETS.catMobile;
  if (product.categoryId === 'cat-home' && product.image !== ASSETS.catHome) return ASSETS.catHome;
  return null;
}

export function ProductCard({
  product,
  categoryName,
  wishlisted,
  compared = false,
  staggerIndex = 0,
  onSelect,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onQuickView,
}: ProductCardProps) {
  const [addedState, setAddedState] = useState<'idle' | 'adding' | 'added'>('idle');
  const [heartPop, setHeartPop] = useState(false);

  const discount = calcDiscountPercent(product.mrp, product.price);
  const savings = Math.max(0, product.mrp - product.price);
  const outOfStock = product.stock <= 0;
  const secondaryImage = getSecondaryImage(product);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock || addedState !== 'idle') return;
    setAddedState('adding');
    window.setTimeout(() => {
      onAddToCart();
      setAddedState('added');
      window.setTimeout(() => setAddedState('idle'), 950);
    }, 160);
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeartPop(true);
    onToggleWishlist();
    window.setTimeout(() => setHeartPop(false), 360);
  };

  return (
    <article
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-[#BFD4FF] hover:shadow-[0_20px_40px_-20px_rgba(37,99,255,0.22)] animate-vyraan-in"
      style={{ animationDelay: `${Math.min(staggerIndex, 7) * 40}ms` }}
    >
      {/* Image Stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F8FC]">
        <button
          type="button"
          onClick={onSelect}
          className="relative block h-full w-full focus:outline-none"
          aria-label={`View ${product.name}`}
        >
          <ProductArtwork
            src={product.image}
            alt={product.name}
            artworkKey={product.artworkKey}
            className="h-full w-full"
            imgClassName="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
          />
          {secondaryImage && (
            <img
              src={secondaryImage}
              alt={`${product.name} alternate view`}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 scale-[1.04] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:opacity-100 group-hover:scale-100"
            />
          )}
        </button>

        {/* Single clean discount indicator */}
        {discount > 0 && !outOfStock && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-[#101828]/90 px-2 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-sm tabular-nums">
            −{discount}%
          </span>
        )}

        {/* Rating indicator */}
        <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md bg-white/92 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#101828] shadow-sm backdrop-blur-sm tabular-nums">
          {product.rating.toFixed(1)}
          <Star className="h-3 w-3 text-[#2563FF]" fill="#2563FF" />
        </span>

        {/* Wishlist + Compare */}
        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleWishlist}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/92 shadow-sm backdrop-blur-sm transition-all hover:scale-105 ${
              heartPop ? 'animate-heart-pop' : ''
            } ${wishlisted ? 'text-[#2563FF]' : 'text-[#101828] hover:text-[#2563FF]'}`}
          >
            <Heart className="h-4 w-4" fill={wishlisted ? 'currentColor' : 'none'} />
          </button>
          {onQuickView && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickView();
              }}
              aria-label={`Quick view ${product.name}`}
              title="Quick View"
              className="flex h-8 w-8 self-center items-center justify-center rounded-full bg-white/90 text-[#667085] shadow-sm backdrop-blur-sm transition-all hover:scale-105 hover:text-[#2563FF]"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare();
              }}
              aria-label={compared ? 'Remove from compare' : 'Add to compare'}
              title={compared ? 'Remove from compare' : 'Compare'}
              className={`flex h-8 w-8 self-center items-center justify-center rounded-full shadow-sm backdrop-blur-sm transition-all hover:scale-105 ${
                compared
                  ? 'bg-[#2563FF] text-white'
                  : 'bg-white/90 text-[#667085] hover:text-[#101828]'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Slide-up Quick Add on Desktop Hover */}
        {!outOfStock ? (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 translate-y-2 opacity-0 transition-all duration-300 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 hidden sm:block">
            <button
              type="button"
              onClick={handleQuickAdd}
              className={`btn-luxury-sweep flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold shadow-lg transition-colors ${
                addedState === 'added'
                  ? 'bg-[#059669] text-white'
                  : 'bg-[#101828]/95 text-white hover:bg-[#2563FF]'
              }`}
            >
              {addedState === 'adding' ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Adding...
                </>
              ) : addedState === 'added' ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Added to Bag
                </>
              ) : (
                <>
                  <ShoppingBag className="h-3.5 w-3.5" /> Quick Add
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-0 bg-[#101828]/90 py-1.5 text-center text-[11px] font-semibold text-white">
            Out of Stock
          </div>
        )}
      </div>

      {/* Clean Unboxed Info */}
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-medium text-[#667085]">
          {categoryName ? `${categoryName} · ` : ''}
          {product.subcategory}
        </p>

        <button
          type="button"
          onClick={onSelect}
          className="mt-1 text-left text-[15px] font-semibold leading-snug text-[#101828] transition-colors hover:text-[#2563FF] line-clamp-2"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
            <span className="text-[16px] font-bold text-[#101828]">
              {formatINR(product.price)}
            </span>
            {product.mrp > product.price && (
              <span className="text-xs text-[#98A2B3] line-through">
                {formatINR(product.mrp)}
              </span>
            )}
            {savings > 0 && (
              <span className="text-[11px] font-semibold text-[#2563FF]">
                Save {formatINR(savings)}
              </span>
            )}
          </div>

          {/* Mobile Quick Add */}
          <button
            type="button"
            disabled={outOfStock}
            onClick={handleQuickAdd}
            className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold sm:hidden ${
              outOfStock
                ? 'bg-[#F5F8FC] text-[#98A2B3]'
                : addedState === 'added'
                  ? 'bg-[#059669] text-white'
                  : 'bg-[#101828] text-white active:bg-[#2563FF]'
            }`}
          >
            {addedState === 'added' ? (
              <>
                <Check className="h-3.5 w-3.5" /> Added
              </>
            ) : (
              <>
                <ShoppingBag className="h-3.5 w-3.5" /> {outOfStock ? 'Out of Stock' : 'Add to Bag'}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
