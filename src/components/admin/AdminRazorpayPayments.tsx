import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, type RazorpayDiagResponse } from '../../services/api';

interface AdminRazorpayPaymentsProps {
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  test_mode_upi_app: 'Test Mode + Real UPI App',
  credential_mismatch: 'Key / Mode Mismatch',
  customer_bank: 'Customer Bank Decline',
  customer_upi_app: 'UPI App Cancelled / Issue',
  partner_bank: 'Partner Bank / NPCI',
  gateway: 'Gateway / Network Error',
  merchant_config: 'Merchant Config / QR API',
  invalid_qr_request: 'Invalid QR Parameters',
  expired_qr: 'Expired QR Code',
  unknown: 'Unclassified Error',
};

export function AdminRazorpayPayments({ onNotify }: AdminRazorpayPaymentsProps) {
  const [diag, setDiag] = useState<RazorpayDiagResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runDiagnostic = useCallback(async (showToast = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminRazorpayStatus();
      setDiag(res);
      if (showToast) {
        onNotify(
          res.enabled
            ? `Razorpay diagnostic complete (${res.mode.toUpperCase()} MODE).`
            : 'Diagnostic complete — credentials require attention.',
          res.enabled ? 'success' : 'info'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run Razorpay diagnostic.';
      setError(msg);
      if (showToast) onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void runDiagnostic(false);
  }, [runDiagnostic]);

  const modeBadge = () => {
    if (!diag || diag.mode === 'unset') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
          <XCircle className="h-3.5 w-3.5" /> Credentials Unset
        </span>
      );
    }
    if (diag.mode === 'live') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> LIVE MODE (rzp_live_*)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5" /> TEST MODE (rzp_test_*)
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-[#101828] dark:text-zinc-100">
              Razorpay Payments &amp; QR Diagnostics
            </h1>
            {modeBadge()}
          </div>
          <p className="mt-1 text-xs text-[#667085] dark:text-zinc-400">
            Live probe of Razorpay Orders API, UPI QR Codes API, Test vs Live credential alignment, webhook readiness, and structured 10-field error logs.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void runDiagnostic(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#2563FF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Run Live Diagnostic
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <p>{error}</p>
        </div>
      )}

      {diag?.keyMismatch && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-100">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <p className="font-bold">Critical: Credential / Mode Mismatch Blocked</p>
            <p className="mt-0.5">{diag.keyMismatchMessage}</p>
          </div>
        </div>
      )}

      {diag?.mode === 'test' && diag.testModeNote && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-bold">Why Real UPI Apps Show &ldquo;Technical Issue&rdquo; in Test Mode</p>
            <p className="mt-0.5 leading-relaxed">{diag.testModeNote}</p>
          </div>
        </div>
      )}

      {diag && (
        <>
          {/* Live Health Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#667085] dark:text-zinc-400">
                <span>API Key Prefix</span>
                <CreditCard className="h-4 w-4 text-[#2563FF]" />
              </div>
              <p className="font-mono-tabular text-sm font-bold text-[#101828] dark:text-zinc-100">
                {diag.keyIdPrefix ? `${diag.keyIdPrefix}…` : 'Not Set'}
              </p>
              <p className="text-[11px] text-[#667085] dark:text-zinc-400">
                Secrets never leave the server.
              </p>
            </div>

            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#667085] dark:text-zinc-400">
                <span>Orders API</span>
                {diag.ordersApiOk ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600" />
                )}
              </div>
              <p className={`text-sm font-bold ${diag.ordersApiOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                {diag.ordersApiOk ? 'Reachable & Authorized' : 'Unavailable'}
              </p>
              <p className="text-[11px] text-[#667085] dark:text-zinc-400 truncate" title={diag.ordersApiError || ''}>
                {diag.ordersApiError || 'GET /v1/orders?count=1 OK'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#667085] dark:text-zinc-400">
                <span>UPI QR Codes API</span>
                {diag.qrApiOk ? (
                  <QrCode className="h-4 w-4 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <p className={`text-sm font-bold ${diag.qrApiOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {diag.qrApiOk ? `Enabled (${diag.qrCount} recent)` : diag.qrApiCode || 'Not Ready'}
              </p>
              <p className="text-[11px] text-[#667085] dark:text-zinc-400 truncate" title={diag.qrApiError || ''}>
                {diag.qrApiError || 'POST /v1/payments/qr_codes available'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#667085] dark:text-zinc-400">
                <span>Webhook Secret</span>
                <ShieldCheck className={`h-4 w-4 ${diag.webhookConfigured ? 'text-emerald-600' : 'text-amber-600'}`} />
              </div>
              <p className={`text-sm font-bold ${diag.webhookConfigured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {diag.webhookConfigured ? 'Configured' : 'Pending Secret'}
              </p>
              <p className="font-mono-tabular text-[11px] text-[#667085] dark:text-zinc-400 truncate">
                {diag.webhookUrlPath}
              </p>
            </div>
          </div>

          {diag.latestQr && (
            <div className="rounded-xl border border-[#DCE7FB] bg-[#F5F8FC] dark:border-zinc-800 dark:bg-zinc-900/60 p-4 text-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-[#101828] dark:text-zinc-100">Latest Razorpay QR Returned by API</p>
                <p className="mt-0.5 font-mono-tabular text-[11px] text-[#475569] dark:text-zinc-400">
                  ID: {diag.latestQr.id} · Status: {diag.latestQr.status} · Type: {diag.latestQr.type || 'upi_qr'} · Usage: {diag.latestQr.usage || 'single_use'}
                  {typeof diag.latestQr.paymentAmount === 'number'
                    ? ` · Amount: ₹${(diag.latestQr.paymentAmount / 100).toFixed(2)}`
                    : ''}
                </p>
              </div>
              <span className="rounded-full bg-white dark:bg-zinc-800 border border-[#E6ECF5] dark:border-zinc-700 px-3 py-1 text-[11px] font-semibold text-[#101828] dark:text-zinc-200">
                Single-Use Fixed Amount
              </span>
            </div>
          )}

          {/* Setup Guide when Unset or Test */}
          <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 text-xs space-y-2.5">
            <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
              Live Mode Activation Checklist
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-[#475569] dark:text-zinc-300 leading-relaxed">
              <li>Complete Razorpay KYC activation so your merchant account can issue <code>rzp_live_*</code> API keys.</li>
              <li>Set <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in server environment secrets (and remove or match <code>VITE_RAZORPAY_KEY_ID</code>).</li>
              <li>Configure <code>RAZORPAY_WEBHOOK_SECRET</code> and point your Razorpay webhook URL to <code>{diag.webhookUrlPath}</code> for events: <code>payment.captured</code>, <code>payment.failed</code>, <code>order.paid</code>, and <code>qr_code.credited</code>.</li>
              <li>Ensure UPI QR Codes API is enabled in your Razorpay Dashboard if using embedded QR codes; Standard Checkout (with UPI Intent on mobile) works automatically once Live keys are active.</li>
            </ul>
          </div>

          {/* 10-Field Structured Razorpay Event / Failure Log */}
          <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="border-b border-[#E6ECF5] dark:border-zinc-800 px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
                  Recent Razorpay Events &amp; Structured Error Logs ({diag.recentEvents.length})
                </h2>
                <p className="text-[11px] text-[#667085] dark:text-zinc-400">
                  Captures mode, classification, code, description, source, step, reason, payment ID, order ID, method, amount, and status.
                </p>
              </div>
            </div>

            {diag.recentEvents.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[#667085] dark:text-zinc-400">
                No Razorpay payment or error logs recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#F5F8FC] dark:bg-zinc-800/70 text-[#475569] dark:text-zinc-300 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Time / Mode</th>
                      <th className="px-4 py-2.5">Action / Category</th>
                      <th className="px-4 py-2.5">Order / Payment</th>
                      <th className="px-4 py-2.5">Method / Amt</th>
                      <th className="px-4 py-2.5">Source / Step / Reason</th>
                      <th className="px-4 py-2.5">Code &amp; Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
                    {diag.recentEvents.map((ev) => {
                      const isErr = ev.action.includes('ERROR') || ev.action.includes('FAIL') || ev.action.includes('REJECT') || ev.action.includes('INVALID');
                      const isOk = ev.action.includes('CONFIRMED');
                      return (
                        <tr key={ev.id} className="align-top hover:bg-[#F8FAFF] dark:hover:bg-zinc-800/30">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono-tabular text-[#101828] dark:text-zinc-200">
                              {new Date(ev.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                            </p>
                            <span
                              className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                                ev.mode === 'live'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : ev.mode === 'test'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {ev.mode || 'legacy'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <p className={`font-bold ${isErr ? 'text-rose-700 dark:text-rose-400' : isOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#101828] dark:text-zinc-100'}`}>
                              {ev.action}
                            </p>
                            {ev.category && (
                              <span className="mt-1 inline-block rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                                {CATEGORY_LABELS[ev.category] || ev.category}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#334155] dark:text-zinc-300 space-y-0.5">
                            <p>VYR: {ev.entityId}</p>
                            {ev.orderId && <p className="text-[#667085]">{ev.orderId}</p>}
                            {ev.paymentId && <p className="text-[#2563FF]">{ev.paymentId}</p>}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#334155] dark:text-zinc-300">
                            <p>{ev.method || '—'}</p>
                            <p className="text-[#667085]">
                              {typeof ev.amount === 'number' ? `₹${(ev.amount / 100).toFixed(2)}` : '—'}
                            </p>
                            {ev.status && <p className="text-[10px] uppercase text-[#667085]">{ev.status}</p>}
                          </td>
                          <td className="px-4 py-3 text-[#475569] dark:text-zinc-300 space-y-0.5">
                            <p><strong>src:</strong> {ev.source || '—'}</p>
                            <p><strong>step:</strong> {ev.step || '—'}</p>
                            <p><strong>rsn:</strong> {ev.reason || '—'}</p>
                          </td>
                          <td className="px-4 py-3 max-w-[300px] text-[#334155] dark:text-zinc-300 space-y-0.5">
                            {ev.code && <p className="font-mono-tabular font-bold text-[#101828] dark:text-zinc-100">{ev.code}</p>}
                            <p className="leading-snug">{ev.description || ev.userMessage || '—'}</p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
