import { ArrowRight, Bookmark, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import { formatINR } from '../../data/seed';
import { type CartItemDTO } from '../../services/api';
import { CartItem, Product, StorefrontRoute, WebsiteSettings } from '../../types';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ProductArtwork } from '../ui/ProductArtwork';

interface SharedCartProps {
  cart: CartItem[];
  products: Product[];
  website: WebsiteSettings;
  savedForLaterRows?: CartItemDTO[];
  isSignedIn?: boolean;
  onUpdateQty: (productId: string, qty: number, variant?: string) => void;
  onRemoveItem: (productId: string, variant?: string) => void;
  onSaveForLater?: (productId: string, variant: string, save: boolean) => Promise<void>;
  onRemoveSavedItem?: (cartRowId: number) => Promise<void>;
  onNavigate: (route: StorefrontRoute) => void;
  onNotify: (msg: string) => void;
}

export function computeCartTotals(
  cart: CartItem[],
  products: Product[],
  website: WebsiteSettings
) {
  const enriched = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      return { ...item, product, lineTotal: product.price * item.quantity };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = enriched.reduce((sum, i) => sum + i.lineTotal, 0);
  const shipping =
    enriched.length === 0
      ? 0
      : subtotal >= website.freeShippingThreshold
      ? 0
      : website.flatShippingFee;
  const platformFee =
    enriched.length === 0
      ? 0
      : website.platformFeeEnabled
      ? Math.max(0, Number(website.platformFeeAmount) || 0)
      : 0;
  const total = subtotal + shipping + platformFee;

  return { enriched, subtotal, discount: 0, shipping, platformFee, total };
}

