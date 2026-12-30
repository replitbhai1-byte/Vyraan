import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  Loader2,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, type DirectUpiSettingsDTO } from '../../services/api';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

interface AdminUpiSettingsProps {
  onNotify: (msg: string) => void;
}

export function AdminUpiSettings({ onNotify }: AdminUpiSettingsProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [verificationMode, setVerificationMode] = useState<'manual_admin_verification' | 'provider_api'>(
    'manual_admin_verification'
  );
  const [configured, setConfigured] = useState(false);

  const [form, setForm] = useState<Omit<DirectUpiSettingsDTO, 'updatedByUid' | 'updatedAt'>>({
    upiId: '',
    merchantName: 'VYRAAN',
    displayName: 'VYRAAN',
    description: 'VYRAAN Order Payment',
    enabled: false,
    instructions:
      'Scan the QR code with Google Pay, PhonePe, Paytm, BHIM, or any UPI app. Pay the exact amount shown, then submit your 12-digit UTR / UPI Reference Number below for verification. Your order is confirmed only after VYRAAN verifies receipt of funds.',
  });
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [testAmount, setTestAmount] = useState('1');
  const [preview, setPreview] = useState<{
    qrDataUrl: string;
    upiUri: string;
    txRef: string;
    amount: number;
    upiId: string;
    merchantName: string;
  } | null>(null);

  const upiValid = useMemo(() => {
    const trimmed = form.upiId.trim();
    return Boolean(trimmed) && !trimmed.includes('..') && UPI_REGEX.test(trimmed);
  }, [form.upiId]);

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.adminUpiGetSettings();
      setForm({
        upiId: res.settings.upiId || '',
        merchantName: res.settings.merchantName || 'VYRAAN',
        displayName: res.settings.displayName || 'VYRAAN',
        description: res.settings.description || 'VYRAAN Order Payment',
        enabled: Boolean(res.settings.enabled),
        instructions: res.settings.instructions || '',
      });
      setUpdatedAt(res.settings.updatedAt);
      setConfigured(res.configured);
      setVerificationMode(res.verificationMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Direct UPI settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const persistSettings = async (override?: Partial<typeof form>, label = 'Settings saved.') => {
    const next = { ...form, ...override };
    setError('');
    setSuccess('');
    if (next.upiId.trim() && !UPI_REGEX.test(next.upiId.trim())) {
      setError('Invalid UPI ID format. Use a valid VPA such as merchant@okhdfcbank or business@ybl.');
      return;
    }
    if (next.enabled && !UPI_REGEX.test(next.upiId.trim())) {
      setError('Enter a valid Merchant UPI ID before enabling Direct UPI QR payments.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminUpiSaveSettings(next);
      setForm({
        upiId: res.settings.upiId,
        merchantName: res.settings.merchantName,
        displayName: res.settings.displayName,
        description: res.settings.description,
        enabled: res.settings.enabled,
        instructions: res.settings.instructions,
      });
      setUpdatedAt(res.settings.updatedAt);
      setConfigured(res.configured);
      setSuccess(label);
      onNotify(label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Direct UPI settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePreview = async (amountOverride?: number) => {
    setError('');
    setSuccess('');
    if (!upiValid) {
      setError('Enter a valid Merchant UPI ID first to generate a QR preview.');
      return;
    }
    const amt = Math.max(1, Number(amountOverride ?? testAmount) || 1);
    setPreviewLoading(true);
    try {
      const res = await api.adminUpiPreviewQr({
        upiId: form.upiId.trim(),
        merchantName: form.displayName.trim() || form.merchantName.trim() || 'VYRAAN',
        amount: amt,
        description: form.description.trim() || 'VYRAAN QR Test',
      });
      setPreview({
        qrDataUrl: res.qrDataUrl,
        upiUri: res.upiUri,
        txRef: res.txRef,
        amount: res.amount,
        upiId: res.upiId,
        merchantName: res.merchantName,
      });
      onNotify('QR preview generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate QR preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => onNotify(`${label} copied.`),
      () => onNotify(`Could not copy ${label}.`)
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading Direct UPI settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            Super Admin · Settings · Payment Settings · Direct UPI QR
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            Direct UPI QR Payment Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure the merchant UPI ID used to generate unique dynamic QR codes per order.
            Changes take effect immediately without editing source code.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSettings()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Honest Verification Architecture Banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="space-y-1 text-sm text-amber-900 dark:text-amber-200">
            <p className="font-semibold">
              Verification Mode:{' '}
              {verificationMode === 'provider_api'
                ? 'Authorized Provider API Webhook'
                : 'Manual Super Admin Bank Verification'}
            </p>
            {verificationMode === 'provider_api' ? (
              <p>
                An authorized UPI verification provider is configured. Incoming payments still
                require verified bank/provider confirmation before orders move to CONFIRMED.
              </p>
            ) : (
              <p>
                No authorized bank or UPI aggregator auto-verification API is connected yet.
                Customer UTR submissions move orders to <strong>PAYMENT REVIEW</strong> — they are{' '}
                <strong>never</strong> automatically marked paid. Confirm receipt in your real bank
                statement inside <strong>Direct UPI Transactions</strong> before approving.
              </p>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Settings Form */}
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Merchant UPI Configuration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Protected by Super Admin Google OAuth verification. No private banking credentials
                are stored.
              </p>
            </div>
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                form.enabled && configured
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {form.enabled && configured ? 'UPI PAYMENTS ACTIVE' : 'UPI PAYMENTS DISABLED'}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Merchant UPI ID (VPA) <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={form.upiId}
                  onChange={(e) => setForm((f) => ({ ...f, upiId: e.target.value }))}
                  placeholder="e.g. vyraanstore@okhdfcbank or business@ybl"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  disabled={saving || !upiValid}
                  onClick={() =>
                    void persistSettings({ upiId: form.upiId.trim() }, 'Merchant UPI ID updated.')
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  Update UPI ID
                </button>
              </div>
              {form.upiId.trim().length > 0 && (
                <p
                  className={`mt-1.5 text-xs font-medium ${
                    upiValid ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {upiValid
                    ? 'Valid UPI ID format detected.'
                    : 'Invalid format. Example: merchant@okaxis, store@ybl, name@paytm'}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Merchant / Account Holder Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.merchantName}
                onChange={(e) => setForm((f) => ({ ...f, merchantName: e.target.value }))}
                placeholder="VYRAAN Retail"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Merchant UPI Display Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                placeholder="VYRAAN"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                UPI Payment Description (shown inside UPI app)
              </label>
              <input
                type="text"
                maxLength={50}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="VYRAAN Order Payment"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                QR Payment Instructions (shown to customer)
              </label>
              <textarea
                rows={3}
                value={form.instructions}
                onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Enable Direct UPI QR Payments at Checkout
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Requires a valid Merchant UPI ID. Razorpay has been removed from active checkout.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              className="h-5 w-5 accent-emerald-600"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void persistSettings(undefined, 'Direct UPI settings saved.')}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Settings
            </button>

            <button
              type="button"
              disabled={previewLoading || !upiValid}
              onClick={() => void handleGeneratePreview()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {previewLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              Generate QR Preview
            </button>

            <button
              type="button"
              disabled={previewLoading || !upiValid}
              onClick={() => void handleGeneratePreview(1)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <QrCode className="h-4 w-4" />
              Test QR (₹1)
            </button>

            {!form.enabled && (
              <button
                type="button"
                disabled={saving || !upiValid}
                onClick={() =>
                  void persistSettings(
                    { enabled: true },
                    'Direct UPI QR payments enabled for checkout.'
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Enable Payments
              </button>
            )}
          </div>

          {updatedAt && (
            <p className="text-xs text-slate-400">
              Last updated: {new Date(updatedAt).toLocaleString()}
            </p>
          )}
        </div>

        {/* Live QR Preview Panel */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Live QR Preview
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Test ₹</span>
              <input
                type="number"
                min={1}
                max={100000}
                value={testAmount}
                onChange={(e) => setTestAmount(e.target.value)}
                className="w-20 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {preview ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4">
                <img
                  src={preview.qrDataUrl}
                  alt={`UPI QR Preview for ${preview.upiId}`}
                  className="h-56 w-56 rounded-lg object-contain"
                />
                <p className="mt-2 text-sm font-bold text-slate-900">{preview.merchantName}</p>
                <p className="font-mono text-xs text-slate-600">{preview.upiId}</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  ₹{preview.amount.toFixed(2)}
                </p>
              </div>

              <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Test Tx Ref
                  </span>
                  <span className="font-mono text-slate-900 dark:text-white">{preview.txRef}</span>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      UPI Payment URI
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(preview.upiUri, 'UPI URI')}
                      className="inline-flex items-center gap-1 text-amber-700 hover:underline dark:text-amber-400"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                  <p className="break-all rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {preview.upiUri}
                  </p>
                </div>
              </div>

              <a
                href={preview.upiUri}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Smartphone className="h-4 w-4" />
                Test with UPI App (Mobile)
              </a>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 py-14 text-center dark:border-slate-700">
              <QrCode className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No preview generated yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Enter your Merchant UPI ID and click <strong>Generate QR Preview</strong> or{' '}
                <strong>Test QR (₹1)</strong> to inspect the live QR payload before saving.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
