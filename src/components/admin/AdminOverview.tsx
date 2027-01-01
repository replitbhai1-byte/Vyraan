import { AlertCircle, ArrowUpRight, EyeOff, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatINR } from '../../data/seed';
import { useCountUp } from '../../hooks/useMotion';
import { AdminSection, Category, Customer, Order, Product, WebsiteSettings } from '../../types';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ProductArtwork } from '../ui/ProductArtwork';

const CONFIRM_PHRASE = 'CLEAR DASHBOARD';
const COUNTDOWN_SECONDS = 5;

interface AdminOverviewProps {
  products: Product[];
  orders: Order[];
  customers: Customer[];
  categories: Category[];
  website?: WebsiteSettings;
  onUpdateWebsite?: (patch: Partial<WebsiteSettings>) => void | Promise<void>;
  onNavigateSection: (section: AdminSection) => void;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const DONUT_COLORS = ['#2563FF', '#00C8FF', '#101828', '#94A3B8'];

export function AdminOverview({
  products,
  orders,
  customers,
  categories,
  website,
  onUpdateWebsite,
  onNavigateSection,
  onNotify,
}: AdminOverviewProps) {
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [statsStep, setStatsStep] = useState<'choose' | 'confirm-clear'>('choose');
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [confirmText, setConfirmText] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (!statsModalOpen || statsStep !== 'confirm-clear') return;
    setCountdown(COUNTDOWN_SECONDS);
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [statsModalOpen, statsStep]);

