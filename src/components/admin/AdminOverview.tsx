import { ArrowUpRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { formatINR } from '../../data/seed';
import { useCountUp } from '../../hooks/useMotion';
import { AdminSection, Category, Customer, Order, Product, WebsiteSettings } from '../../types';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ProductArtwork } from '../ui/ProductArtwork';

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

  const handleResetFilters = async () => {
    if (!onUpdateWebsite) return;
    setSavingMode(true);
    try {
      await onUpdateWebsite({ dashboardDisplayZero: false, dashboardReportingStartAt: null });
      onNotify?.('Dashboard filters reset to full live totals.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset dashboard filters.';
      onNotify?.(msg, 'error');
    } finally {
      setSavingMode(false);
    }
  };

  const displayZeroActive = Boolean(website?.dashboardDisplayZero);
  const rawReportingStart = website?.dashboardReportingStartAt || null;
  const reportingStartMs = rawReportingStart ? Date.parse(rawReportingStart) : NaN;
  const hasReportingStart = Number.isFinite(reportingStartMs);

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
        <button
          type="button"
          onClick={() => onNavigateSection('products')}
          className="btn-luxury-sweep inline-flex items-center gap-1.5 rounded-xl bg-[#2563FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] self-start sm:self-auto whitespace-nowrap"
        >
          Manage Products <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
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
    </div>
  );
}
