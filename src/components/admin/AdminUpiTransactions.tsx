import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatINR } from '../../data/seed';
import {
  api,
  type AdminUpiCountsDTO,
  type AdminUpiTransactionDTO,
  type PaymentAuditEntryDTO,
} from '../../services/api';

const STATUS_BADGES: Record<string, string> = {
  AWAITING_PAYMENT: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  PENDING_VERIFICATION: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  PAID: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  PAYMENT_FAILED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  PAYMENT_REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
};

const FILTER_TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING_VERIFICATION', label: 'Pending Verification' },
  { id: 'AWAITING_PAYMENT', label: 'Awaiting Payment' },
  { id: 'PAID', label: 'Paid (Verified)' },
  { id: 'PAYMENT_REJECTED', label: 'Rejected' },
  { id: 'PAYMENT_FAILED', label: 'Failed' },
];

interface AdminUpiTransactionsProps {
  onNotify: (msg: string) => void;
  onOpenSettings?: () => void;
}

export function AdminUpiTransactions({ onNotify, onOpenSettings }: AdminUpiTransactionsProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [transactions, setTransactions] = useState<AdminUpiTransactionDTO[]>([]);
  const [counts, setCounts] = useState<AdminUpiCountsDTO>({
    all: 0,
    awaitingPayment: 0,
    pendingVerification: 0,
    paid: 0,
    rejected: 0,
    failed: 0,
    verifiedTotal: 0,
  });
  const [verificationMode, setVerificationMode] = useState<'manual_admin_verification' | 'provider_api'>(
    'manual_admin_verification'
  );
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Selected transaction modal
  const [selected, setSelected] = useState<AdminUpiTransactionDTO | null>(null);
  const [history, setHistory] = useState<PaymentAuditEntryDTO[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Explicit Verify modal state
  const [verifyTarget, setVerifyTarget] = useState<AdminUpiTransactionDTO | null>(null);
  const [bankConfirmed, setBankConfirmed] = useState(false);
  const [verifyUtr, setVerifyUtr] = useState('');
  const [verifyAmount, setVerifyAmount] = useState('');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AdminUpiTransactionDTO | null>(null);
  const [rejectStatus, setRejectStatus] = useState<'PAYMENT_REJECTED' | 'PAYMENT_FAILED'>(
    'PAYMENT_REJECTED'
  );
  const [rejectReason, setRejectReason] = useState('');
  const [rejectNotes, setRejectNotes] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const loadData = async (status = statusFilter, q = search) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminUpiTransactions({ status, search: q });
      setTransactions(res.transactions);
      setCounts(res.counts);
      setVerificationMode(res.verificationMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Direct UPI transactions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData(statusFilter, search);
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, search]);

  const openDetail = async (tx: AdminUpiTransactionDTO) => {
    setSelected(tx);
    setNotesDraft(tx.adminNotes || '');
    setHistory([]);
    setHistoryLoading(true);
    try {
      const res = await api.adminUpiHistory(tx.id);
      setHistory(res.history);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selected) return;
    setSavingNotes(true);
    try {
      const res = await api.adminUpiSaveNotes(selected.id, notesDraft);
      setSelected({ ...selected, adminNotes: res.transaction.adminNotes });
      setTransactions((prev) =>
        prev.map((t) => (t.id === selected.id ? { ...t, adminNotes: res.transaction.adminNotes } : t))
      );
      onNotify('Internal verification note saved.');
      const hist = await api.adminUpiHistory(selected.id);
      setHistory(hist.history);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setSavingNotes(false);
    }
  };

  const openVerifyModal = (tx: AdminUpiTransactionDTO) => {
    setVerifyTarget(tx);
    setBankConfirmed(false);
    setVerifyUtr(tx.utrNumber || '');
    setVerifyAmount(String(tx.amount));
    setVerifyNotes(tx.adminNotes || '');
  };

  const submitVerify = async () => {
    if (!verifyTarget) return;
    if (!bankConfirmed) {
      onNotify('Please confirm that real bank credit was checked before approving.');
      return;
    }
    setVerifying(true);
    try {
      await api.adminUpiVerify(verifyTarget.id, {
        bankCreditConfirmed: true,
        creditedAmount: Number(verifyAmount),
        utrNumber: verifyUtr.trim(),
        notes: verifyNotes.trim(),
      });
      onNotify(`Order ${verifyTarget.orderId} verified as PAID & CONFIRMED.`);
      setVerifyTarget(null);
      setSelected(null);
      void loadData(statusFilter, search);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const openRejectModal = (tx: AdminUpiTransactionDTO) => {
    setRejectTarget(tx);
    setRejectStatus('PAYMENT_REJECTED');
    setRejectReason('');
    setRejectNotes(tx.adminNotes || '');
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      onNotify('Provide a clear reason for rejecting this payment.');
      return;
    }
    setRejecting(true);
    try {
      await api.adminUpiReject(rejectTarget.id, {
        reason: rejectReason.trim(),
        status: rejectStatus,
        notes: rejectNotes.trim(),
      });
      onNotify(`Order ${rejectTarget.orderId} marked ${rejectStatus}. Order remains unconfirmed.`);
      setRejectTarget(null);
      setSelected(null);
      void loadData(statusFilter, search);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            Super Admin · Payments · Direct UPI Transactions
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            Direct UPI Payment Verification
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review customer UPI transactions and verify real credited funds before confirming
            orders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              UPI Settings <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData(statusFilter, search)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Honest Verification Notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>
              {verificationMode === 'provider_api'
                ? 'Authorized Provider Mode:'
                : 'Manual Bank Verification Required:'}
            </strong>{' '}
            QR scans, screenshots, or UTR submissions never mark an order paid automatically. Always
            verify the exact credited amount and UTR in your bank statement before clicking{' '}
            <strong>Verify &amp; Mark Paid</strong>.
          </p>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500">Total Transactions</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{counts.all}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            Pending Verification
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900 dark:text-amber-200">
            {counts.pendingVerification}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500">Awaiting Payment</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {counts.awaitingPayment}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/20">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Verified (PAID)
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-200">
            {counts.paid}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500">Verified Revenue</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {formatINR(counts.verifiedTotal)}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, UTR, customer..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="h-4 w-4" />
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading transactions...
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-16 text-center">
            <Clock className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No Direct UPI transactions found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Orders placed with Direct UPI QR will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Order &amp; Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">UTR Number</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {tx.orderId}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">{tx.txRef}</p>
                      <p className="text-[11px] text-slate-400">
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {tx.customerName}
                      </p>
                      <p className="text-xs text-slate-500">{tx.customerEmail}</p>
                      <p className="text-xs text-slate-400">{tx.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatINR(tx.amount)}
                      <p className="text-[11px] font-normal text-slate-400">
                        {tx.items.length} item{tx.items.length === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {tx.utrNumber ? (
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {tx.utrNumber}
                        </span>
                      ) : (
                        <span className="text-xs italic text-slate-400">Not submitted</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          STATUS_BADGES[tx.paymentStatus] || STATUS_BADGES['AWAITING_PAYMENT']
                        }`}
                      >
                        {tx.paymentStatus}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-400">Order: {tx.orderStatus}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {tx.verificationMethod === 'NONE' ? 'Pending' : tx.verificationMethod}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openDetail(tx)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                        >
                          View
                        </button>
                        {tx.paymentStatus !== 'PAID' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openVerifyModal(tx)}
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => openRejectModal(tx)}
                              className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <p className="font-mono text-xs text-slate-500">{selected.id}</p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Order {selected.orderId} · {formatINR(selected.amount)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-xs font-semibold uppercase text-slate-400">Customer</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {selected.customerName}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {selected.customerEmail}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {selected.customerPhone}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-xs font-semibold uppercase text-slate-400">UPI Details</p>
                <p className="mt-1 font-mono text-xs text-slate-900 dark:text-white">
                  Paid to: {selected.upiId}
                </p>
                <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  Tx Ref: {selected.txRef}
                </p>
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  UTR: {selected.utrNumber || 'Not submitted'}
                </p>
              </div>
            </div>

            {selected.items.length > 0 && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">
                  Product Details
                </p>
                <div className="space-y-1.5 text-sm">
                  {selected.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span className="text-slate-700 dark:text-slate-200">
                        {item.name} × {item.quantity}
                        {item.variant ? ` (${item.variant})` : ''}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.customerNote && (
              <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
                <strong>Customer note:</strong> {selected.customerNote}
              </div>
            )}
            {selected.rejectionReason && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <strong>Rejection reason:</strong> {selected.rejectionReason}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <label className="block text-xs font-semibold uppercase text-slate-500">
                Internal Verification Notes (Admin Only)
              </label>
              <textarea
                rows={2}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Record bank statement date, reference check, or remarks..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={savingNotes}
                onClick={() => void handleSaveNotes()}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                {savingNotes ? 'Saving...' : 'Save Note'}
              </button>
            </div>

            <div className="mt-5">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <History className="h-3.5 w-3.5" /> Immutable Payment Audit History
              </p>
              {historyLoading ? (
                <p className="text-xs text-slate-400">Loading audit history...</p>
              ) : history.length === 0 ? (
                <p className="text-xs text-slate-400">No audit entries yet.</p>
              ) : (
                <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 text-xs last:border-0 last:pb-0 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{h.event}</p>
                        <p className="text-slate-500">
                          {h.previousStatus || '—'} → {h.newStatus || '—'} · Role: {h.actorRole}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {h.createdAt ? new Date(h.createdAt).toLocaleString() : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selected.paymentStatus !== 'PAID' && (
              <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openRejectModal(selected)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  <XCircle className="h-4 w-4" /> Reject / Mark Failed
                </button>
                <button
                  type="button"
                  onClick={() => openVerifyModal(selected)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" /> Verify &amp; Mark Paid
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explicit Verify Confirmation Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Verify Bank Receipt · {verifyTarget.orderId}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Only proceed after confirming the credited funds inside your real merchant bank
              account.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Verified UTR / Bank Reference Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={verifyUtr}
                  onChange={(e) => setVerifyUtr(e.target.value)}
                  placeholder="Enter exact 12-digit UTR"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Exact Credited Amount (₹) — Must match {formatINR(verifyTarget.amount)}
                </label>
                <input
                  type="number"
                  value={verifyAmount}
                  onChange={(e) => setVerifyAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Internal Note (optional)
                </label>
                <textarea
                  rows={2}
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <input
                  type="checkbox"
                  checked={bankConfirmed}
                  onChange={(e) => setBankConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-600"
                />
                <span>
                  I confirm that I personally checked the merchant bank account and received{' '}
                  <strong>{formatINR(verifyTarget.amount)}</strong> for order{' '}
                  <strong>{verifyTarget.orderId}</strong>.
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifying || !bankConfirmed || !verifyUtr.trim()}
                onClick={() => void submitVerify()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm PAID &amp; Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Reject Payment · {rejectTarget.orderId}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              The order will remain unconfirmed and the customer will be notified.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Status
                </label>
                <select
                  value={rejectStatus}
                  onChange={(e) =>
                    setRejectStatus(e.target.value as 'PAYMENT_REJECTED' | 'PAYMENT_FAILED')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="PAYMENT_REJECTED">PAYMENT_REJECTED</option>
                  <option value="PAYMENT_FAILED">PAYMENT_FAILED</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. UTR not found in bank statement or amount mismatch"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Internal Note (optional)
                </label>
                <input
                  type="text"
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejecting || rejectReason.trim().length < 3}
                onClick={() => void submitReject()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {rejecting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