  useEffect(() => {
    if (!statsModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingMode) {
        setStatsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [statsModalOpen, savingMode]);

  const openStatsModal = () => {
    setStatsStep('choose');
    setConfirmText('');
    setCountdown(COUNTDOWN_SECONDS);
    setModalError(null);
    setStatsModalOpen(true);
  };

  const closeStatsModal = () => {
    if (savingMode) return;
    setStatsModalOpen(false);
  };

  const handleClearDisplay = async () => {
    if (!onUpdateWebsite || countdown > 0 || confirmText.trim().toUpperCase() !== CONFIRM_PHRASE) {
      return;
    }
    setSavingMode(true);
    setModalError(null);
    try {
      await onUpdateWebsite({ dashboardDisplayZero: true });
      setStatsModalOpen(false);
      onNotify?.(
        'Dashboard display set to zero. All real orders, payments, customers, and history remain safe.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update dashboard display settings.';
      setModalError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSavingMode(false);
    }
  };

  const handleResetFilters = async () => {
    if (!onUpdateWebsite) return;
    setSavingMode(true);
    setModalError(null);
    try {
      await onUpdateWebsite({ dashboardDisplayZero: false, dashboardReportingStartAt: null });
      setStatsModalOpen(false);
      onNotify?.('Dashboard filters reset to full live totals.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset dashboard filters.';
      setModalError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSavingMode(false);
    }
  };

  const displayZeroActive = Boolean(website?.dashboardDisplayZero);
  const rawReportingStart = website?.dashboardReportingStartAt || null;
  const reportingStartMs = rawReportingStart ? Date.parse(rawReportingStart) : NaN;
  const hasReportingStart = Number.isFinite(reportingStartMs);
  const phraseMatches = confirmText.trim().toUpperCase() === CONFIRM_PHRASE;
  const canConfirmClear = countdown === 0 && phraseMatches && !savingMode;

  const scopedOrders = useMemo(() => {
    if (displayZeroActive) return [];
    if (!hasReportingStart) return orders;
    return orders.filter((o) => new Date(o.createdAt).getTime() >= reportingStartMs);
  }, [orders, displayZeroActive, hasReportingStart, reportingStartMs]);

  const totalSales = useMemo(
    () => scopedOrders.filter((o) => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0),
    [scopedOrders]
  );
  const pendingOrders = useMemo(
    () => scopedOrders.filter((o) => o.status === 'Pending' || o.status === 'Processing').length,
    [scopedOrders]
  );
  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= 10).length,
    [products]
  );
  const platformFeesCollected = useMemo(
    () =>
      scopedOrders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + (o.platformFee ?? 0), 0),
    [scopedOrders]
  );

  const shownOrdersCount = displayZeroActive ? 0 : scopedOrders.length;
  const shownCustomersCount = displayZeroActive ? 0 : customers.length;
  const shownProductsCount = displayZeroActive ? 0 : products.length;

  const animSales = useCountUp(totalSales, 650);
  const animOrders = useCountUp(shownOrdersCount, 550);
  const animProducts = useCountUp(shownProductsCount, 550);
  const animCustomers = useCountUp(shownCustomersCount, 550);
  const animFees = useCountUp(platformFeesCollected, 550);

  const categoryStats = useMemo(() => {
    const totals = new Map<string, number>();
    scopedOrders
      .filter((o) => o.status !== 'Cancelled')
      .forEach((ord) => {
        ord.items.forEach((item) => {
          const prod = products.find((p) => p.id === item.productId);
          if (!prod) return;
          totals.set(
            prod.categoryId,
            (totals.get(prod.categoryId) ?? 0) + item.price * item.quantity
          );
        });
      });
    const rows = categories.map((c, idx) => ({
      name: c.name,
      value: totals.get(c.id) ?? 0,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
    const sum = Math.max(1, rows.reduce((s, r) => s + r.value, 0));
    return rows.map((r) => ({ ...r, share: Math.round((r.value / sum) * 100) }));
  }, [scopedOrders, products, categories]);

  const orderBars = useMemo(() => {
    const slice = [...scopedOrders].slice(0, 6).reverse();
    const max = Math.max(1, ...slice.map((o) => o.total));
    return slice.map((o) => ({
      id: o.id.replace('VYR-', '#'),
      customer: o.customerName,
      value: o.total,
      heightPct: Math.max(14, Math.round((o.total / max) * 100)),
    }));
  }, [scopedOrders]);

  const bestSellers = useMemo(() => {
    if (displayZeroActive) return [];
    const units = new Map<string, { qty: number; revenue: number }>();
    scopedOrders
      .filter((o) => o.status !== 'Cancelled')
      .forEach((ord) => {
        ord.items.forEach((item) => {
          if (!item.productId) return;
          const prev = units.get(item.productId) ?? { qty: 0, revenue: 0 };
          units.set(item.productId, {
            qty: prev.qty + item.quantity,
            revenue: prev.revenue + item.price * item.quantity,
          });
        });
      });
    return products
      .map((p) => ({
        product: p,
        sold: units.get(p.id)?.qty ?? 0,
        revenue: units.get(p.id)?.revenue ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue || Number(b.product.bestSeller) - Number(a.product.bestSeller))
      .slice(0, 5);
  }, [scopedOrders, products, displayZeroActive]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#101828] dark:text-white">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-slate-400">
            Real-time snapshot of revenue, orders, platform fees, and catalog health.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {onUpdateWebsite && (
            <button
              type="button"
              onClick={openStatsModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100 dark:hover:bg-amber-500/20 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Clear Dashboard Statistics
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateSection('products')}
            className="btn-luxury-sweep inline-flex items-center gap-1.5 rounded-xl bg-[#2563FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            Manage Products <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Explicit non-destructive reporting mode indicator */}
      {(displayZeroActive || hasReportingStart) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
          <div>
            <strong>
              {displayZeroActive
                ? 'Display Zero Mode Active'
                : `Reporting from ${new Date(reportingStartMs).toLocaleDateString()}`}
            </strong>
            <span className="ml-1.5 opacity-85">
              — Historical orders ({orders.length}), customers ({customers.length}), products ({products.length}), and payments are fully preserved in PostgreSQL.
            </span>
          </div>
          {onUpdateWebsite && (
            <button
              type="button"
              disabled={savingMode}
              onClick={handleResetFilters}
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-950 disabled:opacity-60"
            >
              {savingMode ? 'Updating...' : 'Reset Dashboard Filters'}
            </button>
          )}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: 'Total Revenue', value: formatINR(animSales), note: 'Excludes cancelled orders' },
          { label: 'Platform Fees', value: formatINR(animFees), note: 'Fixed ₹10/order default', action: 'platform-fee' as AdminSection },
          { label: 'Total Orders', value: String(animOrders), note: `${pendingOrders} pending or processing` },
          { label: 'Total Products', value: String(animProducts), note: displayZeroActive ? 'Display zero active' : `${lowStockCount} low stock (≤10 units)`, action: 'inventory' as AdminSection },
          { label: 'Customers', value: String(animCustomers), note: 'Registered customer accounts' },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: idx * 0.05, ease: LUXURY_EASE }}
            onClick={() => kpi.action && onNavigateSection(kpi.action)}
            className={`rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] p-5 transition-all duration-200 hover:-translate-y-0.5 ${
              kpi.action ? 'cursor-pointer hover:border-[#2563FF]' : ''
            }`}
          >
            <p className="text-xs font-medium text-[#667085] dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#101828] dark:text-white">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs font-medium text-[#2563FF] tabular-nums">{kpi.note}</p>
          </motion.div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-bold text-[#101828] dark:text-white">
              Recent Order Values (INR)
            </h2>
            <span className="text-xs text-[#667085] dark:text-slate-400">
              Hover bars for details
            </span>
          </div>

          {orderBars.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#667085] dark:text-slate-400">
              No orders recorded yet.
            </p>
          ) : (
            <div className="mt-7 flex h-48 items-end gap-3 px-1">
              {orderBars.map((bar, idx) => {
                const isHover = hoveredBar === bar.id;
                return (
                  <div
                    key={bar.id}
                    onMouseEnter={() => setHoveredBar(bar.id)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className="relative flex h-full flex-1 flex-col items-center justify-end gap-2 cursor-pointer"
                  >
                    {isHover && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, ease: LUXURY_EASE }}
                        className="pointer-events-none absolute -top-9 z-10 whitespace-nowrap rounded-lg bg-[#101828] dark:bg-white px-2.5 py-1 text-[10.5px] font-medium text-white dark:text-[#101828] shadow-lg"
                      >
                        {bar.customer} · {formatINR(bar.value)}
                      </motion.div>
                    )}
                    <span className="hidden font-mono-tabular text-[10px] text-[#667085] dark:text-slate-400 sm:inline">
                      {formatINR(bar.value)}
                    </span>
                    <motion.div
                      initial={{ height: 0, opacity: 0.6 }}
                      animate={{ height: `${bar.heightPct}%`, opacity: 1 }}
                      transition={{ duration: 0.65, delay: idx * 0.05, ease: LUXURY_EASE }}
                      className={`w-full max-w-[54px] rounded-t-xl transition-colors duration-300 ${
                        isHover
                          ? 'bg-gradient-to-t from-[#2563FF] to-[#00C8FF] scale-x-105'
                          : 'bg-[#101828] dark:bg-slate-700'
                      }`}
                    />
                    <span className="font-mono-tabular text-[10px] text-[#667085] dark:text-slate-400">
                      {bar.id}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] p-6 lg:col-span-5">
          <h2 className="text-sm font-bold text-[#101828] dark:text-white">
            Revenue Share by Category
          </h2>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0 -rotate-90" aria-label="Category revenue breakdown">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="currentColor"
                className="text-[#EEF3FA] dark:text-slate-800"
                strokeWidth="16"
              />
              {categoryStats.map((seg) => {
                const dash = (seg.share / 100) * circumference;
                const el = (
                  <circle
                    key={seg.name}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={-cumulativeOffset}
                    className="transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                );
                cumulativeOffset += dash;
                return el;
              })}
            </svg>
            <div className="w-full space-y-3">
              {categoryStats.map((row) => (
                <div key={row.name} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate font-medium text-[#101828] dark:text-slate-200">
                      {row.name}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[#667085] dark:text-slate-400 whitespace-nowrap">
                    {row.share}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Orders + Best Sellers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E6ECF5] dark:border-slate-800 px-6 py-4">
            <h2 className="text-sm font-bold text-[#101828] dark:text-white">
              Recent Orders
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('orders')}
              className="text-xs font-semibold text-[#2563FF] hover:underline"
            >
              View all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6ECF5] dark:border-slate-800 bg-[#F5F8FC] dark:bg-slate-900/60 text-[#667085] dark:text-slate-400">
                <tr>
                  <th className="px-6 py-3 font-semibold">Order ID</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5] dark:divide-slate-800">
                {scopedOrders.slice(0, 5).map((ord) => (
                  <tr
                    key={ord.id}
                    className="transition-colors hover:bg-[#F5F8FC] dark:hover:bg-slate-800/40"
                  >
                    <td className="px-6 py-3.5 font-mono-tabular font-semibold text-[#101828] dark:text-white">
                      {ord.id}
                    </td>
                    <td className="px-4 py-3.5 text-[#101828] dark:text-slate-200">
                      {ord.customerName}
                    </td>
                    <td className="px-4 py-3.5 text-[#667085] dark:text-slate-400">{ord.status}</td>
                    <td className="px-6 py-3.5 text-right font-mono-tabular font-semibold text-[#101828] dark:text-white">
                      {formatINR(ord.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E6ECF5] dark:border-slate-800 px-6 py-4">
            <h2 className="text-sm font-bold text-[#101828] dark:text-white">
              Best Selling Products
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('inventory')}
              className="text-xs font-semibold text-[#2563FF] hover:underline"
            >
              Inventory
            </button>
          </div>
          <ul className="divide-y divide-[#E6ECF5] dark:divide-slate-800">
            {bestSellers.map(({ product, sold, revenue }) => (
              <li
                key={product.id}
                className="flex items-center gap-3.5 px-6 py-3 transition-colors hover:bg-[#F5F8FC] dark:hover:bg-slate-800/40"
              >
                <ProductArtwork
                  src={product.image}
                  alt={product.name}
                  artworkKey={product.artworkKey}
                  className="h-10 w-12 shrink-0 rounded-xl bg-[#F5F8FC]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#101828] dark:text-white">
                    {product.name}
                  </p>
                  <p className="text-[11px] text-[#667085] dark:text-slate-400 tabular-nums">
                    {sold} sold · Stock {product.stock}
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#101828] dark:text-white">
                  {formatINR(revenue)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {statsModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={closeStatsModal}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 8 }}
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  onClick={(e) => e.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="clear-dashboard-title"
                  className="w-full max-w-lg max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-[#101828] shadow-2xl"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[#E6ECF5] dark:border-slate-800 px-6 py-4">
                    <div>
                      <h2
                        id="clear-dashboard-title"
                        className="font-display text-xl font-bold text-[#101828] dark:text-white"
                      >
                        Clear Dashboard Statistics
                      </h2>
                      <p className="mt-0.5 text-xs text-[#667085] dark:text-slate-400">
                        Control displayed figures without deleting any real VYRAAN business records.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={closeStatsModal}
                      disabled={savingMode}
                      aria-label="Close modal"
                      className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F5F8FC] hover:text-[#101828] dark:hover:bg-slate-800 dark:hover:text-white disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4 px-6 py-5">
                    <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 p-3 text-xs text-emerald-950 dark:text-emerald-100">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <p>
                        <strong>Your real data stays 100% safe:</strong> Orders ({orders.length}),
                        Customers ({customers.length}), Products ({products.length}), payments, and
                        sales history are <strong>never deleted</strong>.
                      </p>
                    </div>

                    {modalError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10 p-3 text-xs text-red-800 dark:text-red-200"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{modalError}</span>
                      </div>
                    )}

                    {statsStep === 'choose' ? (
                      <div className="space-y-3">
                        <button
                          type="button"
                          disabled={savingMode}
                          onClick={() => {
                            setModalError(null);
                            setConfirmText('');
                            setCountdown(COUNTDOWN_SECONDS);
                            setStatsStep('confirm-clear');
                          }}
                          className="w-full rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left transition-colors hover:border-amber-400 hover:bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:hover:border-amber-400 disabled:opacity-60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#101828] dark:text-white">
                              <EyeOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                              Clear Dashboard Display
                            </span>
                            {displayZeroActive && (
                              <span className="rounded-md bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-500/30 dark:text-amber-100">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-[#475467] dark:text-slate-300">
                            Shows all Dashboard amounts, KPIs, charts, and counts as{' '}
                            <strong>0</strong> while keeping every real record preserved in the
                            database. Requires a 5-second safety countdown and confirmation phrase.
                          </p>
                        </button>

                        <button
                          type="button"
                          disabled={savingMode}
                          onClick={handleResetFilters}
                          className="w-full rounded-xl border border-[#E6ECF5] bg-[#F8FAFC] p-4 text-left transition-colors hover:border-[#2563FF] hover:bg-[#EFF6FF]/60 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-[#2563FF] disabled:opacity-60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#101828] dark:text-white">
                              <RotateCcw className="h-4 w-4 text-[#2563FF]" />
                              Reset Dashboard Filters
                            </span>
                            {savingMode && (
                              <span className="text-[11px] font-semibold text-[#2563FF]">
                                Resetting…
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-[#475467] dark:text-slate-300">
                            Turns off Display Zero mode and clears any custom Reporting Start Date
                            so Dashboard calculations return to full live totals — without deleting
                            any data.
                          </p>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10 p-3.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-amber-950 dark:text-amber-100">
                            <span>Safety countdown before confirming</span>
                            <span className="font-mono-tabular text-sm font-bold">
                              {countdown > 0 ? `${countdown}s` : 'Ready'}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/40">
                            <div
                              className="h-full rounded-full bg-amber-600 dark:bg-amber-400 transition-all duration-1000 ease-linear"
                              style={{
                                width: `${((COUNTDOWN_SECONDS - countdown) / COUNTDOWN_SECONDS) * 100}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="clear-dashboard-confirm-input"
                            className="block text-xs font-semibold text-[#101828] dark:text-white"
                          >
                            Type <span className="font-mono-tabular text-amber-700 dark:text-amber-300">{CONFIRM_PHRASE}</span> to confirm:
                          </label>
                          <input
                            id="clear-dashboard-confirm-input"
                            type="text"
                            autoFocus
                            autoComplete="off"
                            spellCheck={false}
                            value={confirmText}
                            onChange={(e) => setConfirmText(e.target.value)}
                            placeholder={CONFIRM_PHRASE}
                            className="mt-1.5 w-full rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono-tabular text-[#101828] dark:text-white placeholder:text-slate-400 focus:border-[#2563FF] focus:outline-none focus:ring-2 focus:ring-[#2563FF]/20"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingMode}
                            onClick={() => {
                              setStatsStep('choose');
                              setConfirmText('');
                              setModalError(null);
                            }}
                            className="rounded-xl border border-[#D0D5DD] dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#344054] dark:text-slate-200 hover:bg-[#F5F8FC] dark:hover:bg-slate-800 disabled:opacity-50"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            disabled={!canConfirmClear}
                            onClick={handleClearDisplay}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {savingMode
                              ? 'Saving…'
                              : countdown > 0
                                ? `Wait ${countdown}s…`
                                : 'Clear Dashboard Display'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
