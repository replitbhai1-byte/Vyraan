import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatINR, INDIAN_STATES } from '../../data/seed';
import {
  api,
  type DirectUpiOrderDetailDTO,
  type IntegrationFlags,
  type UserDTO,
} from '../../services/api';
import {
  CartItem,
  Customer,
  Order,
  PaymentMethod,
  Product,
  StorefrontRoute,
  WebsiteSettings,
} from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';
import { computeCartTotals } from './CartView';

interface CheckoutViewProps {
  cart: CartItem[];
  products: Product[];
  website: WebsiteSettings;
  customer: Customer | null;
  authUser?: UserDTO | null;
  integrations: IntegrationFlags;
  onGoogleLogin: () => Promise<void>;
  onPlaceOrder: (payload: {
    customerName: string;
    mobile: string;
    email: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    paymentMethod: PaymentMethod;
    policyAcknowledged: boolean;
    note?: string;
    idempotencyKey?: string;
  }) => Promise<Order>;
  onNavigate: (route: StorefrontRoute) => void;
  onRefreshUser?: () => Promise<void>;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

export function CheckoutView({
  cart,
  products,
  website,
  customer,
  integrations,
  onGoogleLogin,
  onPlaceOrder,
  onNavigate,
  onNotify,
}: CheckoutViewProps) {
  const defaultAddr = customer?.addresses?.[0];
  const [customerName, setCustomerName] = useState(defaultAddr?.name ?? customer?.name ?? '');
  const [mobile, setMobile] = useState(defaultAddr?.mobile ?? customer?.mobile ?? '');
  const [email, setEmail] = useState(defaultAddr?.email ?? customer?.email ?? '');
  const [street, setStreet] = useState(defaultAddr?.street ?? '');
  const [city, setCity] = useState(defaultAddr?.city ?? customer?.city ?? '');
  const [stateName, setStateName] = useState(defaultAddr?.state ?? customer?.state ?? 'Maharashtra');
  const [pincode, setPincode] = useState(defaultAddr?.pincode ?? '');
  const [note, setNote] = useState('');
  const upiEnabled = Boolean(integrations.upiEnabled);
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'UPI'>(
    upiEnabled ? 'UPI' : website.enableCOD ? 'COD' : 'UPI'
  );
  const [policyAcknowledged, setPolicyAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const idempotencyRef = useRef<{ sig: string; key: string }>({ sig: '', key: '' });

  useEffect(() => {
    if (!upiEnabled && paymentMethod === 'UPI' && website.enableCOD) {
      setPaymentMethod('COD');
    }
  }, [upiEnabled, paymentMethod, website.enableCOD]);

  const totals = useMemo(
    () => computeCartTotals(cart, products, website),
    [cart, products, website]
  );
  const finalPayable = totals.total;

  if (cart.length === 0 || totals.enriched.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-[#101828]">Your bag is empty</h1>
        <p className="mt-2 text-sm text-[#667085]">
          Add items from the catalog before proceeding to checkout.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'shop' })}
          className="mt-6 rounded-full bg-[#101828] px-7 py-3 text-xs font-bold text-white hover:bg-[#2563FF] transition-colors"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!customer) {
      setErrorMsg('Please sign in with Google above to place your order securely.');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setErrorMsg('Please enter a valid 6-digit Indian pincode.');
      return;
    }
    if (!policyAcknowledged) {
      setErrorMsg(
        'Please acknowledge the return and consumer protection policy before placing your order.'
      );
      return;
    }
    if (paymentMethod === 'UPI' && !upiEnabled) {
      setErrorMsg(
        'Direct UPI QR payments are temporarily unavailable until the merchant UPI ID is configured in Admin Settings.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const sig = JSON.stringify({
        cart: cart.map((c) => [c.productId, c.quantity, c.variant || '']),
        pin: pincode.trim(),
        pm: paymentMethod,
      });
      if (idempotencyRef.current.sig !== sig) {
        idempotencyRef.current = {
          sig,
          key: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        };
      }

