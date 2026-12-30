import { ArrowRight, ShoppingBag, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { Product } from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';

function useFlashCountdown(hoursAhead = 7) {
  const target = useMemo(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(now.getHours() + hoursAhead, 42, 18, 0);
    return end.getTime();
  }, [hoursAhead]);

  const [left, setLeft] = useState(() => Math.max(0, target - Date.now()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setLeft(Math.max(0, target - Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  const totalSec = Math.floor(left / 1000);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return { hh, mm, ss };
}

export function FlashSaleSection({
  products,
  onSelectProduct,
  onAddToCart,
  onViewAllDeals,
}: {
  products: Product[];
  onSelectProduct: (id: string) => void;
  onAddToCart: (id: string) => void;
  onViewAllDeals: () => void;
}) {
  const { hh, mm, ss } = useFlashCountdown(7);

  const dealProducts = useMemo(() => {
    return [...products]
      .filter((p) => p.status === 'Published' && p.stock > 0)
      .sort((a, b) => calcDiscountPercent(b.mrp, b.price) - calcDiscountPercent(a.mrp, a.price))
      .slice(0, 4);
  }, [products]);

  if (dealProducts.length === 0) return null;

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
      <div className="relative overflow-hidden rounded-3xl bg-[#0B1221] p-6 sm:p-9 lg:p-11 shadow-[0_32px_70px_-30px_rgba(16,24,40,0.45)]">
        {/* Subtle electric blue atmospheric glow */}
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#2563FF]/25 blur-[90px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-12 h-64 w-64 rounded-full bg-[#00C8FF]/15 blur-[80px]"
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 futuristic-grid opacity-55" aria-hidden="true" />

        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-[#00C8FF] uppercase">
              <Zap className="h-3.5 w-3.5" /> Limited Time Drop
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Flash Deals Ending Soon
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-4 py-2.5 backdrop-blur-md"
              aria-label="Flash sale countdown timer"
            >
              <div className="flex items-center gap-1.5 font-mono-tabular text-lg font-bold text-white">
                <span className="rounded-lg bg-white/12 px-2 py-0.5">{hh}</span>
                <span className="text-[#00C8FF]">:</span>
                <span className="rounded-lg bg-white/12 px-2 py-0.5">{mm}</span>
                <span className="text-[#00C8FF]">:</span>
                <span className="rounded-lg bg-white/12 px-2 py-0.5">{ss}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onViewAllDeals}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-3 text-xs font-bold text-[#101828] hover:bg-[#2563FF] hover:text-white transition-colors whitespace-nowrap"
            >
              View All Deals <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative z-10 mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {dealProducts.map((p, idx) => {
            const disc = calcDiscountPercent(p.mrp, p.price);
            const claimed = Math.min(92, 52 + idx * 12);
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white text-[#101828] shadow-lg transition-transform duration-300 hover:-translate-y-1"
              >
                <button
                  type="button"
                  onClick={() => onSelectProduct(p.id)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F8FC] text-left"
                >
                  <ProductArtwork
                    src={p.image}
                    artworkKey={p.artworkKey}
                    alt={p.name}
                    className="h-full w-full"
                    imgClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {disc > 0 && (
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-[#2563FF] px-2 py-0.5 text-[10.5px] font-semibold text-white tabular-nums">
                      −{disc}%
                    </span>
                  )}
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(p.id)}
                    className="line-clamp-1 text-left text-sm font-semibold text-[#101828] group-hover:text-[#2563FF]"
                  >
                    {p.name}
                  </button>
                  <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                    <span className="text-base font-bold text-[#101828]">
                      {formatINR(p.price)}
                    </span>
                    <span className="text-[11px] text-[#98A2B3] line-through">
                      {formatINR(p.mrp)}
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] font-medium text-[#667085] tabular-nums">
                      <span>{claimed}% claimed</span>
                      <span className="font-semibold text-[#2563FF]">{p.stock} left</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${claimed}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.7, delay: idx * 0.08 }}
                        className="h-full rounded-full bg-gradient-to-r from-[#2563FF] to-[#00C8FF]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddToCart(p.id)}
                    className="btn-luxury-sweep mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#101828] text-xs font-semibold text-white hover:bg-[#2563FF] transition-colors"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" /> Add to Bag
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
