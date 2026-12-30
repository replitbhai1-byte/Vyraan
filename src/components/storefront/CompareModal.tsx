import { GitCompareArrows, ShoppingBag, Star, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { Category, Product } from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';

export function CompareBar({
  products,
  onOpenModal,
  onRemove,
  onClear,
}: {
  products: Product[];
  onOpenModal: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  return (
    <AnimatePresence>
      {products.length > 0 && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="fixed bottom-20 left-1/2 z-40 w-[94vw] max-w-2xl -translate-x-1/2 rounded-2xl border border-white/15 bg-[#101828]/95 p-3 text-white shadow-2xl backdrop-blur-lg lg:bottom-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563FF] text-white">
                <GitCompareArrows className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-2 overflow-x-auto">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="relative flex items-center gap-2 rounded-xl bg-white/10 py-1 pl-1 pr-2 text-xs shrink-0"
                  >
                    <ProductArtwork
                      src={p.image}
                      artworkKey={p.artworkKey}
                      alt={p.name}
                      className="h-7 w-7 rounded-lg"
                    />
                    <span className="max-w-[90px] truncate text-[11px] font-medium">{p.name}</span>
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      aria-label={`Remove ${p.name} from compare`}
                      className="text-white/60 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClear}
                className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"
                aria-label="Clear compare list"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenModal}
                className="rounded-xl bg-[#2563FF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                Compare ({products.length}/3)
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CompareModal({
  open,
  products,
  categories,
  onClose,
  onRemove,
  onAddToCart,
  onSelectProduct,
}: {
  open: boolean;
  products: Product[];
  categories: Category[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onAddToCart: (id: string) => void;
  onSelectProduct: (id: string) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-[#E6ECF5] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <GitCompareArrows className="h-5 w-5 text-[#2563FF]" />
                <h2 className="font-display text-xl font-bold text-[#101828]">
                  Side-by-Side Comparison ({products.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-auto p-6">
              {products.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Add up to 3 products using the compare button on any card.
                </p>
              ) : (
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr>
                      <th className="w-32 pb-4 pr-4 font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
                        Attribute
                      </th>
                      {products.map((p) => (
                        <th key={p.id} className="pb-4 px-3 align-top">
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => onRemove(p.id)}
                              className="absolute right-2 top-2 z-10 rounded-full bg-white/90 p-1 text-slate-600 shadow hover:text-[#2563FF]"
                              aria-label="Remove from compare"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectProduct(p.id);
                              }}
                              className="block w-full overflow-hidden rounded-2xl aspect-[4/3] bg-[#F5F8FC]"
                            >
                              <ProductArtwork
                                src={p.image}
                                artworkKey={p.artworkKey}
                                alt={p.name}
                                className="h-full w-full"
                              />
                            </button>
                            <p className="mt-2.5 text-sm font-bold text-[#101828] line-clamp-2">
                              {p.name}
                            </p>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5]">
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Selling Price</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3 font-mono-tabular text-base font-bold text-[#101828]">
                          {formatINR(p.price)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">MRP &amp; Discount</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3">
                          <span className="font-mono-tabular text-slate-400 line-through mr-2">
                            {formatINR(p.mrp)}
                          </span>
                          <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 font-bold text-[#2563FF]">
                            {calcDiscountPercent(p.mrp, p.price)}% OFF
                          </span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Rating</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 font-bold text-[#101828]">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {p.rating} ({p.reviewCount})
                          </span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Category</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3 text-[#101828]">
                          {categories.find((c) => c.id === p.categoryId)?.name ?? '—'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Brand</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3 text-[#101828]">
                          {p.brandName || 'VYRAAN Studio'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Availability</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              p.stock > 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[#EFF6FF] text-rose-700'
                            }`}
                          >
                            {p.stock > 0 ? `In Stock (${p.stock})` : 'Out of Stock'}
                          </span>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3 pr-4 font-semibold text-slate-500">Variants</td>
                      {products.map((p) => (
                        <td key={p.id} className="py-3 px-3 text-slate-600">
                          {p.variants?.join(', ') || 'Standard'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="pt-4 pr-4" />
                      {products.map((p) => (
                        <td key={p.id} className="pt-4 px-3">
                          <button
                            type="button"
                            disabled={p.stock <= 0}
                            onClick={() => onAddToCart(p.id)}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#101828] px-4 text-xs font-bold text-white hover:bg-[#2563FF] disabled:opacity-40 transition-colors"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" /> Add to Bag
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