      const order = await onPlaceOrder({
        customerName: customerName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        street: street.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        paymentMethod,
        policyAcknowledged: true,
        note: note.trim(),
        idempotencyKey: idempotencyRef.current.key,
      });

      if (paymentMethod === 'UPI') {
        onNotify?.(
          `Order ${order.id} created! Scan the dynamic UPI QR code to complete payment.`,
          'info'
        );
      } else {
        onNotify?.(`Order ${order.id} placed successfully.`, 'success');
      }
      onNavigate({ view: 'order-confirmation', orderId: order.id });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-10 animate-vyraan-in">
      <div className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563FF]">
          Secure Checkout
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
          Complete Your Order
        </h1>
      </div>

      {!customer && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold text-[#101828]">Sign in required for checkout</p>
            <p className="mt-0.5 text-xs text-[#475569]">
              Your guest bag items merge automatically once you sign in with Google.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              void onGoogleLogin().catch((err) => {
                const msg =
                  err &&
                  typeof err === 'object' &&
                  'code' in err &&
                  String((err as { code?: unknown }).code) === 'auth/unauthorized-domain'
                    ? `Domain "${window.location.hostname}" is not authorized for Google Sign-In yet. Please add it in Firebase Console → Authentication → Settings → Authorized domains.`
                    : err instanceof Error
                      ? err.message
                      : 'Sign-in failed. Please try again.';
                setErrorMsg(msg);
              });
            }}
            className="shrink-0 rounded-full bg-[#2563FF] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors"
          >
            Continue with Google
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <p>{errorMsg}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Form */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#101828]">1. Delivery Details</h2>

            {customer && customer.addresses.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {customer.addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setCustomerName(addr.name);
                      setMobile(addr.mobile);
                      setEmail(addr.email);
                      setStreet(addr.street);
                      setCity(addr.city);
                      setStateName(addr.state);
                      setPincode(addr.pincode);
                    }}
                    className="rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 py-2 text-left text-[11px] hover:border-[#2563FF] transition-colors"
                  >
                    <p className="font-bold text-[#101828]">{addr.label}</p>
                    <p className="text-[#667085] truncate max-w-[200px]">
                      {addr.city}, {addr.pincode}
                    </p>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full Name"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              />
              <input
                required
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Mobile Number"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              />
            </div>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address (for order updates & tax invoice)"
              className="h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
            />
            <input
              required
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="Flat / House No., Street, Landmark"
              className="h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              />
              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                required
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-Digit Pincode"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 font-mono-tabular text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
              />
            </div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Delivery note (optional)"
              className="h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
            />
          </section>

          <section className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-[#101828]">2. Payment Method</h2>
            <div className="space-y-3">
              {/* Direct UPI QR Payment */}
              <label
                className={`flex items-start justify-between rounded-2xl border p-4 transition-colors ${
                  upiEnabled ? 'cursor-pointer' : 'opacity-75'
                } ${
                  paymentMethod === 'UPI'
                    ? 'border-[#2563FF] bg-[#EFF6FF]/60'
                    : 'border-[#E6ECF5]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'UPI'}
                    disabled={!upiEnabled}
                    onChange={() => setPaymentMethod('UPI')}
                    className="mt-1 accent-[#2563FF]"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#101828]">
                        Direct UPI QR Payment
                      </p>
                      {upiEnabled ? (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Google Pay · PhonePe · Paytm · BHIM
                        </span>
                      ) : (
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Pending Merchant UPI Setup
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#667085]">
                      {upiEnabled
                        ? 'A unique dynamic UPI QR code with the exact order amount is generated right after you place your order. Pay from any UPI app and submit your UTR reference for verification.'
                        : 'Direct UPI QR payments activate once the store administrator configures a verified Merchant UPI ID.'}
                    </p>
                  </div>
                </div>
                <QrCode className="h-5 w-5 shrink-0 text-[#2563FF]" />
              </label>

              {website.enableCOD && (
                <label
                  className={`flex cursor-pointer items-center justify-between rounded-2xl border p-4 transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-[#2563FF] bg-[#EFF6FF]/60'
                      : 'border-[#E6ECF5] hover:border-[#98A2B3]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                      className="accent-[#2563FF]"
                    />
                    <div>
                      <p className="text-sm font-bold text-[#101828]">Cash on Delivery (COD)</p>
                      <p className="text-xs text-[#667085]">
                        Pay securely when your package arrives.
                      </p>
                    </div>
                  </div>
                  <Wallet className="h-5 w-5 text-[#2563FF]" />
                </label>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-bold">{website.returnPolicyHeadline}</p>
                <p className="mt-1 leading-relaxed">{website.returnPolicySummary}</p>
              </div>
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-[#101828]">
              <input
                type="checkbox"
                checked={policyAcknowledged}
                onChange={(e) => setPolicyAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2563FF]"
              />
              <span>
                I acknowledge the transparent pricing (including ₹
                {website.platformFeeEnabled ? website.platformFeeAmount : 0} platform fee) and
                return/consumer-protection remedy policy.
              </span>
            </label>
          </section>
        </div>

        {/* Right Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-5">
            <h2 className="text-base font-bold text-[#101828]">
              Order Summary ({totals.enriched.reduce((s, i) => s + i.quantity, 0)} items)
            </h2>

            <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
              {totals.enriched.map((item) => (
                <div
                  key={`${item.productId}-${item.variant ?? ''}`}
                  className="flex items-center gap-3"
                >
                  <ProductArtwork
                    src={item.product.image}
                    alt={item.product.name}
                    artworkKey={item.product.artworkKey}
                    className="h-14 w-14 shrink-0 rounded-xl bg-[#F5F8FC]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#101828]">
                      {item.product.name}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Qty {item.quantity} {item.variant ? `· ${item.variant}` : ''}
                    </p>
                  </div>
                  <p className="font-mono-tabular text-xs font-bold text-[#101828]">
                    {formatINR(item.lineTotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-[#E6ECF5] pt-4 text-xs">
              <div className="flex justify-between text-[#475569]">
                <span>Subtotal</span>
                <span className="font-mono-tabular font-semibold text-[#101828]">
                  {formatINR(totals.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Shipping</span>
                <span className="font-mono-tabular font-semibold text-[#101828]">
                  {totals.shipping === 0 ? 'FREE' : formatINR(totals.shipping)}
                </span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Platform Fee</span>
                <span className="font-mono-tabular font-semibold text-[#101828]">
                  {formatINR(totals.platformFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E6ECF5] pt-3 text-base font-bold text-[#101828]">
                <span>Total Payable</span>
                <span className="font-mono-tabular">{formatINR(finalPayable)}</span>
              </div>
              <p className="text-[11px] text-[#667085]">{website.gstNote}</p>
            </div>

            <button
              type="submit"
              disabled={submitting || !customer || (paymentMethod === 'UPI' && !upiEnabled)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2563FF] text-sm font-bold text-white shadow-lg shadow-[#2563FF]/25 hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                </>
              ) : paymentMethod === 'UPI' ? (
                `Generate UPI QR & Pay · ${formatINR(finalPayable)}`
              ) : (
                `Place COD Order · ${formatINR(finalPayable)}`
              )}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}

const SUPPORTED_UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'Amazon Pay', 'Other UPI Apps'];

export function OrderConfirmationView({
  order,
  onRefreshUser,
  onNotify,
  onNavigate,
}: {
  order?: Order;
  integrations?: IntegrationFlags;
  onRefreshUser?: () => Promise<void>;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  onNavigate: (r: StorefrontRoute) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<DirectUpiOrderDetailDTO | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isUpi = order?.paymentMethod === 'UPI';

  const loadUpiDetail = useCallback(async (orderId: string, silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.upiOrderDetail(orderId);
      setDetail(res);
      if (res.transaction.utrNumber && !silent) {
        setUtrInput(res.transaction.utrNumber);
      }
      if (res.transaction.paymentStatus === 'PAID' && silent) {
        await onRefreshUser?.();
      }
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load UPI QR details.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [onRefreshUser]);

  useEffect(() => {
    if (!order || !isUpi) return;
    void loadUpiDetail(order.id);
  }, [order, isUpi, loadUpiDetail]);

  // Live status polling while waiting for verification
  useEffect(() => {
    if (!order || !isUpi || !detail) return;
    const ps = detail.transaction.paymentStatus;
    if (ps === 'PAID' || ps === 'PAYMENT_REJECTED' || ps === 'PAYMENT_FAILED') return;
    const timer = window.setInterval(() => {
      void loadUpiDetail(order.id, true);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [order, isUpi, detail, loadUpiDetail]);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-[#101828]">Order saved</h1>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'account', tab: 'orders' })}
          className="mt-6 rounded-full bg-[#101828] px-7 py-3 text-xs font-bold text-white"
        >
          View My Orders
        </button>
      </div>
    );
  }

  // Non-UPI order (COD or historical legacy order)
  if (!isUpi) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center animate-vyraan-in">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">
          {order.paymentMethod === 'COD' ? 'Order Confirmed · Cash on Delivery' : 'Order Record'}
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
          Thank you, {order.customerName}!
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          Order ID: <strong className="font-mono-tabular text-[#101828]">{order.id}</strong> ·
          Total <strong className="font-mono-tabular text-[#101828]">{formatINR(order.total)}</strong>
        </p>
        {order.razorpayPaymentId && (
          <p className="mt-1 text-xs text-slate-500">
            Historical Payment Ref:{' '}
            <span className="font-mono">{order.razorpayPaymentId}</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'account', tab: 'orders' })}
            className="rounded-full bg-[#101828] px-6 py-3 text-xs font-bold text-white hover:bg-[#2563FF]"
          >
            View Orders &amp; Invoice
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'shop' })}
            className="rounded-full border border-[#E6ECF5] bg-white px-6 py-3 text-xs font-bold text-[#101828] hover:border-[#2563FF]"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  const tx = detail?.transaction;
  const paymentStatus = tx?.paymentStatus || 'AWAITING_PAYMENT';
  const isPaid = paymentStatus === 'PAID';
  const isPendingReview = paymentStatus === 'PENDING_VERIFICATION';
  const isRejectedOrFailed =
    paymentStatus === 'PAYMENT_REJECTED' || paymentStatus === 'PAYMENT_FAILED';

  const handleCopyUpi = () => {
    if (!tx?.upiId) return;
    navigator.clipboard?.writeText(tx.upiId).then(
      () => onNotify?.('Merchant UPI ID copied!', 'success'),
      () => onNotify?.('Could not copy UPI ID.', 'error')
    );
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMessage(null);
    const cleaned = utrInput.trim();
    if (cleaned.length < 6) {
      setErrorMsg('Please enter your valid UPI Transaction Reference / 12-digit UTR number.');
      return;
    }
    setSubmittingUtr(true);
    try {
      const res = await api.upiSubmitUtr(order.id, cleaned, customerNote.trim());
      setStatusMessage(res.message);
      onNotify?.('Payment reference submitted for verification.', 'info');
      await loadUpiDetail(order.id);
      await onRefreshUser?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit payment reference.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handleRetryPayment = async () => {
    setRetrying(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      await api.upiRetry(order.id);
      setUtrInput('');
      setCustomerNote('');
      onNotify?.('Fresh UPI QR code generated.', 'info');
      await loadUpiDetail(order.id);
      await onRefreshUser?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not regenerate UPI QR.');
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 animate-vyraan-in">
      {/* Header Status */}
      <div className="text-center">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
            isPaid
              ? 'bg-emerald-50 text-emerald-600'
              : isPendingReview
                ? 'bg-amber-50 text-amber-600'
                : isRejectedOrFailed
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-[#EFF6FF] text-[#2563FF]'
          }`}
        >
          {isPaid ? (
            <CheckCircle2 className="h-9 w-9" />
          ) : isPendingReview ? (
            <Clock className="h-9 w-9" />
          ) : isRejectedOrFailed ? (
            <XCircle className="h-9 w-9" />
          ) : (
            <QrCode className="h-9 w-9" />
          )}
        </div>

        <p
          className={`mt-4 text-xs font-bold uppercase tracking-[0.14em] ${
            isPaid
              ? 'text-emerald-700'
              : isPendingReview
                ? 'text-amber-700'
                : isRejectedOrFailed
                  ? 'text-rose-700'
                  : 'text-[#2563FF]'
          }`}
        >
          {paymentStatus.replace(/_/g, ' ')}
        </p>

        <h1 className="mt-2 font-display text-3xl font-bold text-[#101828]">
          {isPaid
            ? 'Payment Verified & Order Confirmed!'
            : isPendingReview
              ? 'Payment Under Verification'
              : isRejectedOrFailed
                ? 'Payment Could Not Be Verified'
                : `Pay ${formatINR(detail?.order.total ?? order.total)} via UPI QR`}
        </h1>

        <p className="mt-2 text-sm text-[#475569]">
          Order ID: <strong className="font-mono-tabular text-[#101828]">{order.id}</strong> ·
          Amount:{' '}
          <strong className="font-mono-tabular text-[#101828]">
            {formatINR(detail?.order.total ?? order.total)}
          </strong>
        </p>
      </div>

      {/* Exact Required Customer Notifications */}
      {isPaid && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center text-sm text-emerald-950">
          <p className="font-bold">
            Payment Successfully Received! Your payment has been verified by VYRAAN. Your order is
            now confirmed.
          </p>
          {tx?.utrNumber && (
            <p className="mt-1 font-mono text-xs text-emerald-800">
              Verified UTR: {tx.utrNumber} · Tx Ref: {tx.txRef}
            </p>
          )}
        </div>
      )}

      {isRejectedOrFailed && (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm text-rose-950 space-y-2">
          <p className="font-bold">
            Payment could not be verified. Please check your transaction details or contact VYRAAN
            support.
          </p>
          {tx?.rejectionReason && (
            <p className="text-xs text-rose-800">Reason: {tx.rejectionReason}</p>
          )}
          <div className="pt-2">
            <button
              type="button"
              disabled={retrying}
              onClick={() => void handleRetryPayment()}
              className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {retrying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Retry Payment (Generate Fresh QR)
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="mt-5 rounded-2xl border border-[#DCE7FB] bg-[#EFF6FF] p-4 text-xs text-[#1E3A8A]">
          {statusMessage}
        </div>
      )}

      {errorMsg && (
        <div className="mt-5 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <p>{errorMsg}</p>
        </div>
      )}

      {loading && !detail ? (
        <div className="mt-8 flex items-center justify-center rounded-3xl border border-[#E6ECF5] bg-white py-16 text-sm text-[#667085]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Generating your unique UPI QR code...
        </div>
      ) : (
        detail &&
        !isPaid && (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {/* QR Card */}
            <div className="flex flex-col items-center rounded-3xl border border-[#E6ECF5] bg-white p-6 text-center shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                Scan &amp; Pay to {detail.transaction.displayName}
              </p>

              <div className="mt-4 rounded-2xl border border-[#E6ECF5] bg-white p-3 shadow-inner">
                <img
                  src={detail.qrDataUrl}
                  alt={`UPI QR Code for Order ${order.id}`}
                  className="h-60 w-60 rounded-lg object-contain"
                />
              </div>

              <p className="mt-3 font-mono-tabular text-2xl font-bold text-[#101828]">
                {formatINR(detail.transaction.amount)}
              </p>

              <div className="mt-2 flex items-center gap-2 rounded-full border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 py-1.5">
                <span className="font-mono text-xs font-semibold text-[#101828]">
                  {detail.transaction.upiId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563FF] hover:underline"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>

              <p className="mt-2 font-mono text-[11px] text-[#667085]">
                Ref: {detail.transaction.txRef}
              </p>

              <a
                href={detail.transaction.upiUri}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2563FF] px-5 text-xs font-bold text-white shadow-md shadow-[#2563FF]/20 hover:bg-[#1D4ED8] transition-colors"
              >
                <Smartphone className="h-4 w-4" />
                Pay using UPI App
              </a>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {SUPPORTED_UPI_APPS.map((app) => (
                  <span
                    key={app}
                    className="rounded-md bg-[#F5F8FC] px-2 py-0.5 text-[10px] font-semibold text-[#475569]"
                  >
                    {app}
                  </span>
                ))}
              </div>
            </div>

            {/* Instructions & UTR Submission Card */}
            <div className="flex flex-col justify-between space-y-5 rounded-3xl border border-[#E6ECF5] bg-white p-6 shadow-sm">
              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">Payment Instructions</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                    {detail.instructions}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950">
                  <ShieldCheck className="inline h-3.5 w-3.5 mr-1 -mt-0.5 text-amber-700" />
                  <strong>Honest Verification Notice:</strong> Submitting your UTR moves your order
                  to <strong>PAYMENT REVIEW</strong>. Your order will be confirmed only after VYRAAN
                  verifies receipt of the exact amount in the merchant bank account.
                </div>

                {isPendingReview && tx?.utrNumber ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                    <p className="text-xs font-bold text-amber-900">
                      UTR Submitted — Waiting for Verification
                    </p>
                    <p className="font-mono text-sm font-bold text-[#101828]">{tx.utrNumber}</p>
                    {tx.submittedAt && (
                      <p className="text-[11px] text-amber-800">
                        Submitted: {new Date(tx.submittedAt).toLocaleString()}
                      </p>
                    )}
                    <p className="text-[11px] text-[#475569]">
                      Need to correct a typo in your UTR? Update and resubmit below.
                    </p>
                  </div>
                ) : null}

                <form onSubmit={handleSubmitUtr} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#101828]">
                      Enter UTR / UPI Transaction Reference Number
                    </label>
                    <input
                      type="text"
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="e.g. 436123456789 (12-digit UTR)"
                      className="h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 font-mono text-sm text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#667085]">
                      Note (optional — e.g. UPI app used)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="Paid via PhonePe / Google Pay"
                      className="h-10 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-xs text-[#101828] focus:border-[#2563FF] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingUtr}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#101828] px-5 text-xs font-bold text-white hover:bg-[#2563FF] disabled:opacity-50 transition-colors"
                  >
                    {submittingUtr ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {isPendingReview ? 'Update UTR Reference' : 'Submit UTR for Verification'}
                  </button>
                </form>
              </div>

              <button
                type="button"
                onClick={() => void loadUpiDetail(order.id)}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-[#E6ECF5] bg-white px-4 text-xs font-semibold text-[#101828] hover:border-[#2563FF]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Payment Status
              </button>
            </div>
          </div>
        )
      )}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'account', tab: 'orders' })}
          className="rounded-full bg-[#101828] px-6 py-3 text-xs font-bold text-white hover:bg-[#2563FF]"
        >
          View Orders &amp; Invoice
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'shop' })}
          className="rounded-full border border-[#E6ECF5] bg-white px-6 py-3 text-xs font-bold text-[#101828] hover:border-[#2563FF]"
        >
          Continue Shopping
        </button>
      </div>
    </div>
  );
}
