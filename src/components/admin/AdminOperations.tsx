import { Calendar, CheckCircle2, Eye, Loader2, MessageSquare, Send, Trash2, Truck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatINR } from '../../data/seed';
import { api } from '../../services/api';
import { Customer, Order, OrderStatus, Product, ProductQuestion, Review } from '../../types';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: ('Pending' | 'Paid' | 'Failed' | 'Refunded')[] = [
  'Pending',
  'Paid',
  'Failed',
  'Refunded',
];

type DatePreset = 'all' | 'today' | 'yesterday' | 'last7' | 'last30' | 'custom';

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOrderLocalDateKey(createdAt: string): string {
  if (!createdAt) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(createdAt.trim())) return createdAt.trim();
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt.slice(0, 10);
  return toLocalDateKey(parsed);
}

function shiftDaysKey(base: Date, deltaDays: number): string {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return toLocalDateKey(copy);
}

/* ==================== ORDERS ADMIN ==================== */
export function AdminOrders({
  orders,
  shiprocketConfigured,
  onUpdateStatus,
  onUpdateTracking,
  onDeleteOrder,
  onRefresh,
  onNotify,
}: {
  orders: Order[];
  shiprocketConfigured?: boolean;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onUpdateTracking: (
    orderId: string,
    patch: { trackingId?: string; courier?: string }
  ) => void;
  onDeleteOrder?: (orderId: string) => void | Promise<void>;
  onRefresh?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [filter, setFilter] = useState<string>('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [inspecting, setInspecting] = useState<Order | null>(null);
  const [savingPatch, setSavingPatch] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingOrder, setDeletingOrder] = useState(false);

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = shiftDaysKey(now, -1);
  const last7StartKey = shiftDaysKey(now, -6);
  const last30StartKey = shiftDaysKey(now, -29);

  const dateCounts = useMemo(() => {
    let today = 0;
    let yesterday = 0;
    let last7 = 0;
    let last30 = 0;
    for (const o of orders) {
      const key = getOrderLocalDateKey(o.createdAt);
      if (key === todayKey) today += 1;
      if (key === yesterdayKey) yesterday += 1;
      if (key >= last7StartKey && key <= todayKey) last7 += 1;
      if (key >= last30StartKey && key <= todayKey) last30 += 1;
    }
    return { today, yesterday, last7, last30 };
  }, [orders, todayKey, yesterdayKey, last7StartKey, last30StartKey]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (filter !== 'All' && o.status !== filter) return false;
      const key = getOrderLocalDateKey(o.createdAt);
      if (datePreset === 'today') return key === todayKey;
      if (datePreset === 'yesterday') return key === yesterdayKey;
      if (datePreset === 'last7') return key >= last7StartKey && key <= todayKey;
      if (datePreset === 'last30') return key >= last30StartKey && key <= todayKey;
      if (datePreset === 'custom') {
        if (customFrom && key < customFrom) return false;
        if (customTo && key > customTo) return false;
        return true;
      }
      return true;
    });
  }, [orders, filter, datePreset, todayKey, yesterdayKey, last7StartKey, last30StartKey, customFrom, customTo]);

  const filteredRevenue = useMemo(
    () => filtered.filter((o) => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0),
    [filtered]
  );

  const activeRangeLabel = useMemo(() => {
    if (datePreset === 'today') return `Today (${todayKey})`;
    if (datePreset === 'yesterday') return `Yesterday (${yesterdayKey})`;
    if (datePreset === 'last7') return `Last 7 Days (${last7StartKey} to ${todayKey})`;
    if (datePreset === 'last30') return `Last 30 Days (${last30StartKey} to ${todayKey})`;
    if (datePreset === 'custom') {
      if (customFrom && customTo) return `${customFrom} to ${customTo}`;
      if (customFrom) return `From ${customFrom}`;
      if (customTo) return `Up to ${customTo}`;
      return 'Custom Date Range';
    }
    return 'All Time';
  }, [datePreset, todayKey, yesterdayKey, last7StartKey, last30StartKey, customFrom, customTo]);

  const selectDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'custom' && !customFrom && !customTo) {
      setCustomFrom(todayKey);
      setCustomTo(todayKey);
    }
  };

  const resetFilters = () => {
    setFilter('All');
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
  };

  const hasActiveFilter = filter !== 'All' || datePreset !== 'all';

  const handleSaveOrderDetails = async (ord: Order) => {
    setSavingPatch(true);
    setDispatchError(null);
    try {
      await api.adminUpdateOrder(ord.id, {
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        courier: ord.courier ?? '',
        trackingId: ord.trackingId ?? '',
        estimatedDelivery: ord.estimatedDelivery ?? '',
      });
      onUpdateTracking(ord.id, { courier: ord.courier, trackingId: ord.trackingId });
      onRefresh?.();
      onNotify(`Saved shipping & payment details for ${ord.id}.`);
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : 'Unable to save order changes.');
    } finally {
      setSavingPatch(false);
    }
  };

  const handleShiprocketDispatch = async (ord: Order) => {
    setDispatchingId(ord.id);
    setDispatchError(null);
    try {
      const res = await api.adminShiprocketCreate(ord.id);
      setInspecting((prev) =>
        prev && prev.id === ord.id
          ? {
              ...prev,
              status: 'Shipped',
              courier: res.courier,
              trackingId: res.trackingId,
            }
          : prev
      );
      onRefresh?.();
      onNotify(`Shiprocket shipment created for ${ord.id} (${res.trackingId}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Shiprocket dispatch failed.';
      setDispatchError(msg);
      onNotify(msg);
    } finally {
      setDispatchingId(null);
    }
  };

  return (
    <div className="space-y-5 animate-vyraan-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Orders</h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Manage customer orders, payment status, courier AWB tracking, and Shiprocket dispatch.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-10 rounded-lg border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 text-xs font-medium self-start sm:self-auto"
        >
          <option value="All">All Statuses ({orders.length})</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Date Filter Bar */}
      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667085] dark:text-zinc-400 mr-1">
              <Calendar className="h-3.5 w-3.5 text-[#2563FF]" /> Date Filter:
            </span>
            {(
              [
                { id: 'all', label: `All (${orders.length})` },
                { id: 'today', label: `Today (${dateCounts.today})` },
                { id: 'yesterday', label: `Yesterday (${dateCounts.yesterday})` },
                { id: 'last7', label: `Last 7 Days (${dateCounts.last7})` },
                { id: 'last30', label: `Last 30 Days (${dateCounts.last30})` },
                { id: 'custom', label: 'Date Range' },
              ] as { id: DatePreset; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => selectDatePreset(btn.id)}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  datePreset === btn.id
                    ? 'bg-[#101828] dark:bg-[#2563FF] text-white'
                    : 'border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-200 hover:border-[#2563FF]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#2563FF] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 border-t border-[#E6ECF5] dark:border-zinc-800 pt-3">
            <div>
              <label
                htmlFor="orders-from-date"
                className="block text-[11px] font-medium text-[#667085] dark:text-zinc-400"
              >
                From Date
              </label>
              <input
                id="orders-from-date"
                type="date"
                value={customFrom}
                max={customTo || todayKey}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="mt-1 h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs text-[#101828] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="orders-to-date"
                className="block text-[11px] font-medium text-[#667085] dark:text-zinc-400"
              >
                To Date
              </label>
              <input
                id="orders-to-date"
                type="date"
                value={customTo}
                min={customFrom || undefined}
                max={todayKey}
                onChange={(e) => setCustomTo(e.target.value)}
                className="mt-1 h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs text-[#101828] dark:text-zinc-100"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] dark:border-zinc-800 pt-2.5 text-xs text-[#667085] dark:text-zinc-400">
          <span>
            Showing <strong className="text-[#101828] dark:text-zinc-100">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'order' : 'orders'} for{' '}
            <strong className="text-[#101828] dark:text-zinc-100">{activeRangeLabel}</strong>
            {filter !== 'All' ? ` · Status: ${filter}` : ''}
          </span>
          <span className="font-mono-tabular font-semibold text-[#101828] dark:text-zinc-100">
            Total Revenue (excl. cancelled): {formatINR(filteredRevenue)}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#667085] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Order ID</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#667085] dark:text-zinc-400">
                    No orders found for <strong className="text-[#101828] dark:text-zinc-200">{activeRangeLabel}</strong>
                    {filter !== 'All' ? ` with status "${filter}"` : ''}.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#F5F8FC] dark:hover:bg-zinc-800/40">
                    <td className="px-4 py-3 font-mono-tabular font-semibold text-[#101828] dark:text-zinc-100">
                      {ord.id}
                      {ord.trackingId && (
                        <p className="text-[10px] font-normal text-[#2563FF]">{ord.trackingId}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#101828] dark:text-zinc-100">{ord.customerName}</p>
                      <p className="text-[11px] text-[#667085] dark:text-zinc-400">
                        {ord.address.city} · {ord.items.reduce((s, i) => s + i.quantity, 0)} items
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#101828] dark:text-zinc-100">{ord.paymentMethod}</p>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          ord.paymentStatus === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                            : ord.paymentStatus === 'Failed'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                              : ord.paymentStatus === 'Refunded'
                                ? 'bg-slate-100 text-slate-700 dark:bg-zinc-700 dark:text-zinc-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                        }`}
                      >
                        {ord.paymentStatus ?? 'Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[#667085] dark:text-zinc-400">
                      <p>{getOrderLocalDateKey(ord.createdAt)}</p>
                      {ord.createdAt.length > 10 && !Number.isNaN(new Date(ord.createdAt).getTime()) && (
                        <p className="text-[10px] text-[#98A2B3]">
                          {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-medium text-[#101828] dark:text-zinc-100">
                      {formatINR(ord.total)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={ord.status}
                        onChange={(e) => {
                          onUpdateStatus(ord.id, e.target.value as OrderStatus);
                          onNotify(`${ord.id} marked as ${e.target.value}.`);
                        }}
                        aria-label={`Update status for ${ord.id}`}
                        className="h-8 rounded-md border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 text-xs font-medium text-[#101828] dark:text-zinc-100"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchError(null);
                            setInspecting(ord);
                          }}
                          aria-label={`Inspect ${ord.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E6ECF5] dark:border-zinc-700 px-2.5 py-1.5 text-[11px] font-semibold text-[#101828] dark:text-zinc-100 hover:border-[#2563FF]"
                        >
                          <Eye className="h-3.5 w-3.5" /> Manage
                        </button>
                        {onDeleteOrder && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ord.id)}
                            aria-label={`Delete ${ord.id}`}
                            className="inline-flex items-center justify-center rounded-md border border-[#E6ECF5] dark:border-zinc-700 p-1.5 text-[#667085] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl animate-modal-pop space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#E6ECF5] dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#101828] dark:text-zinc-100 font-mono-tabular">
                  {inspecting.id}
                </h2>
                <p className="text-[#667085] dark:text-zinc-400">
                  Placed {inspecting.createdAt.slice(0, 10)}
                </p>
              </div>
              <button type="button" onClick={() => setInspecting(null)} aria-label="Close">
                <X className="h-4 w-4 text-[#667085] dark:text-zinc-400" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="font-semibold text-[#101828] dark:text-zinc-100">Customer &amp; Address</p>
                <p className="mt-1 text-[#101828] dark:text-zinc-100">{inspecting.customerName}</p>
                <p className="text-[#667085] dark:text-zinc-400">{inspecting.email}</p>
                <p className="text-[#667085] dark:text-zinc-400 tabular-nums">{inspecting.mobile}</p>
                <p className="mt-1 text-[#667085] dark:text-zinc-400">
                  {inspecting.address.street}, {inspecting.address.city},{' '}
                  {inspecting.address.state} {inspecting.address.pincode}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#101828] dark:text-zinc-100">Payment Summary</p>
                <p className="mt-1 text-[#667085] dark:text-zinc-400">
                  Method: {inspecting.paymentMethod}
                </p>
                {inspecting.razorpayOrderId && (
                  <p className="font-mono-tabular text-[11px] text-[#667085] dark:text-zinc-400">
                    Razorpay Order ID: {inspecting.razorpayOrderId}
                  </p>
                )}
                {inspecting.razorpayPaymentId && (
                  <p className="font-mono-tabular text-[11px] text-emerald-700 dark:text-emerald-400">
                    Razorpay Payment ID: {inspecting.razorpayPaymentId}
                  </p>
                )}
                {inspecting.upiTxnId && (
                  <p className="font-mono-tabular text-[11px] text-[#667085] dark:text-zinc-400">
                    Legacy UTR: {inspecting.upiTxnId}
                  </p>
                )}
                <p className="text-[#667085] dark:text-zinc-400">Status: {inspecting.status}</p>
                {inspecting.couponCode && (
                  <p className="mt-1 text-[#15803D]">Coupon: {inspecting.couponCode}</p>
                )}
              </div>
            </div>
            <div className="border-t border-[#E6ECF5] dark:border-zinc-800 pt-3 space-y-2">
              {inspecting.items.map((item) => (
                <div key={`${item.productId}-${item.variant ?? ''}`} className="flex justify-between tabular-nums">
                  <span>
                    {item.quantity}× {item.name}
                    {item.variant ? ` (${item.variant})` : ''}
                  </span>
                  <span className="font-medium">{formatINR(item.price * item.quantity)}</span>
                </div>
              ))}
              <div className="border-t border-[#E6ECF5] dark:border-zinc-800 pt-2 space-y-1 text-[#667085] dark:text-zinc-400 tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(inspecting.subtotal)}</span>
                </div>
                {inspecting.discount > 0 && (
                  <div className="flex justify-between text-[#15803D]">
                    <span>Discount</span>
                    <span>−{formatINR(inspecting.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping</span>
                  <span>{inspecting.shipping === 0 ? 'Free' : formatINR(inspecting.shipping)}</span>
                </div>
                <div className="flex justify-between font-medium text-[#101828] dark:text-zinc-200">
                  <span>Platform Fee</span>
                  <span>{formatINR(inspecting.platformFee ?? 10)}</span>
                </div>
                {Boolean(inspecting.taxAmount) && (
                  <div className="flex justify-between">
                    <span>Estimated GST Included</span>
                    <span>{formatINR(inspecting.taxAmount ?? 0)}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between border-t border-[#E6ECF5] dark:border-zinc-800 pt-2.5 text-sm font-semibold text-[#101828] dark:text-zinc-100 tabular-nums">
                <span>Total</span>
                <span>{formatINR(inspecting.total)}</span>
              </div>
              {inspecting.policyAcknowledged !== undefined && (
                <p className="text-[11px] text-[#667085] dark:text-zinc-400">
                  Return Policy Acknowledged: {inspecting.policyAcknowledged ? 'Yes' : 'No'}
                </p>
              )}
            </div>

            <div className="border-t border-[#E6ECF5] dark:border-zinc-800 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-[#667085] dark:text-zinc-400">Payment Status</label>
                <select
                  value={inspecting.paymentStatus ?? 'Pending'}
                  onChange={(e) =>
                    setInspecting({
                      ...inspecting,
                      paymentStatus: e.target.value as Order['paymentStatus'],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 text-xs text-[#101828] dark:text-zinc-100"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#667085] dark:text-zinc-400">Estimated Delivery</label>
                <input
                  value={inspecting.estimatedDelivery ?? ''}
                  onChange={(e) =>
                    setInspecting({ ...inspecting, estimatedDelivery: e.target.value })
                  }
                  placeholder="e.g. 2026-12-31 or 3-5 days"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 text-xs text-[#101828] dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#667085] dark:text-zinc-400">Courier Partner</label>
                <input
                  value={inspecting.courier ?? ''}
                  onChange={(e) => setInspecting({ ...inspecting, courier: e.target.value })}
                  placeholder="e.g. Delhivery / BlueDart"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 text-xs text-[#101828] dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[#667085] dark:text-zinc-400">AWB / Tracking ID</label>
                <input
                  value={inspecting.trackingId ?? ''}
                  onChange={(e) => setInspecting({ ...inspecting, trackingId: e.target.value })}
                  placeholder="AWB-892104"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 font-mono-tabular text-xs text-[#101828] dark:text-zinc-100"
                />
              </div>
            </div>

            {dispatchError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-3 text-[11px] text-amber-900 dark:text-amber-200">
                {dispatchError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6ECF5] dark:border-zinc-800 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dispatchingId === inspecting.id}
                  onClick={() => handleShiprocketDispatch(inspecting)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563FF]/40 bg-[#EFF6FF] dark:bg-[#2563FF]/15 px-3.5 py-2 text-xs font-semibold text-[#2563FF] hover:bg-[#DBEAFE] disabled:opacity-60"
                >
                  {dispatchingId === inspecting.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Truck className="h-3.5 w-3.5" />
                  )}
                  {shiprocketConfigured ? 'Create Shiprocket Shipment' : 'Dispatch via Shiprocket'}
                </button>
                {onDeleteOrder && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(inspecting.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Order
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={savingPatch}
                onClick={() => handleSaveOrderDetails(inspecting)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {savingPatch && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Order Details
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteId && onDeleteOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#101828] dark:text-zinc-100">
              Delete Order {confirmDeleteId}?
            </h3>
            <p className="text-xs text-[#667085] dark:text-zinc-400">
              This permanently removes the order, its items, and linked payment logs from PostgreSQL.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingOrder}
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 px-3.5 py-2 text-xs font-semibold text-[#101828] dark:text-zinc-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingOrder}
                onClick={async () => {
                  const id = confirmDeleteId;
                  setDeletingOrder(true);
                  try {
                    await onDeleteOrder(id);
                    if (inspecting?.id === id) setInspecting(null);
                    setConfirmDeleteId(null);
                    onNotify(`Order ${id} permanently deleted.`);
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'Failed to delete order.');
                  } finally {
                    setDeletingOrder(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingOrder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== CUSTOMERS ADMIN ==================== */
export function AdminCustomers({
  customers,
  orders,
  onRefresh,
  onNotify,
}: {
  customers: Customer[];
  orders: Order[];
  onRefresh?: () => void;
  onNotify?: (msg: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleStatus = async (c: Customer) => {
    const numId = Number(c.id);
    if (!Number.isFinite(numId)) return;
    const nextStatus = c.status === 'Suspended' ? 'Active' : 'Suspended';
    setBusyId(c.id);
    try {
      await api.adminUpdateCustomerStatus(numId, nextStatus);
      onRefresh?.();
      onNotify?.(`${c.name} marked as ${nextStatus}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update customer status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 animate-vyraan-in">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Customers</h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Directory of registered shoppers, cumulative spend, and account status controls.
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#667085] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 text-right font-medium">Orders</th>
                <th className="px-4 py-3 text-right font-medium">Total Spend</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#667085] dark:text-zinc-400">
                    No customer accounts registered yet.
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const cOrders = orders.filter(
                    (o) => o.customerId === c.id || o.email.toLowerCase() === c.email.toLowerCase()
                  );
                  const spend = cOrders
                    .filter((o) => o.status !== 'Cancelled')
                    .reduce((s, o) => s + o.total, 0);
                  const suspended = c.status === 'Suspended';
                  return (
                    <tr key={c.id} className="hover:bg-[#F5F8FC] dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3 font-semibold text-[#101828] dark:text-zinc-100">{c.name}</td>
                      <td className="px-4 py-3 text-[#667085] dark:text-zinc-400">{c.email}</td>
                      <td className="px-4 py-3 font-mono-tabular text-[#667085] dark:text-zinc-400">{c.joinedAt}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular">{cOrders.length}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-medium text-[#101828] dark:text-zinc-100">
                        {formatINR(spend)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            suspended
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                          }`}
                        >
                          {suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => toggleStatus(c)}
                          className="rounded-md border border-[#E6ECF5] dark:border-zinc-700 px-2.5 py-1 text-[11px] font-semibold text-[#101828] dark:text-zinc-100 hover:border-[#2563FF] disabled:opacity-60"
                        >
                          {suspended ? 'Activate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==================== REVIEWS & Q&A ADMIN ==================== */
export function AdminReviews({
  reviews,
  products,
  questions = [],
  onToggleStatus,
  onDelete,
  onRefresh,
  onNotify,
}: {
  reviews: Review[];
  products: Product[];
  questions?: ProductQuestion[];
  onToggleStatus: (id: string) => void;
  onDelete: (id: string) => void;
  onRefresh?: () => void;
  onNotify?: (msg: string) => void;
}) {
  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const saveReviewReply = async (rev: Review) => {
    const reply = (replyDrafts[rev.id] ?? rev.adminReply ?? '').trim();
    setBusyKey(`rev-${rev.id}`);
    try {
      await api.adminModerateReview(Number(rev.id), rev.status, reply);
      onRefresh?.();
      onNotify?.('Review reply saved.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to save reply.');
    } finally {
      setBusyKey(null);
    }
  };

  const submitAnswer = async (q: ProductQuestion) => {
    const answer = (answerDrafts[q.id] ?? q.answer ?? '').trim();
    if (!answer) return;
    setBusyKey(`q-${q.id}`);
    try {
      await api.adminAnswerQuestion(Number(q.id), answer);
      setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }));
      onRefresh?.();
      onNotify?.('Answer published to product page.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to save answer.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8 animate-vyraan-in">
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
            Reviews &amp; Q&amp;A
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Moderate verified customer reviews, post official replies, and answer product questions.
          </p>
        </div>

        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-[#667085] dark:text-zinc-400">
              No reviews submitted yet.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs text-[#667085] dark:text-zinc-400">
                      {prodMap.get(rev.productId) ?? 'Product'} · {rev.date} · {rev.rating}★
                      {rev.verifiedPurchase && (
                        <span className="ml-2 inline-flex items-center gap-1 text-emerald-600 font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Verified Purchase
                        </span>
                      )}
                      {typeof rev.helpfulCount === 'number' && rev.helpfulCount > 0 && (
                        <span className="ml-2">· {rev.helpfulCount} helpful</span>
                      )}
                    </p>
                    <p className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
                      {rev.customerName}
                      {rev.title ? ` — ${rev.title}` : ''}
                    </p>
                    <p className="text-sm text-[#667085] dark:text-zinc-400">{rev.comment}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(rev.id)}
                      className={`rounded-lg border px-3 py-1.5 font-semibold ${
                        rev.status === 'Approved'
                          ? 'border-[#15803D]/30 text-[#15803D]'
                          : 'border-[#E6ECF5] text-[#667085] dark:text-zinc-400'
                      }`}
                    >
                      {rev.status === 'Approved' ? 'Approved (Hide)' : 'Hidden (Approve)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(rev.id)}
                      className="rounded-md p-1.5 text-[#667085] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                      aria-label="Delete review"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center border-t border-[#E6ECF5] dark:border-zinc-800 pt-3">
                  <input
                    value={replyDrafts[rev.id] ?? rev.adminReply ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    placeholder="Write an official VYRAAN reply..."
                    className="h-9 flex-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs text-[#101828] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `rev-${rev.id}`}
                    onClick={() => saveReviewReply(rev)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" /> Save Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Product Q&A Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-[#2563FF]" />
          <h2 className="font-display text-2xl font-semibold text-[#101828] dark:text-zinc-100">
            Product Questions ({questions.length})
          </h2>
        </div>

        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-[#667085] dark:text-zinc-400">
              No customer questions yet.
            </div>
          ) : (
            questions.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 text-xs"
              >
                <div>
                  <p className="text-[#667085] dark:text-zinc-400">
                    {prodMap.get(q.productId) ?? 'Product'} · {q.customerName} · {q.date}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#101828] dark:text-zinc-100">
                    Q: {q.question}
                  </p>
                  {q.answer && (
                    <p className="mt-1.5 rounded-lg bg-[#F5F8FC] dark:bg-zinc-800 p-2.5 text-[#101828] dark:text-zinc-200">
                      <strong>A ({q.answeredBy || 'VYRAAN Team'}):</strong> {q.answer}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={answerDrafts[q.id] ?? ''}
                    onChange={(e) =>
                      setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder={q.answer ? 'Update answer...' : 'Write official answer...'}
                    className="h-9 flex-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs text-[#101828] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `q-${q.id}`}
                    onClick={() => submitAnswer(q)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#2563FF] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    Publish Answer
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