export function CartDrawer({
  open,
  onClose,
  onAddToCart,
  ...props
}: SharedCartProps & {
  open: boolean;
  onClose: () => void;
  onAddToCart?: (productId: string) => void;
}) {
  const totals = useMemo(
    () => computeCartTotals(props.cart, props.products, props.website),
    [props.cart, props.products, props.website]
  );

  const recommended = useMemo(() => {
    const inCart = new Set(props.cart.map((c) => c.productId));
    return props.products
      .filter((p) => p.status === 'Published' && p.stock > 0 && !inCart.has(p.id))
      .slice(0, 3);
  }, [props.products, props.cart]);

  const progressPct = Math.min(
    100,
    Math.round((totals.subtotal / Math.max(1, props.website.freeShippingThreshold)) * 100)
  );
  const remainingForFree = Math.max(0, props.website.freeShippingThreshold - totals.subtotal);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="absolute inset-0 bg-black/48 backdrop-blur-[3px]"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.34, ease: LUXURY_EASE }}
            className="relative flex h-full w-full max-w-md flex-col bg-[#F5F8FC] shadow-2xl"
          >
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-white px-6 py-5">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-[#101828]" />
            <h2 className="font-display text-2xl font-medium text-[#101828]">
              Your Bag{' '}
              <span className="font-mono-tabular text-sm text-[#667085]">
                ({totals.enriched.reduce((s, i) => s + i.quantity, 0)})
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="rounded-full p-2 text-[#667085] transition-colors hover:bg-[#EEF3FA] hover:text-[#101828]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Animated Free Shipping Progress Bar */}
        {totals.enriched.length > 0 && (
          <div className="border-b border-[#E6ECF5] bg-white px-6 py-3">
            <p className="text-xs text-[#667085] tabular-nums">
              {remainingForFree === 0
                ? 'Complimentary Pan-India shipping unlocked.'
                : `Add ${formatINR(remainingForFree)} more for complimentary shipping.`}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
              <div
                className="h-full rounded-full bg-[#2563FF] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 scrollbar-thin">
          {totals.enriched.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center animate-vyraan-in">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EEF3FA]">
                <ShoppingBag className="h-7 w-7 text-[#667085]" />
              </div>
              <p className="mt-5 font-display text-3xl font-medium text-[#101828]">
                Your bag is empty
              </p>
              <p className="mt-1.5 max-w-xs text-sm text-[#667085]">
                Discover curated men&apos;s and women&apos;s clothing and luxury accessories.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  props.onNavigate({ view: 'shop' });
                }}
                className="btn-luxury-sweep mt-7 rounded-full bg-[#101828] px-7 py-3 text-xs font-semibold text-white hover:bg-[#1E293B]"
              >
                Explore Store
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6ECF5]">
              {totals.enriched.map((item, idx) => (
                <li
                  key={`${item.productId}-${item.variant ?? 'default'}`}
                  className="flex gap-4 py-4 animate-vyraan-in"
                  style={{ animationDelay: `${idx * 45}ms` }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      props.onNavigate({ view: 'product', productId: item.productId });
                    }}
                    className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#F5F8FC]"
                  >
                    <ProductArtwork
                      src={item.product.image}
                      alt={item.product.name}
                      artworkKey={item.product.artworkKey}
                      className="h-full w-full"
                    />
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-[#101828]">
                        {item.product.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => props.onRemoveItem(item.productId, item.variant)}
                        aria-label={`Remove ${item.product.name}`}
                        className="rounded p-1 text-[#667085] transition-colors hover:text-[#B42318]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {item.variant && (
                      <p className="mt-0.5 text-xs text-[#667085]">{item.variant}</p>
                    )}
                    <div className="mt-auto flex items-center justify-between pt-2.5">
                      <div className="inline-flex h-8 items-center rounded-lg border border-[#E6ECF5] bg-white">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() =>
                            props.onUpdateQty(item.productId, item.quantity - 1, item.variant)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-l-lg text-[#101828] hover:bg-[#EEF3FA]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          onClick={() =>
                            props.onUpdateQty(item.productId, item.quantity + 1, item.variant)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-r-lg text-[#101828] hover:bg-[#EEF3FA]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="font-mono-tabular text-sm font-semibold text-[#101828]">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Recommended upsells inside slide-out cart */}
          {recommended.length > 0 && onAddToCart && (
            <div className="mt-5 border-t border-[#E6ECF5] pt-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#667085]">
                Recommended For You
              </p>
              <div className="mt-3 space-y-2.5">
                {recommended.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center gap-3 rounded-xl border border-[#E6ECF5] bg-white p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        props.onNavigate({ view: 'product', productId: prod.id });
                      }}
                      className="h-12 w-14 shrink-0 overflow-hidden rounded-lg bg-[#F5F8FC]"
                    >
                      <ProductArtwork
                        src={prod.image}
                        alt={prod.name}
                        artworkKey={prod.artworkKey}
                        className="h-full w-full"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          props.onNavigate({ view: 'product', productId: prod.id });
                        }}
                        className="block w-full truncate text-left text-xs font-semibold text-[#101828] hover:text-[#2563FF]"
                      >
                        {prod.name}
                      </button>
                      <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#2563FF]">
                        {formatINR(prod.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(prod.id)}
                      className="shrink-0 rounded-lg bg-[#101828] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#2563FF]"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {totals.enriched.length > 0 && (
          <div className="border-t border-[#E6ECF5] bg-white p-6 space-y-3">
            <div className="flex justify-between text-sm text-[#667085] tabular-nums">
              <span>Subtotal</span>
              <span className="font-medium text-[#101828]">{formatINR(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm text-[#667085] tabular-nums">
              <span>Shipping</span>
              <span>{totals.shipping === 0 ? 'Free' : formatINR(totals.shipping)}</span>
            </div>
            {totals.platformFee > 0 && (
              <div className="flex justify-between text-sm text-[#101828] tabular-nums">
                <span>Platform Fee</span>
                <span className="font-semibold">{formatINR(totals.platformFee)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E6ECF5] pt-3.5 text-base font-bold text-[#101828] tabular-nums">
              <span>Total</span>
              <span>{formatINR(totals.total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  props.onNavigate({ view: 'cart' });
                }}
                className="rounded-xl border border-[#E6ECF5] py-3 text-xs font-semibold text-[#101828] transition-colors hover:bg-[#EEF3FA]"
              >
                View Full Bag
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  props.onNavigate({ view: 'checkout' });
                }}
                className="btn-luxury-sweep inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#101828] py-3 text-xs font-semibold text-[#F5F8FC] hover:bg-[#1E293B]"
              >
                Checkout <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function CartView(props: SharedCartProps) {
  const totals = useMemo(
    () => computeCartTotals(props.cart, props.products, props.website),
    [props.cart, props.products, props.website]
  );

  const savedEnriched = useMemo(
    () =>
      (props.savedForLaterRows || [])
        .map((row) => {
          const product = props.products.find((p) => p.id === row.productId);
          return product ? { row, product } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [props.savedForLaterRows, props.products]
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-14 animate-vyraan-in">
      <h1 className="font-display text-4xl font-medium text-[#101828] sm:text-5xl">
        Shopping Bag
      </h1>
      <p className="mt-1.5 text-sm text-[#667085]">
        {props.isSignedIn
          ? 'Synced securely with your VYRAAN account.'
          : 'Sign in at checkout to sync your bag across devices.'}
      </p>

      {totals.enriched.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#E6ECF5] bg-white px-6 py-24 text-center">
          <ShoppingBag className="h-12 w-12 text-[#CBD5E1]" />
          <h2 className="mt-4 font-display text-3xl font-medium text-[#101828]">
            Your shopping bag is empty
          </h2>
          <p className="mt-2 max-w-sm text-sm text-[#667085]">
            Add curated items from Fashion, Mobile Accessories, or Home &amp; Kitchen to begin checkout.
          </p>
          <button
            type="button"
            onClick={() => props.onNavigate({ view: 'shop' })}
            className="btn-luxury-sweep mt-7 rounded-full bg-[#101828] px-8 py-3.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
          >
            Continue Shopping
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="divide-y divide-[#E6ECF5] rounded-2xl border border-[#E6ECF5] bg-white">
              {totals.enriched.map((item) => (
                <div
                  key={`${item.productId}-${item.variant ?? 'default'}`}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
                >
                  <button
                    type="button"
                    onClick={() => props.onNavigate({ view: 'product', productId: item.productId })}
                    className="h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-[#F5F8FC]"
                  >
                    <ProductArtwork
                      src={item.product.image}
                      alt={item.product.name}
                      artworkKey={item.product.artworkKey}
                      className="h-full w-full"
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        props.onNavigate({ view: 'product', productId: item.productId })
                      }
                      className="text-left text-base font-semibold text-[#101828] transition-colors hover:text-[#2563FF]"
                    >
                      {item.product.name}
                    </button>
                    <p className="mt-0.5 text-xs text-[#667085]">
                      {item.product.sku}
                      {item.variant ? ` · ${item.variant}` : ''}
                    </p>
                    <p className="mt-1.5 font-mono-tabular text-sm font-medium text-[#101828]">
                      {formatINR(item.product.price)} each
                    </p>
                    {props.onSaveForLater && (
                      <button
                        type="button"
                        onClick={() => {
                          void props
                            .onSaveForLater!(item.productId, item.variant || '', true)
                            .then(() => props.onNotify('Moved to Saved for Later.'))
                            .catch((err) => props.onNotify(err instanceof Error ? err.message : 'Unable to save item.'));
                        }}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563FF] hover:underline"
                      >
                        <Bookmark className="h-3 w-3" /> Save for Later
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <div className="inline-flex h-9 items-center rounded-lg border border-[#E6ECF5] bg-[#F5F8FC]">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          props.onUpdateQty(item.productId, item.quantity - 1, item.variant)
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-l-lg hover:bg-[#EEF3FA]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          props.onUpdateQty(item.productId, item.quantity + 1, item.variant)
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-r-lg hover:bg-[#EEF3FA]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono-tabular text-base font-semibold text-[#101828]">
                        {formatINR(item.lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onRemoveItem(item.productId, item.variant)}
                        aria-label={`Remove ${item.product.name}`}
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="sticky top-28 rounded-2xl border border-[#E6ECF5] bg-white p-6 space-y-5">
              <h2 className="font-display text-2xl font-medium text-[#101828]">Order Summary</h2>

              <div className="space-y-2.5 border-t border-[#E6ECF5] pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-[#667085]">
                  <span>Subtotal</span>
                  <span className="font-medium text-[#101828]">{formatINR(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#667085]">
                  <span>Shipping</span>
                  <span>{totals.shipping === 0 ? 'Free' : formatINR(totals.shipping)}</span>
                </div>
                <div className="flex justify-between text-[#101828]">
                  <span>Platform Fee {props.website.platformFeeEnabled ? '' : '(Waived)'}</span>
                  <span className="font-semibold">{formatINR(totals.platformFee)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Applicable Taxes</span>
                  <span>Included in prices</span>
                </div>
                <div className="flex justify-between border-t border-[#E6ECF5] pt-3.5 text-base font-bold text-[#101828]">
                  <span>Final Payable Amount</span>
                  <span>{formatINR(totals.total)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => props.onNavigate({ view: 'checkout' })}
                className="btn-luxury-sweep flex w-full items-center justify-center gap-2 rounded-xl bg-[#101828] py-3.5 text-sm font-semibold text-[#F5F8FC] transition-colors hover:bg-[#1E293B]"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved for Later */}
      {savedEnriched.length > 0 && (
        <section className="mt-12 border-t border-[#E6ECF5] pt-8">
          <h2 className="font-display text-2xl font-medium text-[#101828]">
            Saved for Later ({savedEnriched.length})
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {savedEnriched.map(({ row, product }) => (
              <div key={row.id} className="flex flex-col rounded-2xl border border-[#E6ECF5] bg-white p-4">
                <button
                  type="button"
                  onClick={() => props.onNavigate({ view: 'product', productId: product.id })}
                  className="aspect-[4/3] overflow-hidden rounded-xl bg-[#F5F8FC]"
                >
                  <ProductArtwork src={product.image} alt={product.name} artworkKey={product.artworkKey} className="h-full w-full" />
                </button>
                <p className="mt-3 line-clamp-1 text-sm font-semibold text-[#101828]">{product.name}</p>
                <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[#2563FF]">{formatINR(product.price)}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void props
                        .onSaveForLater?.(product.id, row.variant || '', false)
                        .then(() => props.onNotify('Moved back to your bag.'))
                        .catch((err) => props.onNotify(err instanceof Error ? err.message : 'Unable to move item.'));
                    }}
                    className="flex-1 rounded-lg bg-[#101828] py-2 text-[11px] font-semibold text-white hover:bg-[#2563FF]"
                  >
                    Move to Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => void props.onRemoveSavedItem?.(row.id)}
                    aria-label="Remove saved item"
                    className="rounded-lg border border-[#E6ECF5] px-2.5 text-[#667085] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
