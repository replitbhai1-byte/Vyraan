import {
  CheckCircle2,
  ChevronDown,
  Headphones,
  Loader2,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { formatINR } from '../../data/seed';
import { api, type OrderDTO } from '../../services/api';
import { BrandSettings, Order, OrderStatus, SupportTicket } from '../../types';

const TRACK_STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'];

/* ==================== ORDER TRACKING ==================== */
export function TrackOrderView({
  orders,
  initialOrderId,
}: {
  orders: Order[];
  initialOrderId?: string;
}) {
  const [orderIdInput, setOrderIdInput] = useState(initialOrderId ?? orders[0]?.id ?? '');
  const [contactInput, setContactInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tracked, setTracked] = useState<(OrderDTO & { city?: string; state?: string }) | null>(null);
  const [liveTrackingAvailable, setLiveTrackingAvailable] = useState(false);

  const localMatch = orders.find(
    (o) =>
      o.id.toLowerCase() === orderIdInput.trim().toLowerCase() ||
      o.trackingId?.toLowerCase() === orderIdInput.trim().toLowerCase()
  );

  const activeOrder = tracked
    ? {
        id: tracked.id,
        status: tracked.status as OrderStatus,
        createdAt: String(tracked.createdAt),
        customerName: tracked.customerName,
        courier: tracked.courier,
        trackingId: tracked.trackingId,
        estimatedDelivery: tracked.estimatedDelivery,
        total: tracked.total,
        platformFee: tracked.platformFee,
        paymentMethod: tracked.paymentMethod,
        itemCount: tracked.items?.length || 0,
        location: [tracked.city || tracked.address?.city, tracked.state || tracked.address?.state]
          .filter(Boolean)
          .join(', '),
      }
    : localMatch
      ? {
          id: localMatch.id,
          status: localMatch.status,
          createdAt: localMatch.createdAt,
          customerName: localMatch.customerName,
          courier: localMatch.courier,
          trackingId: localMatch.trackingId,
          estimatedDelivery: localMatch.estimatedDelivery,
          total: localMatch.total,
          platformFee: localMatch.platformFee,
          paymentMethod: localMatch.paymentMethod,
          itemCount: localMatch.items.length,
          location: [localMatch.address.city, localMatch.address.state].filter(Boolean).join(', '),
        }
      : null;

  useEffect(() => {
    if (initialOrderId) {
      setOrderIdInput(initialOrderId);
    }
  }, [initialOrderId]);

  const currentIdx = activeOrder ? TRACK_STEPS.indexOf(activeOrder.status) : -1;

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const oid = orderIdInput.trim();
    if (!oid) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await api.trackOrder(oid, contactInput.trim());
      setTracked(res.order);
      setLiveTrackingAvailable(res.liveTrackingAvailable);
    } catch (err) {
      setTracked(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to find matching order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 animate-vyraan-in">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563FF]">
          <Truck className="h-3.5 w-3.5" /> Order Tracking
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
          Track Your Shipment
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          Enter your VYRAAN Order ID and matching email or mobile number to verify shipment status securely.
        </p>
      </div>

      {/* Privacy-Safe Lookup Form */}
      <form
        onSubmit={handleSearch}
        className="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-2.5 rounded-3xl border border-[#E6ECF5] bg-white p-3 shadow-sm sm:grid-cols-[1fr_1fr_auto]"
      >
        <div className="flex items-center gap-2 rounded-full bg-[#F5F8FC] px-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#94A3B8]" />
          <input
            required
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder="Order ID (e.g. VYR-840304)"
            className="h-10 w-full bg-transparent font-mono-tabular text-xs text-[#101828] focus:outline-none"
          />
        </div>
        <input
          value={contactInput}
          onChange={(e) => setContactInput(e.target.value)}
          placeholder="Email or Mobile (if signed out)"
          className="h-10 rounded-full bg-[#F5F8FC] px-4 text-xs text-[#101828] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#101828] px-6 text-xs font-bold text-white hover:bg-[#2563FF] disabled:opacity-60 transition-colors"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Track'}
        </button>
      </form>

      {/* Signed-in user's real order chips */}
      {orders.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="text-[#64748B]">Your recent orders:</span>
          {orders.slice(0, 4).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setOrderIdInput(o.id);
                setErrorMsg(null);
              }}
              className={`rounded-full border px-3 py-1 font-mono-tabular font-semibold transition-colors ${
                activeOrder?.id === o.id
                  ? 'border-[#2563FF] bg-[#EFF6FF] text-[#2563FF]'
                  : 'border-[#E6ECF5] bg-white text-[#475569] hover:border-[#101828]'
              }`}
            >
              {o.id}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-center text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Active Result */}
      {!activeOrder ? (
        <div className="mt-8 rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#475569]">
          Enter your Order ID and matching email or mobile above to view order status.
        </div>
      ) : (
        <div className="mt-8 rounded-3xl border border-[#E6ECF5] bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6ECF5] pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Order Reference
              </p>
              <h2 className="mt-1 font-mono-tabular text-2xl font-bold text-[#101828]">
                {activeOrder.id}
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Placed {activeOrder.createdAt.slice(0, 10)} · {activeOrder.customerName}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <span
                className={`inline-block rounded-full px-3.5 py-1 text-xs font-bold ${
                  activeOrder.status === 'Delivered'
                    ? 'bg-emerald-50 text-emerald-700'
                    : activeOrder.status === 'Cancelled'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-amber-50 text-amber-800'
                }`}
              >
                {activeOrder.status}
              </span>
              {activeOrder.courier && (
                <p className="mt-1.5 text-xs text-[#475569]">
                  Courier: <strong>{activeOrder.courier}</strong>
                </p>
              )}
              {activeOrder.trackingId && (
                <p className="font-mono-tabular text-[11px] text-[#64748B]">
                  AWB: {activeOrder.trackingId}
                </p>
              )}
            </div>
          </div>

          {activeOrder.status === 'Cancelled' ? (
            <div className="rounded-2xl bg-rose-50 p-4 text-xs font-semibold text-rose-800">
              This order was cancelled. Any applicable refund updates appear inside your Account → Complaints tab.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
              {TRACK_STEPS.map((step, i) => {
                const done = i <= currentIdx;
                const current = i === currentIdx;
                return (
                  <div key={step} className="relative flex sm:flex-col items-center gap-3 sm:gap-2">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                        current
                          ? 'border-[#2563FF] bg-[#2563FF] text-white shadow-lg shadow-[#2563FF]/30'
                          : done
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-[#E6ECF5] bg-[#F5F8FC] text-[#94A3B8]'
                      }`}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5" /> : <PackageCheck className="h-4 w-4" />}
                    </div>
                    <div className="sm:text-center">
                      <p className={`text-xs font-bold ${done ? 'text-[#101828]' : 'text-[#94A3B8]'}`}>
                        {step}
                      </p>
                      <p className="text-[10px] text-[#64748B]">
                        {current ? 'Current step' : done ? 'Completed' : 'Upcoming'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 rounded-2xl bg-[#F5F8FC] p-4 sm:grid-cols-2 text-xs">
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-[#2563FF] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#101828]">Destination</p>
                <p className="mt-0.5 text-[#475569]">{activeOrder.location || 'India'}</p>
              </div>
            </div>
            <div>
              <p className="font-bold text-[#101828]">Order Summary</p>
              <p className="mt-0.5 text-[#475569]">
                {activeOrder.itemCount} item(s) ·{' '}
                <strong className="font-mono-tabular">{formatINR(activeOrder.total)}</strong> ·{' '}
                {activeOrder.paymentMethod} (includes ₹{activeOrder.platformFee} fee)
              </p>
              <p className="mt-0.5 text-[#64748B]">
                {liveTrackingAvailable
                  ? 'Live courier webhook enabled.'
                  : 'Courier AWB & status updates are posted directly by our fulfillment team.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== HELP & SUPPORT CENTER ==================== */
const FAQS = [
  {
    q: 'Which integrations are active today vs pending server keys?',
    a: 'Catalog, carts, wishlists, orders, reviews, complaints, and Google Sign-In run live on Cloud SQL PostgreSQL. Online payments use Direct UPI QR (Google Pay, PhonePe, Paytm, BHIM, or any UPI app). Each order gets a unique QR code with the exact payable amount. After paying, submit your UTR reference number — orders move to PAYMENT REVIEW and are confirmed only after VYRAAN verifies receipt of funds in the merchant bank account. Cash on Delivery is also available when enabled.',
  },
  {
    q: 'How do returns, complaints, and refunds work?',
    a: 'Open Account → Orders to submit a consumer-protection complaint for defective, damaged, wrong, counterfeit, or materially misrepresented products. Our support team reviews and updates your status directly in your account.',
  },
  {
    q: 'Where is the ₹10 platform fee disclosed?',
    a: 'Every eligible order displays the subtotal, shipping charge, ₹10 platform fee, GST note, and final payable amount transparently before you confirm checkout.',
  },
  {
    q: 'How can I track my order securely?',
    a: 'Use the Track Order page with your Order ID and matching email or mobile number, or view live order statuses inside your Customer Portal after signing in with Google.',
  },
];

export function SupportView({
  brand,
  tickets,
  onSubmitTicket,
  onNotify,
}: {
  brand: BrandSettings;
  tickets: SupportTicket[];
  onSubmitTicket: (payload: {
    name: string;
    email: string;
    topic: string;
    message: string;
  }) => Promise<SupportTicket>;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Order Status / Tracking');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitting(true);
    try {
      const t = await onSubmitTicket({
        name: name.trim(),
        email: email.trim(),
        topic,
        message: message.trim(),
      });
      setSubmittedTicket(t);
      setName('');
      setEmail('');
      setMessage('');
      onNotify(`Support ticket ${t.id} submitted successfully.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit support ticket.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 animate-vyraan-in">
      <div className="text-center max-w-2xl mx-auto">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563FF]">
          <Headphones className="h-3.5 w-3.5" /> {brand.name} Help Center
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
          How can we help you today?
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          Quick answers to common questions plus a direct support ticket form routed straight to our team.
        </p>
      </div>

      {/* Contact Strip */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-[#E6ECF5] bg-white p-5 flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563FF]">
            <Mail className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#101828]">Email Support</p>
            <p className="truncate text-xs text-[#475569]">{brand.contactEmail}</p>
          </div>
        </div>
        <div className="rounded-3xl border border-[#E6ECF5] bg-white p-5 flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Phone className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#101828]">Phone Concierge</p>
            <p className="font-mono-tabular text-xs text-[#475569]">{brand.contactPhone}</p>
          </div>
        </div>
        <div className="rounded-3xl border border-[#E6ECF5] bg-white p-5 flex items-center gap-3.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#101828]">Consumer Protection</p>
            <p className="text-xs text-[#475569]">Covered for defective or wrong items</p>
          </div>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-3">
          <h2 className="font-display text-2xl font-bold text-[#101828]">
            Frequently Asked Questions
          </h2>
          {FAQS.map((f, i) => {
            const open = openFaq === i;
            return (
              <div
                key={f.q}
                className="overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold text-[#101828]"
                >
                  <span>{f.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <p className="border-t border-[#E6ECF5] bg-[#F5F8FC] px-5 py-4 text-xs leading-relaxed text-[#475569]">
                    {f.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[#E6ECF5] bg-white p-6 sm:p-8 space-y-4 shadow-sm"
          >
            <h2 className="font-display text-2xl font-bold text-[#101828]">
              Raise a Support Ticket
            </h2>
            {submittedTicket && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
                Ticket <strong className="font-mono-tabular">{submittedTicket.id}</strong> has been saved. Our support team will reply via email.
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Name"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address"
                className="h-11 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm"
              />
            </div>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm"
            >
              <option>Order Status / Tracking</option>
              <option>Return, Complaint or Refund</option>
              <option>Product / Warranty Question</option>
              <option>Account &amp; Privacy Request</option>
            </select>
            <textarea
              required
              minLength={5}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe how we can help..."
              className="w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] p-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-shine inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#101828] text-sm font-bold text-white hover:bg-[#2563FF] disabled:opacity-60 transition-colors"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting ? 'Submitting...' : 'Submit Support Ticket'}
            </button>

            {tickets.length > 0 && (
              <div className="border-t border-[#E6ECF5] pt-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Recent Tickets ({tickets.length})
                </p>
                {tickets.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl bg-[#F5F8FC] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-tabular font-bold text-[#101828]">{t.id}</span>
                      <span className="ml-2 text-[#475569] truncate">{t.topic}</span>
                    </div>
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
