import { Bell, Download, Loader2, RotateCcw, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { formatINR } from '../../data/seed';
import { api } from '../../services/api';
import {
  AdminSection,
  Category,
  Order,
  Product,
  ReturnRequest,
  SupportTicket,
  WebsiteSettings,
} from '../../types';

/* ==================== RETURNS & REFUNDS ADMIN ==================== */
export function AdminReturnsRefunds({
  mode,
  returns,
  onUpdateStatus,
  onRefresh,
  onNotify,
}: {
  mode: 'returns' | 'refunds';
  returns: ReturnRequest[];
  onUpdateStatus: (id: string, status: ReturnRequest['status']) => void;
  onRefresh?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = useMemo(
    () =>
      mode === 'refunds'
        ? returns.filter((r) => r.type === 'Refund' || r.status === 'Approved' || r.status === 'Refunded')
        : returns,
    [returns, mode]
  );

  const handleSave = async (r: ReturnRequest, nextStatus: ReturnRequest['status']) => {
    const raw = amountDrafts[r.id];
    const refundAmount = raw !== undefined ? Math.max(0, Number(raw) || 0) : r.amount;
    setBusyId(r.id);
    try {
      await api.adminUpdateComplaint(r.id, nextStatus, refundAmount);
      onUpdateStatus(r.id, nextStatus);
      onRefresh?.();
      onNotify(`${r.id} updated (${nextStatus}, refund ${formatINR(refundAmount)}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update complaint.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 animate-vyraan-in">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
          {mode === 'refunds' ? 'Refunds Queue' : 'Returns & Complaints'}
        </h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Review consumer-protection complaints submitted from Account → Orders and set refund amounts.
        </p>
      </div>

      <div className="space-y-3">
        {list.length === 0 ? (
          <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center text-xs text-[#667085] dark:text-zinc-400">
            No {mode} items in queue right now.
          </div>
        ) : (
          list.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-3 rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] dark:bg-[#2563FF]/15 text-[#2563FF]">
                  <RotateCcw className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-mono-tabular text-[11px] text-[#667085] dark:text-zinc-400">
                    {r.id} · Order {r.orderId} · {r.createdAt}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#101828] dark:text-zinc-100">
                    {r.type}: {r.productName}
                  </p>
                  <p className="text-xs text-[#667085] dark:text-zinc-400">
                    {r.customerName} — {r.reason}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                <label className="text-[11px] text-[#667085] dark:text-zinc-400">Refund ₹</label>
                <input
                  type="number"
                  min={0}
                  value={amountDrafts[r.id] ?? String(r.amount)}
                  onChange={(e) =>
                    setAmountDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                  }
                  className="h-9 w-24 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 font-mono-tabular text-xs font-semibold text-[#101828] dark:text-zinc-100"
                />
                <select
                  disabled={busyId === r.id}
                  value={r.status}
                  onChange={(e) =>
                    handleSave(r, e.target.value as ReturnRequest['status'])
                  }
                  className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs font-semibold text-[#101828] dark:text-zinc-100"
                >
                  <option value="Requested">Requested</option>
                  <option value="Approved">Approved</option>
                  <option value="Refunded">Refunded</option>
                  <option value="Rejected">Rejected</option>
                </select>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => handleSave(r, r.status)}
                  className="h-9 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-3 text-xs font-semibold text-white disabled:opacity-60"
                >
                  Save
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  aria-label={`Delete complaint ${r.id}`}
                  onClick={async () => {
                    setBusyId(r.id);
                    try {
                      await api.adminDeleteComplaint(r.id);
                      onRefresh?.();
                      onNotify(`Complaint ${r.id} deleted.`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Unable to delete complaint.');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6ECF5] dark:border-zinc-700 text-[#667085] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/15 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ==================== NOTIFICATIONS, BROADCAST & SUPPORT QUEUE ==================== */
export function AdminNotifications({
  orders,
  products,
  returns,
  tickets,
  onNavigateSection,
  onRefresh,
  onNotify,
}: {
  orders: Order[];
  products: Product[];
  returns: ReturnRequest[];
  tickets: SupportTicket[];
  onNavigateSection: (s: AdminSection) => void;
  onRefresh?: () => void;
  onNotify?: (msg: string) => void;
}) {
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, SupportTicket['status']>>({});
  const [busyTicket, setBusyTicket] = useState<string | null>(null);

  const items = useMemo(() => {
    const out: { id: string; group: string; title: string; detail: string; section: AdminSection }[] = [];
    orders
      .filter((o) => o.status === 'Pending' || o.status === 'Confirmed')
      .forEach((o) =>
        out.push({
          id: `o-${o.id}`,
          group: 'Orders',
          title: `Order ${o.id} awaits dispatch`,
          detail: `${o.customerName} · ${formatINR(o.total)} (${o.status})`,
          section: 'orders',
        })
      );
    returns
      .filter((r) => r.status === 'Requested')
      .forEach((r) =>
        out.push({
          id: `r-${r.id}`,
          group: 'Returns',
          title: `${r.type} request ${r.id}`,
          detail: `${r.customerName} — ${r.reason}`,
          section: 'returns',
        })
      );
    products
      .filter((p) => p.stock <= 10)
      .forEach((p) =>
        out.push({
          id: `p-${p.id}`,
          group: 'Inventory',
          title: `Low stock alert: ${p.sku}`,
          detail: `${p.name} — ${p.stock} left`,
          section: 'inventory',
        })
      );
    return out;
  }, [orders, products, returns]);

  const handleBroadcast = async (e: FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMessage.trim()) return;
    setBroadcasting(true);
    try {
      await api.adminBroadcast(bTitle.trim(), bMessage.trim());
      setBTitle('');
      setBMessage('');
      onNotify?.('Broadcast announcement sent to all customer notifications.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to send broadcast.');
    } finally {
      setBroadcasting(false);
    }
  };

  const handleSaveTicket = async (t: SupportTicket) => {
    const nextStatus = statusDrafts[t.id] ?? t.status;
    const reply = (replyDrafts[t.id] ?? t.adminReply ?? '').trim();
    setBusyTicket(t.id);
    try {
      await api.adminUpdateTicket(t.id, nextStatus, reply);
      onRefresh?.();
      onNotify?.(`Ticket ${t.id} updated to ${nextStatus}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusyTicket(null);
    }
  };

  return (
    <div className="space-y-8 animate-vyraan-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
            Notifications &amp; Support Desk
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Broadcast announcements to shoppers, respond to support tickets, and monitor operational alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await api.adminClearNotifications();
              onRefresh?.();
              onNotify?.('All saved notifications cleared from PostgreSQL.');
            } catch (err) {
              onNotify?.(err instanceof Error ? err.message : 'Unable to clear notifications.');
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear Saved Notifications
        </button>
      </div>

      {/* Broadcast Notification */}
      <form
        onSubmit={handleBroadcast}
        className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 text-xs"
      >
        <p className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
          Broadcast Store Notification
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            value={bTitle}
            onChange={(e) => setBTitle(e.target.value)}
            placeholder="Title (e.g. Festive Offer Live)"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-[#101828] dark:text-zinc-100"
          />
          <input
            required
            value={bMessage}
            onChange={(e) => setBMessage(e.target.value)}
            placeholder="Announcement message shown in customer alerts"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-[#101828] dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={broadcasting}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#2563FF] px-4 font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {broadcasting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send Broadcast
          </button>
        </div>
      </form>

      {/* Support Tickets */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
          Customer Support Tickets ({tickets.length})
        </h2>
        {tickets.length === 0 ? (
          <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-[#667085] dark:text-zinc-400">
            No support tickets submitted yet.
          </div>
        ) : (
          tickets.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono-tabular text-[11px] text-[#667085] dark:text-zinc-400">
                    {t.id} · {t.createdAt} {t.orderId ? `· Order ${t.orderId}` : ''}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#101828] dark:text-zinc-100">
                    {t.topic} — {t.name} ({t.email})
                  </p>
                  <p className="mt-1 text-[#667085] dark:text-zinc-400">{t.message}</p>
                </div>
                <select
                  value={statusDrafts[t.id] ?? t.status}
                  onChange={(e) =>
                    setStatusDrafts((prev) => ({
                      ...prev,
                      [t.id]: e.target.value as SupportTicket['status'],
                    }))
                  }
                  className="h-8 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-2.5 text-xs font-semibold text-[#101828] dark:text-zinc-100"
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                  onChange={(e) =>
                    setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                  }
                  placeholder="Write reply to customer ticket..."
                  className="h-9 flex-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-xs text-[#101828] dark:text-zinc-100"
                />
                <button
                  type="button"
                  disabled={busyTicket === t.id}
                  onClick={() => handleSaveTicket(t)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 text-xs font-semibold text-white disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" /> Update Ticket
                </button>
                <button
                  type="button"
                  disabled={busyTicket === t.id}
                  aria-label={`Delete ticket ${t.id}`}
                  onClick={async () => {
                    setBusyTicket(t.id);
                    try {
                      await api.adminDeleteTicket(t.id);
                      onRefresh?.();
                      onNotify?.(`Ticket ${t.id} deleted.`);
                    } catch (err) {
                      onNotify?.(err instanceof Error ? err.message : 'Unable to delete ticket.');
                    } finally {
                      setBusyTicket(null);
                    }
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6ECF5] dark:border-zinc-700 text-[#667085] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/15 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Operational Alerts */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
          Operational Alerts ({items.length})
        </h2>
        {items.length === 0 ? (
          <p className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center text-xs text-[#667085] dark:text-zinc-400">
            No pending operational alerts.
          </p>
        ) : (
          items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onNavigateSection(n.section)}
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-left hover:border-[#2563FF] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Bell className="h-4 w-4 text-[#2563FF] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#101828] dark:text-zinc-100 truncate">
                    {n.title}
                  </p>
                  <p className="text-[11px] text-[#667085] dark:text-zinc-400 truncate">{n.detail}</p>
                </div>
              </div>
              <span className="rounded-full bg-[#F5F8FC] dark:bg-zinc-800 px-3 py-1 text-[10px] font-bold text-[#667085] dark:text-zinc-300 shrink-0">
                {n.group}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ==================== REPORTS, ANALYTICS & AUDIT LOGS ==================== */
export function AdminReports({
  orders,
  products,
  categories,
  returns,
  website,
  onNotify,
}: {
  orders: Order[];
  products: Product[];
  categories: Category[];
  returns: ReturnRequest[];
  website?: WebsiteSettings;
  onNotify: (msg: string) => void;
}) {
  const [analytics, setAnalytics] = useState<{
    revenue: number;
    platformFees: number;
    refundsTotal: number;
    avgOrderValue: number;
    totalOrders: number;
    cancelledOrders: number;
    totalCustomers: number;
    lowStockCount: number;
    topSearches: { query: string; searches: number; avgResults: number }[];
    zeroResultSearches: { query: string; searches: number; avgResults: number }[];
    displayZeroActive?: boolean;
    reportingStartAt?: string | null;
    historical?: {
      revenue: number;
      platformFees: number;
      refundsTotal: number;
      totalOrders: number;
      totalCustomers: number;
    };
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    { id: number; adminUid: string; action: string; entityType: string; entityId: string; createdAt: string }[]
  >([]);

  const displayZeroActive = Boolean(website?.dashboardDisplayZero ?? analytics?.displayZeroActive);
  const reportingStartAt = website?.dashboardReportingStartAt ?? analytics?.reportingStartAt ?? null;
  const reportingStartMs = reportingStartAt ? Date.parse(reportingStartAt) : NaN;
  const hasReportingStart = Number.isFinite(reportingStartMs);

  useEffect(() => {
    void api
      .adminAnalytics()
      .then((res) => setAnalytics(res))
      .catch(() => {});
    void api
      .adminAuditLogs()
      .then((res) => setAuditLogs(res.logs.slice(0, 20)))
      .catch(() => {});
  }, [orders.length, returns.length, website?.dashboardDisplayZero, website?.dashboardReportingStartAt]);

  const validOrders = useMemo(() => {
    if (displayZeroActive) return [];
    const base = orders.filter((o) => o.status !== 'Cancelled');
    if (!hasReportingStart) return base;
    return base.filter((o) => new Date(o.createdAt).getTime() >= reportingStartMs);
  }, [orders, displayZeroActive, hasReportingStart, reportingStartMs]);

  const fallbackRevenue = useMemo(
    () => validOrders.reduce((s, o) => s + o.total, 0),
    [validOrders]
  );
  const totalRevenue = displayZeroActive ? 0 : (analytics?.revenue ?? fallbackRevenue);
  const avgOrder = displayZeroActive
    ? 0
    : (analytics?.avgOrderValue ??
      (validOrders.length > 0 ? Math.round(fallbackRevenue / validOrders.length) : 0));
  const refundedTotal = displayZeroActive
    ? 0
    : (analytics?.refundsTotal ??
      returns.filter((r) => r.status === 'Refunded').reduce((s, r) => s + r.amount, 0));

  const catBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    validOrders.forEach((o) => {
      o.items.forEach((i) => {
        const prod = products.find((p) => p.id === i.productId);
        const cat = categories.find((c) => c.id === prod?.categoryId)?.name ?? 'Other';
        map.set(cat, (map.get(cat) ?? 0) + i.price * i.quantity);
      });
    });
    return Array.from(map.entries()).map(([name, revenue]) => ({ name, revenue }));
  }, [validOrders, products, categories]);

  const exportCsv = async () => {
    try {
      await api.adminExportOrdersCsv();
      onNotify('Orders CSV exported from database.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to export CSV.');
    }
  };

  return (
    <div className="space-y-6 animate-vyraan-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
            Analytics &amp; Reports
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Live database metrics, search insights, audit trail, and CSV exports.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 py-2.5 text-xs font-semibold text-white self-start sm:self-auto"
        >
          <Download className="h-4 w-4" /> Export Orders CSV
        </button>
      </div>

      {(displayZeroActive || hasReportingStart) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-950 dark:text-amber-100">
          <strong>
            {displayZeroActive
              ? 'Display Zero Mode Active'
              : `Reporting from ${new Date(reportingStartMs).toLocaleDateString()}`}
          </strong>
          {analytics?.historical ? (
            <span className="ml-1.5 opacity-85">
              — Historical records preserved untouched ({analytics.historical.totalOrders} orders, {formatINR(analytics.historical.revenue)} revenue).
            </span>
          ) : (
            <span className="ml-1.5 opacity-85">— Historical records preserved untouched.</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Net Revenue', val: formatINR(totalRevenue) },
          { label: 'Avg. Order Value', val: formatINR(avgOrder) },
          { label: 'Platform Fees', val: formatINR(displayZeroActive ? 0 : (analytics?.platformFees ?? 0)) },
          { label: 'Refunds Completed', val: formatINR(refundedTotal) },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
          >
            <p className="text-[11px] font-medium text-[#667085] dark:text-zinc-400">{k.label}</p>
            <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#101828] dark:text-zinc-100">
              {k.val}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Category Revenue Breakdown
          </h2>
          <div className="mt-4 space-y-3">
            {catBreakdown.length === 0 ? (
              <p className="text-xs text-[#667085] dark:text-zinc-400">No sales recorded yet.</p>
            ) : (
              catBreakdown.map((c) => {
                const pct =
                  fallbackRevenue > 0 ? Math.round((c.revenue / fallbackRevenue) * 100) : 0;
                return (
                  <div key={c.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#101828] dark:text-zinc-100">{c.name}</span>
                      <span className="font-mono-tabular text-[#667085] dark:text-zinc-400">
                        {formatINR(c.revenue)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF3FA] dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#2563FF] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Search Insights
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#667085] dark:text-zinc-400 mb-2">Top Searches</p>
              {analytics?.topSearches?.length ? (
                <ul className="space-y-1.5">
                  {analytics.topSearches.slice(0, 6).map((s) => (
                    <li key={s.query} className="flex justify-between">
                      <span className="truncate font-medium text-[#101828] dark:text-zinc-200">{s.query}</span>
                      <span className="font-mono-tabular text-[#667085]">{s.searches}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#667085]">No search data yet.</p>
              )}
            </div>
            <div>
              <p className="font-semibold text-[#667085] dark:text-zinc-400 mb-2">Zero-Result Queries</p>
              {analytics?.zeroResultSearches?.length ? (
                <ul className="space-y-1.5">
                  {analytics.zeroResultSearches.slice(0, 6).map((s) => (
                    <li key={s.query} className="flex justify-between">
                      <span className="truncate text-amber-700 dark:text-amber-400">{s.query}</span>
                      <span className="font-mono-tabular text-[#667085]">{s.searches}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#667085]">None recorded.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="border-b border-[#E6ECF5] dark:border-zinc-800 px-6 py-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#2563FF]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Recent Admin Audit Logs
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F8FC] dark:bg-zinc-800 text-[#667085] dark:text-zinc-400">
              <tr>
                <th className="px-6 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Entity</th>
                <th className="px-4 py-2.5 font-medium">Record ID</th>
                <th className="px-6 py-2.5 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-[#667085] dark:text-zinc-400">
                    No audit entries yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-6 py-2.5 font-medium text-[#101828] dark:text-zinc-100">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-[#667085] dark:text-zinc-400">{log.entityType}</td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[#667085] dark:text-zinc-400">
                      {log.entityId}
                    </td>
                    <td className="px-6 py-2.5 text-right font-mono-tabular text-[#667085] dark:text-zinc-400">
                      {String(log.createdAt).replace('T', ' ').slice(0, 19)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
