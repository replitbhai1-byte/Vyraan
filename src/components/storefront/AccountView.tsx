import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Heart,
  LifeBuoy,
  LogOut,
  Mail,
  MapPin,
  Package,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { FormEvent, useEffect, useState } from 'react';
import { formatINR, INDIAN_STATES } from '../../data/seed';
import {
  formatFirebaseAuthError,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
} from '../../lib/firebase';
import {
  api,
  type IntegrationFlags,
  type NotificationDTO,
  type OrderDTO,
  type ReviewDTO,
  type TicketDTO,
  type UserDTO,
  type WishlistDTO,
} from '../../services/api';
import {
  Category,
  Customer,
  Order,
  OrderStatus,
  Product,
  ReturnRequest,
  SavedAddress,
  StorefrontRoute,
  StylePreference,
} from '../../types';
import { ProductCard } from './ProductCard';
import { BrandLogo } from '../ui/BrandLogo';
import type { BrandSettings } from '../../types';

type AccountTab =
  | 'profile'
  | 'orders'
  | 'wishlist'
  | 'addresses'
  | 'reviews'
  | 'returns'
  | 'support'
  | 'notifications'
  | 'settings';

const TIMELINE_STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'];

export function AccountView({
  brand,
  customer,
  authUser,
  orders,
  returns,
  products,
  categories,
  wishlist,
  wishlists,
  notifications,
  integrations,
  stylePreference,
  initialTab,
  onGoogleLogin,
  onLogout,
  onUpdateProfile,
  onUpdateStylePreference,
  onOpenStylePicker,
  onSaveAddress,
  onDeleteAddress,
  onRequestReturn,
  onToggleWishlist,
  onAddToCart,
  onNavigate,
  onNotify,
  onRefreshUser,
}: {
  brand: BrandSettings;
  customer: Customer | null;
  authUser: UserDTO | null;
  orders: Order[];
  returns: ReturnRequest[];
  products: Product[];
  categories: Category[];
  wishlist: string[];
  wishlists: WishlistDTO[];
  notifications: NotificationDTO[];
  integrations: IntegrationFlags;
  stylePreference?: StylePreference | null;
  initialTab?: AccountTab;
  onGoogleLogin: () => Promise<UserDTO | null>;
  onLogout: () => Promise<void>;
  onUpdateProfile: (patch: { name: string; mobile: string; city: string; state: string }) => Promise<void>;
  onUpdateStylePreference?: (pref: StylePreference) => Promise<void>;
  onOpenStylePicker?: () => void;
  onSaveAddress: (addr: Omit<SavedAddress, 'id'> & { id?: string }) => Promise<void>;
  onDeleteAddress: (id: string) => Promise<void>;
  onRequestReturn: (payload: Omit<ReturnRequest, 'id' | 'status' | 'createdAt'>) => Promise<void>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (productId: string) => void;
  onNavigate: (r: StorefrontRoute) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  onRefreshUser: () => Promise<void>;
}) {
  const [tab, setTab] = useState<AccountTab>(initialTab ?? 'profile');
  const [signingIn, setSigningIn] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [blockedHost, setBlockedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  // Profile edit
  const [pName, setPName] = useState(customer?.name ?? '');
  const [pMobile, setPMobile] = useState(customer?.mobile ?? '');

  // Address form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('Maharashtra');
  const [addrPin, setAddrPin] = useState('');

  // Complaint form
  const [complaintOrder, setComplaintOrder] = useState<Order | null>(null);
  const [complaintReason, setComplaintReason] = useState('Defective');
  const [complaintDetails, setComplaintDetails] = useState('');

  // Order detail & Invoice modals
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  const [invoiceData, setInvoiceData] = useState<{
    invoiceNumber: string;
    issuedAt: string;
    seller: Record<string, string>;
    order: OrderDTO;
  } | null>(null);

  // Wishlists, Reviews, Support, Settings
  const [newListName, setNewListName] = useState('');
  const [selectedListId, setSelectedListId] = useState<number | null>(null);
  const [myReviews, setMyReviews] = useState<(ReviewDTO & { productName: string; productImage: string })[]>([]);
  const [myTickets, setMyTickets] = useState<TicketDTO[]>([]);
  const [marketingOptIn, setMarketingOptIn] = useState<boolean>(authUser?.marketingOptIn ?? true);
  const [deleteReason, setDeleteReason] = useState('');
  const [savingStyle, setSavingStyle] = useState(false);

  const activeStylePref: StylePreference | null =
    stylePreference ?? authUser?.stylePreference ?? customer?.stylePreference ?? null;

  const handleStyleChange = async (pref: StylePreference) => {
    if (!onUpdateStylePreference || savingStyle) return;
    setSavingStyle(true);
    try {
      await onUpdateStylePreference(pref);
      onNotify(`Style preference updated to ${pref === 'men' ? 'MEN' : 'WOMEN'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update style preference.', 'error');
    } finally {
      setSavingStyle(false);
    }
  };

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setPName(customer?.name ?? '');
    setPMobile(customer?.mobile ?? '');
    setMarketingOptIn(authUser?.marketingOptIn ?? true);
  }, [customer, authUser]);

  useEffect(() => {
    if (!customer) return;
    if (tab === 'reviews') {
      void api.getMyReviews().then((res) => setMyReviews(res.reviews)).catch(() => {});
    } else if (tab === 'support') {
      void api.getMySupport().then((res) => setMyTickets(res.tickets)).catch(() => {});
    }
  }, [customer, tab]);

  if (!customer || !authUser) {
    const handleEmailAuth = async (e: FormEvent) => {
      e.preventDefault();
      setAuthError(null);
      setBlockedHost(null);
      setSigningIn(true);
      try {
        if (authMode === 'reset') {
          if (!authEmail.trim()) {
            setAuthError('Enter your email address to receive a password reset link.');
            return;
          }
          await sendPasswordReset(authEmail);
          onNotify('Password reset link sent. Check your inbox (and spam folder).', 'success');
          setAuthMode('login');
          return;
        }
        if (authMode === 'signup') {
          if (authPassword.length < 6) {
            setAuthError('Password must be at least 6 characters.');
            return;
          }
          await registerWithEmail(authName, authEmail, authPassword);
        } else {
          await signInWithEmail(authEmail, authPassword);
        }
        await api.createServerSession().catch(() => {});
        await onRefreshUser();
        onNotify(authMode === 'signup' ? 'Account created and signed in!' : 'Welcome back!');
      } catch (err) {
        const formatted = formatFirebaseAuthError(err);
        setAuthError(formatted.message);
        if (formatted.isUnauthorizedDomain && formatted.hostname) {
          setBlockedHost(formatted.hostname);
        }
      } finally {
        setSigningIn(false);
      }
    };

    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:py-16 animate-vyraan-in">
        <div className="rounded-3xl border border-[#E6ECF5] bg-white p-7 sm:p-10 shadow-sm">
          <div className="text-center">
            <div className="flex justify-center">
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} />
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold text-[#101828]">Customer Portal</h1>
            <p className="mt-1.5 text-sm text-[#667085]">
              Sign in to access your orders, invoices, wishlists, and support tickets.
            </p>
          </div>

          {authError && (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-left text-xs text-rose-900 space-y-2">
              <p className="leading-relaxed font-medium">{authError}</p>
              {blockedHost && (
                <div className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px] text-slate-700 space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    Add hostname to Firebase Authorized Domains (no https://):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-900">
                      {blockedHost}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(blockedHost).catch(() => {});
                        setCopiedHost(true);
                        setTimeout(() => setCopiedHost(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-700"
                    >
                      {copiedHost ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedHost ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true);
              setAuthError(null);
              setBlockedHost(null);
              try {
                await onGoogleLogin();
              } catch (err) {
                const formatted = formatFirebaseAuthError(err);
                setAuthError(formatted.message);
                if (formatted.isUnauthorizedDomain && formatted.hostname) {
                  setBlockedHost(formatted.hostname);
                }
                onNotify(formatted.message, 'error');
              } finally {
                setSigningIn(false);
              }
            }}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2563FF] text-sm font-bold text-white shadow-lg shadow-[#2563FF]/25 hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
          >
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#98A2B3]">
            <span className="h-px flex-1 bg-[#E6ECF5]" />
            <span>or use email</span>
            <span className="h-px flex-1 bg-[#E6ECF5]" />
          </div>

          <div className="mb-4 grid grid-cols-2 rounded-full bg-[#F2F4F7] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`rounded-full py-2 transition ${
                authMode === 'login' ? 'bg-white text-[#101828] shadow-sm' : 'text-[#667085]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setAuthError(null);
              }}
              className={`rounded-full py-2 transition ${
                authMode === 'signup' ? 'bg-white text-[#101828] shadow-sm' : 'text-[#667085]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3 text-left">
            {authMode === 'signup' && (
              <div>
                <label className="text-[11px] font-semibold text-[#344054]">Full Name</label>
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Your full name"
                  className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm outline-none focus:border-[#2563FF]"
                />
              </div>
            )}
            <div>
              <label className="text-[11px] font-semibold text-[#344054]">Email Address</label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm outline-none focus:border-[#2563FF]"
              />
            </div>
            {authMode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#344054]">Password</label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('reset');
                        setAuthError(null);
                      }}
                      className="text-[11px] font-semibold text-[#2563FF] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm outline-none focus:border-[#2563FF]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={signingIn}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#101828] bg-[#101828] text-sm font-bold text-white hover:bg-[#1D2939] disabled:opacity-60 transition"
            >
              <Mail className="h-4 w-4" />
              {signingIn
                ? 'Please wait...'
                : authMode === 'signup'
                  ? 'Create Customer Account'
                  : authMode === 'reset'
                    ? 'Send Password Reset Link'
                    : 'Sign In with Email'}
            </button>
            {authMode === 'reset' && (
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className="w-full text-center text-xs font-semibold text-[#667085] hover:text-[#101828]"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-left text-[11px] leading-relaxed text-amber-950">
            <p className="font-bold">Sign-In Status</p>
            <p className="mt-0.5">
              Mobile SMS OTP ({integrations.smsOtpConfigured ? 'Configured' : 'Not configured'}) and
              Email OTP ({integrations.emailOtpConfigured ? 'Configured' : 'Not configured'}) are
              optional. Use Google or Email & Password for verified access.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({ name: pName.trim(), mobile: pMobile.trim(), city: customer.city, state: customer.state });
    onNotify('Profile saved to database.');
  };

  const handleAddressAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(addrPin.trim())) {
      onNotify('Enter a valid 6-digit Indian pincode.', 'error');
      return;
    }
    try {
      await onSaveAddress({
        label: addrLabel,
        name: customer.name,
        mobile: pMobile || customer.mobile || '9999999999',
        email: customer.email,
        street: addrStreet.trim(),
        city: addrCity.trim(),
        state: addrState,
        pincode: addrPin.trim(),
        isDefault: customer.addresses.length === 0,
      });
      setAddrStreet('');
      setAddrCity('');
      setAddrPin('');
      onNotify('Address saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save address.', 'error');
    }
  };

  const handleComplaintSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaintOrder) return;
    try {
      await onRequestReturn({
        orderId: complaintOrder.id,
        customerId: customer.id,
        customerName: customer.name,
        productName: complaintReason,
        type: 'Refund',
        reason: `${complaintReason}: ${complaintDetails.trim()}`,
        amount: complaintOrder.total,
      });
      setComplaintOrder(null);
      setComplaintDetails('');
      setTab('returns');
      onNotify('Complaint submitted for consumer-protection review.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit complaint.', 'error');
    }
  };

  const TABS: { id: AccountTab; label: string; icon: typeof User }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
    { id: 'wishlist', label: `Wishlists (${wishlist.length})`, icon: Heart },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'reviews', label: 'My Reviews', icon: Star },
    { id: 'returns', label: `Complaints (${returns.length})`, icon: RotateCcw },
    { id: 'support', label: 'Support Tickets', icon: LifeBuoy },
    { id: 'notifications', label: `Alerts (${notifications.filter((n) => !n.read).length})`, icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 lg:px-10 animate-vyraan-in">
      {/* Header strip — strictly ZERO Admin links in Customer Portal */}
      <BrandLogo name={brand.name} logoUrl={brand.logoUrl} compact />
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6ECF5] pb-6">
        <div className="flex items-center gap-4">
          {authUser.avatarUrl ? (
            <img src={authUser.avatarUrl} alt={customer.name} className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2563FF] font-display text-lg font-bold text-white">
              {customer.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl font-bold text-[#101828] sm:text-3xl">
              {customer.name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#667085]">
              <span>{customer.email}</span>
              {activeStylePref && (
                <>
                  <span>·</span>
                  <span className="font-semibold uppercase tracking-[0.14em] text-[#111315]">
                    {activeStylePref === 'men' ? 'Style: MEN' : 'Style: WOMEN'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex items-center gap-2 rounded-full border border-[#E6ECF5] bg-white px-4 py-2 text-xs font-semibold text-[#101828] hover:border-rose-300 hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <nav className="lg:col-span-3 space-y-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative flex w-full items-center gap-3 overflow-hidden rounded-xl px-4 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'text-[#475569] hover:bg-[#F5F8FC] hover:text-[#101828]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="account-active-tab"
                    transition={{ duration: 0.26, ease: LUXURY_EASE }}
                    className="absolute inset-0 rounded-xl bg-[#2563FF]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4 shrink-0" />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'cart' })}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-xs font-semibold text-[#475569] transition-colors hover:bg-[#F5F8FC] hover:text-[#101828]"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>My Cart</span>
          </button>
        </nav>

        <div className="lg:col-span-9 space-y-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: LUXURY_EASE }}
              className="space-y-6"
            >
          {tab === 'profile' && (
            <div className="space-y-6 max-w-xl">
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#667085]">
                      Style Preference
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-[#101828]">
                      {activeStylePref === 'men'
                        ? 'MEN Wardrobe Edit'
                        : activeStylePref === 'women'
                          ? 'WOMEN Wardrobe Edit'
                          : 'Not Selected Yet'}
                    </h2>
                  </div>
                  {onOpenStylePicker && (
                    <button
                      type="button"
                      onClick={onOpenStylePicker}
                      className="rounded-full border border-[#101828] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#101828] transition hover:bg-[#101828] hover:text-white"
                    >
                      Edit Style Preference
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(['men', 'women'] as const).map((pref) => {
                    const selected = activeStylePref === pref;
                    return (
                      <button
                        key={pref}
                        type="button"
                        disabled={savingStyle}
                        onClick={() => void handleStyleChange(pref)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold uppercase tracking-[0.16em] transition ${
                          selected
                            ? 'border-[#101828] bg-[#101828] text-white'
                            : 'border-[#E6ECF5] bg-[#F5F8FC] text-[#344054] hover:border-[#101828]'
                        } disabled:opacity-60`}
                      >
                        <span>{pref === 'men' ? 'MEN' : 'WOMEN'}</span>
                        {selected && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#667085]">
                  Tailors your home storefront and curated recommendations. You can switch between MEN and WOMEN anytime.
                </p>
              </div>

              <form onSubmit={handleProfileSave} className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#101828]">Personal Information</h2>
                <div>
                  <label className="text-xs font-semibold text-[#475569]">Full Name</label>
                  <input
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#475569]">Mobile Number</label>
                  <input
                    value={pMobile}
                    onChange={(e) => setPMobile(e.target.value)}
                    placeholder="+91"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-full bg-[#101828] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#2563FF]"
                >
                  Save Changes
                </button>
              </form>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  No orders yet.
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'shop' })}
                      className="rounded-full bg-[#2563FF] px-6 py-2.5 text-xs font-bold text-white"
                    >
                      Start Shopping
                    </button>
                  </div>
                </div>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="rounded-3xl border border-[#E6ECF5] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] pb-3">
                      <div>
                        <p className="font-mono-tabular text-sm font-bold text-[#101828]">{o.id}</p>
                        <p className="text-[11px] text-[#667085]">
                          {o.createdAt.slice(0, 10)} · {o.paymentMethod} · Fee ₹{o.platformFee}
                          {o.razorpayPaymentId ? ` · Pay ID: ${o.razorpayPaymentId}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(o.paymentMethod === 'UPI' || o.paymentMethod === 'Razorpay') && (
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                              o.paymentStatus === 'Paid' || o.paymentStatus === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700'
                                : o.paymentStatus === 'Failed' ||
                                    o.paymentStatus === 'PAYMENT_FAILED' ||
                                    o.paymentStatus === 'PAYMENT_REJECTED'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            Payment: {o.paymentStatus || 'AWAITING_PAYMENT'}
                          </span>
                        )}
                        <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#2563FF]">
                          {o.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <p className="text-[#475569]">
                        {o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </p>
                      <p className="font-mono-tabular text-sm font-bold text-[#101828]">
                        {formatINR(o.total)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {o.paymentMethod === 'UPI' &&
                        o.status !== 'Cancelled' &&
                        o.status !== 'CANCELLED' &&
                        o.paymentStatus !== 'PAID' &&
                        o.paymentStatus !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({ view: 'order-confirmation', orderId: o.id })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#2563FF] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            {o.paymentStatus === 'PENDING_VERIFICATION'
                              ? 'View Verification Status'
                              : o.paymentStatus === 'PAYMENT_REJECTED' ||
                                  o.paymentStatus === 'PAYMENT_FAILED'
                                ? 'Retry UPI QR Payment'
                                : 'Pay / View UPI QR'}
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => setDetailOrder(o)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7FB] bg-[#EFF6FF] px-4 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                      >
                        <Truck className="h-3.5 w-3.5" /> Track &amp; Details
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const inv = await api.getInvoice(o.id);
                            setInvoiceData(inv);
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Unable to load invoice.', 'error');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E6ECF5] px-4 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#2563FF]"
                      >
                        <FileText className="h-3.5 w-3.5" /> Tax Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => setComplaintOrder(o)}
                        className="rounded-full border border-[#E6ECF5] px-4 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#2563FF]"
                      >
                        Report Issue / Remedy
                      </button>
                      {['Pending', 'Confirmed', 'Processing'].includes(o.status) && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.cancelOrder(o.id);
                              await onRefreshUser();
                              onNotify(`Order ${o.id} cancelled.`);
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Unable to cancel.', 'error');
                            }
                          }}
                          className="rounded-full border border-rose-200 px-4 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {complaintOrder && (
                <form
                  onSubmit={handleComplaintSubmit}
                  className="rounded-3xl border border-amber-200 bg-amber-50/60 p-6 space-y-4"
                >
                  <h3 className="text-sm font-bold text-[#101828]">
                    Consumer Protection Complaint — Order {complaintOrder.id}
                  </h3>
                  <select
                    value={complaintReason}
                    onChange={(e) => setComplaintReason(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E6ECF5] bg-white px-3 text-xs"
                  >
                    <option value="Defective">Defective Product</option>
                    <option value="Damaged">Damaged on Arrival</option>
                    <option value="Wrong Item">Wrong Item Delivered</option>
                    <option value="Counterfeit">Counterfeit / Unauthentic</option>
                    <option value="Materially Different">Materially Different from Listing</option>
                  </select>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={complaintDetails}
                    onChange={(e) => setComplaintDetails(e.target.value)}
                    placeholder="Describe the issue clearly for verification..."
                    className="w-full rounded-xl border border-[#E6ECF5] bg-white p-3 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-full bg-[#101828] px-5 py-2 text-xs font-bold text-white"
                    >
                      Submit Complaint
                    </button>
                    <button
                      type="button"
                      onClick={() => setComplaintOrder(null)}
                      className="rounded-full border border-[#E6ECF5] bg-white px-5 py-2 text-xs font-semibold text-[#475569]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {tab === 'wishlist' && (() => {
            const activeList = wishlists.find((w) => w.id === selectedListId) || wishlists[0] || null;
            const activeIds = activeList
              ? activeList.items.map((it) => it.productId)
              : wishlist;
            const shownProducts = products.filter((p) => activeIds.includes(p.id));
            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {wishlists.map((wl) => (
                      <button
                        key={wl.id}
                        type="button"
                        onClick={() => setSelectedListId(wl.id)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                          activeList?.id === wl.id
                            ? 'border-[#2563FF] bg-[#2563FF] text-white'
                            : 'border-[#E6ECF5] bg-white text-[#475569] hover:border-[#2563FF]'
                        }`}
                      >
                        {wl.name} ({wl.items.length})
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      placeholder="New wishlist name..."
                      className="h-9 rounded-full border border-[#E6ECF5] bg-white px-3.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newListName.trim()) return;
                        await api.createWishlist(newListName.trim());
                        setNewListName('');
                        await onRefreshUser();
                        onNotify('Wishlist created.');
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-full bg-[#101828] px-4 text-xs font-bold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Create
                    </button>
                  </div>
                </div>
                {activeList && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6ECF5] bg-[#F5F8FC] px-4 py-2.5 text-xs">
                    <span className="text-[#475569]">
                      Viewing <strong>{activeList.name}</strong> ({activeList.isPublic ? 'Public share link enabled' : 'Private'})
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!activeList.isPublic) {
                            await api.updateWishlist(activeList.id, { isPublic: true });
                            await onRefreshUser();
                          }
                          const link = `${window.location.origin}/api/wishlists/shared/${activeList.shareToken}`;
                          void navigator.clipboard?.writeText(link);
                          onNotify('Wishlist share link copied!');
                        }}
                        className="rounded-lg border border-[#DCE7FB] bg-white px-2.5 py-1 font-semibold text-[#1D4ED8]"
                      >
                        Share Link
                      </button>
                      {wishlists.length > 1 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteWishlist(activeList.id);
                            setSelectedListId(null);
                            await onRefreshUser();
                            onNotify('Wishlist deleted.');
                          }}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-700"
                        >
                          Delete List
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {shownProducts.length === 0 ? (
                  <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                    No saved items in this list yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {shownProducts.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        categoryName={categoryMap.get(p.categoryId)}
                        wishlisted
                        onSelect={() => onNavigate({ view: 'product', productId: p.id })}
                        onAddToCart={() => onAddToCart(p.id)}
                        onToggleWishlist={() => onToggleWishlist(p.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {customer.addresses.map((a) => (
                  <div key={a.id} className="rounded-2xl border border-[#E6ECF5] bg-white p-5 flex justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#101828]">{a.label}</p>
                      <p className="mt-1 text-[#475569]">{a.street}</p>
                      <p className="text-[#475569]">
                        {a.city}, {a.state} — {a.pincode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteAddress(a.id)}
                      className="self-start rounded-lg p-1.5 text-[#667085] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddressAdd} className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-3 max-w-xl">
                <h3 className="text-sm font-bold text-[#101828]">Add New Address</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home/Office)" className="h-10 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-xs" />
                  <input required value={addrPin} onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-Digit Pincode" className="h-10 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-xs font-mono-tabular" />
                </div>
                <input required value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} placeholder="Street & House No." className="h-10 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-xs" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className="h-10 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-xs" />
                  <select value={addrState} onChange={(e) => setAddrState(e.target.value)} className="h-10 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3 text-xs">
                    {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <button type="submit" className="rounded-full bg-[#2563FF] px-6 py-2 text-xs font-bold text-white">
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#101828]">My Reviews</h2>
              {myReviews.length === 0 ? (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  You haven&rsquo;t reviewed any products yet.
                </div>
              ) : (
                myReviews.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'product', productId: r.productId })}
                        className="text-sm font-bold text-[#101828] hover:text-[#2563FF]"
                      >
                        {r.productName}
                      </button>
                      <span className="text-xs font-semibold text-[#2563FF]">{r.rating} ★</span>
                    </div>
                    {r.title && <p className="text-xs font-semibold text-[#101828]">{r.title}</p>}
                    <p className="text-xs text-[#475469]">{r.comment}</p>
                    {r.adminReply && (
                      <p className="rounded-xl bg-[#F5F8FC] px-3 py-2 text-[11px] text-[#475467]">
                        <strong className="text-[#2563FF]">VYRAAN Reply:</strong> {r.adminReply}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'support' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#101828]">My Support Tickets</h2>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'support' })}
                  className="rounded-full bg-[#2563FF] px-4 py-1.5 text-xs font-bold text-white"
                >
                  New Ticket
                </button>
              </div>
              {myTickets.length === 0 ? (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  No support tickets submitted from your account yet.
                </div>
              ) : (
                myTickets.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-[#101828]">{t.id} · {t.topic}</span>
                      <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-bold text-[#1D4ED8]">{t.status}</span>
                    </div>
                    <p className="text-[#475469]">{t.message}</p>
                    {t.adminReply && (
                      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-900">
                        <strong>Support Reply:</strong> {t.adminReply}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-3">
              {returns.length === 0 ? (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  No complaints or refund requests filed.
                </div>
              ) : (
                returns.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-[#E6ECF5] bg-white p-5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <p className="font-mono-tabular font-bold text-[#101828]">{r.id} · Order {r.orderId}</p>
                      <p className="mt-1 text-[#475569]">{r.reason}</p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-3 py-1 font-bold text-amber-800">
                      {r.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-2.5">
              {notifications.length === 0 ? (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  All caught up — no notifications right now.
                </div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="rounded-2xl border border-[#E6ECF5] bg-white p-4 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#101828]">{n.title}</p>
                      <p className="mt-0.5 text-[#667085]">{n.message}</p>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.markNotificationRead(n.id);
                          await onRefreshUser();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563FF]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Read
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {tab === 'settings' && (
            <div className="space-y-6 max-w-xl">
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#101828]">Edit Style Preference</h2>
                  {onOpenStylePicker && (
                    <button
                      type="button"
                      onClick={onOpenStylePicker}
                      className="text-xs font-semibold text-[#101828] underline underline-offset-4 hover:text-[#2563FF]"
                    >
                      Open visual picker
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(['men', 'women'] as const).map((pref) => {
                    const selected = activeStylePref === pref;
                    return (
                      <button
                        key={pref}
                        type="button"
                        disabled={savingStyle}
                        onClick={() => void handleStyleChange(pref)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold uppercase tracking-[0.16em] transition ${
                          selected
                            ? 'border-[#101828] bg-[#101828] text-white'
                            : 'border-[#E6ECF5] bg-[#F5F8FC] text-[#344054] hover:border-[#101828]'
                        } disabled:opacity-60`}
                      >
                        <span>{pref === 'men' ? 'MEN' : 'WOMEN'}</span>
                        {selected && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#101828]">Communication Preferences</h2>
                <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
                  <span className="text-[#475469]">Receive offers, deals, and new arrival alerts</span>
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      setMarketingOptIn(next);
                      try {
                        await api.updateMe({ marketingOptIn: next });
                        onNotify('Preference saved.');
                      } catch {
                        onNotify('Could not update preference.', 'error');
                      }
                    }}
                    className="h-4 w-4 accent-[#2563FF]"
                  />
                </label>
              </div>
              <div className="rounded-3xl border border-rose-200 bg-rose-50/50 p-6 space-y-3">
                <h3 className="text-sm font-bold text-rose-900">Privacy &amp; Account Deletion Request</h3>
                <p className="text-xs text-rose-800">
                  Submit a formal request to delete your personal account data in accordance with privacy policies.
                </p>
                <textarea
                  rows={2}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Optional reason..."
                  className="w-full rounded-xl border border-rose-200 bg-white p-3 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await api.deleteAccountRequest(deleteReason || 'Customer requested account deletion');
                      setDeleteReason('');
                      onNotify(`Request logged (Ticket ${res.ticketId}).`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to submit request.', 'error');
                    }
                  }}
                  className="rounded-full bg-rose-700 px-5 py-2 text-xs font-bold text-white hover:bg-rose-800"
                >
                  Request Account Deletion
                </button>
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Order Details & Tracking Timeline Modal */}
      <AnimatePresence>
      {detailOrder && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          onClick={() => setDetailOrder(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.26, ease: LUXURY_EASE }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E6ECF5] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#2563FF]">Order Details</p>
                <h3 className="font-mono-tabular text-xl font-bold text-[#101828]">{detailOrder.id}</h3>
              </div>
              <button type="button" onClick={() => setDetailOrder(null)} className="rounded-full p-1.5 hover:bg-[#F5F8FC]">
                <X className="h-5 w-5" />
              </button>
            </div>
            {detailOrder.status !== 'Cancelled' && (
              <div className="grid grid-cols-5 gap-2">
                {TIMELINE_STEPS.map((st, idx) => {
                  const cur = TIMELINE_STEPS.indexOf(detailOrder.status);
                  const done = idx <= (cur >= 0 ? cur : 0);
                  return (
                    <div key={st} className="text-center">
                      <div className="mx-auto h-2 overflow-hidden rounded-full bg-[#E6ECF5]">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: done ? 1 : 0 }}
                          transition={{ duration: 0.45, delay: idx * 0.07, ease: LUXURY_EASE }}
                          className="h-full origin-left rounded-full bg-[#2563FF]"
                        />
                      </div>
                      <p className={`mt-1.5 text-[10.5px] font-semibold ${done ? 'text-[#101828]' : 'text-[#98A2B3]'}`}>{st}</p>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="space-y-2 text-xs">
              {detailOrder.items.map((it, i) => (
                <div key={`${it.productId}-${i}`} className="flex items-center justify-between border-b border-[#F0F4FA] py-2">
                  <span>{it.name} {it.variant ? `(${it.variant})` : ''} × {it.quantity}</span>
                  <span className="font-mono-tabular font-semibold">{formatINR(it.price * it.quantity)}</span>
                </div>
              ))}
              <div className="pt-2 space-y-1 text-[#475469]">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(detailOrder.subtotal)}</span></div>
                {detailOrder.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{formatINR(detailOrder.discount)}</span></div>}
                <div className="flex justify-between"><span>Shipping</span><span>{detailOrder.shipping === 0 ? 'Free' : formatINR(detailOrder.shipping)}</span></div>
                <div className="flex justify-between"><span>Platform Fee</span><span>{formatINR(detailOrder.platformFee)}</span></div>
                <div className="flex justify-between border-t border-[#E6ECF5] pt-2 text-sm font-bold text-[#101828]"><span>Total</span><span>{formatINR(detailOrder.total)}</span></div>
              </div>
            </div>
            {(detailOrder.courier || detailOrder.trackingId) && (
              <p className="rounded-xl bg-[#F5F8FC] px-4 py-2.5 text-xs text-[#475469]">
                Courier: <strong>{detailOrder.courier || 'Pending'}</strong> · AWB: <strong className="font-mono-tabular">{detailOrder.trackingId || 'Pending'}</strong>
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Printable Tax Invoice Modal */}
      <AnimatePresence>
      {invoiceData && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          onClick={() => setInvoiceData(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.26, ease: LUXURY_EASE }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E6ECF5] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#2563FF]">Tax Invoice</p>
                <h3 className="font-mono-tabular text-xl font-bold text-[#101828]">{invoiceData.invoiceNumber}</h3>
                <p className="text-[11px] text-[#667085]">Issued {invoiceData.issuedAt.slice(0, 10)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#101828] px-4 py-1.5 text-xs font-bold text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button type="button" onClick={() => setInvoiceData(null)} className="rounded-full p-1.5 hover:bg-[#F5F8FC]">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-bold text-[#101828]">Sold By</p>
                <p className="text-[#475469]">{invoiceData.seller['name'] || 'VYRAAN'}</p>
                <p className="text-[#667085]">{invoiceData.seller['address'] || ''}</p>
                <p className="text-[#667085]">{invoiceData.seller['contactEmail'] || ''}</p>
              </div>
              <div>
                <p className="font-bold text-[#101828]">Billed To</p>
                <p className="text-[#475469]">{invoiceData.order.customerName}</p>
                <p className="text-[#667085]">{invoiceData.order.address.street}, {invoiceData.order.address.city}, {invoiceData.order.address.state} — {invoiceData.order.address.pincode}</p>
              </div>
            </div>
            <table className="w-full text-xs border-t border-[#E6ECF5]">
              <thead>
                <tr className="text-left text-[#667085] border-b border-[#E6ECF5]">
                  <th className="py-2">Item</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoiceData.order.items.map((it, idx) => (
                  <tr key={idx} className="border-b border-[#F0F4FA]">
                    <td className="py-2">{it.name}</td>
                    <td className="py-2 text-center">{it.quantity}</td>
                    <td className="py-2 text-right font-mono-tabular">{formatINR(it.price * it.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto max-w-xs space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(invoiceData.order.subtotal)}</span></div>
              {invoiceData.order.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{formatINR(invoiceData.order.discount)}</span></div>}
              <div className="flex justify-between"><span>Shipping</span><span>{invoiceData.order.shipping === 0 ? 'Free' : formatINR(invoiceData.order.shipping)}</span></div>
              <div className="flex justify-between"><span>Platform Fee</span><span>{formatINR(invoiceData.order.platformFee)}</span></div>
              <div className="flex justify-between text-[#667085]"><span>Included GST</span><span>{formatINR(invoiceData.order.taxAmount || 0)}</span></div>
              <div className="flex justify-between border-t border-[#E6ECF5] pt-2 text-sm font-bold text-[#101828]"><span>Grand Total</span><span>{formatINR(invoiceData.order.total)}</span></div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
