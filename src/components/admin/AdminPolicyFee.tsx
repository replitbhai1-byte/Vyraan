import { CheckCircle2, LogOut, ReceiptIndianRupee, ShieldCheck } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { formatINR } from '../../data/seed';
import { Order, WebsiteSettings } from '../../types';

/* ==================== PLATFORM FEE SETTINGS ==================== */
export function AdminPlatformFee({
  website,
  orders,
  onUpdate,
  onNotify,
}: {
  website: WebsiteSettings;
  orders: Order[];
  onUpdate: (patch: Partial<WebsiteSettings>) => void;
  onNotify: (msg: string) => void;
}) {
  const [enabled, setEnabled] = useState(website.platformFeeEnabled);
  const [amount, setAmount] = useState(website.platformFeeAmount);

  useEffect(() => {
    setEnabled(website.platformFeeEnabled);
    setAmount(website.platformFeeAmount);
  }, [website.platformFeeEnabled, website.platformFeeAmount]);

  const displayZeroActive = Boolean(website.dashboardDisplayZero);
  const rawStart = website.dashboardReportingStartAt || null;
  const startMs = rawStart ? Date.parse(rawStart) : NaN;
  const hasStart = Number.isFinite(startMs);

  const collectedTotal = useMemo(() => {
    if (displayZeroActive) return 0;
    return orders
      .filter((o) => o.status !== 'Cancelled')
      .filter((o) => (!hasStart ? true : new Date(o.createdAt).getTime() >= startMs))
      .reduce((sum, o) => sum + (o.platformFee ?? 0), 0);
  }, [orders, displayZeroActive, hasStart, startMs]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
    onUpdate({ platformFeeEnabled: enabled, platformFeeAmount: cleanAmount });
    onNotify(
      enabled
        ? `Platform fee updated to ₹${cleanAmount} per order.`
        : 'Platform fee disabled for checkout.'
    );
  };

  return (
    <div className="space-y-6 animate-vyraan-in max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
          Platform Fee Settings
        </h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Transparent fixed fee charged once per eligible order. Clearly disclosed in Cart,
          Checkout, and Order Details before payment.
        </p>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600">
            <ReceiptIndianRupee className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs text-[#667085] dark:text-zinc-400">
              Total Platform Fees Collected
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-[#101828] dark:text-zinc-100">
              {formatINR(collectedTotal)}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            website.platformFeeEnabled
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {website.platformFeeEnabled ? `Active: ₹${website.platformFeeAmount}` : 'Disabled'}
        </span>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5 text-xs"
      >
        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
              Enable Platform Fee on Checkout
            </p>
            <p className="text-[#667085] dark:text-zinc-400">
              Never hidden inside product prices. Added once per order.
            </p>
          </div>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-5 w-5 accent-blue-600"
          />
        </label>

        <div>
          <label className="block text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Platform Fee Amount (INR ₹)
          </label>
          <input
            type="number"
            min={0}
            max={500}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="mt-1.5 h-11 w-full max-w-xs rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3.5 font-mono-tabular text-base font-bold text-[#101828] dark:text-zinc-100"
          />
          <p className="mt-1.5 text-[11px] text-[#667085] dark:text-zinc-400">
            VYRAAN default is <strong>₹10</strong> per eligible order.
          </p>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
        >
          Save Fee Settings
        </button>
      </form>
    </div>
  );
}

/* ==================== RETURN POLICY SETTINGS ==================== */
export function AdminReturnPolicy({
  website,
  onUpdate,
  onNotify,
}: {
  website: WebsiteSettings;
  onUpdate: (patch: Partial<WebsiteSettings>) => void;
  onNotify: (msg: string) => void;
}) {
  const [headline, setHeadline] = useState(website.returnPolicyHeadline);
  const [summary, setSummary] = useState(website.returnPolicySummary);

  useEffect(() => {
    setHeadline(website.returnPolicyHeadline);
    setSummary(website.returnPolicySummary);
  }, [website.returnPolicyHeadline, website.returnPolicySummary]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    onUpdate({
      returnPolicyHeadline: headline.trim() || 'No Returns or Exchanges for Change of Mind',
      returnPolicySummary: summary.trim(),
    });
    onNotify('Return & Refund policy updated across storefront, product pages, and checkout.');
  };

  return (
    <div className="space-y-6 animate-vyraan-in max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
          Return &amp; Refund Policy Settings
        </h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Control the honest policy summary shown on Product Pages, Checkout acknowledgement, and
          the dedicated Policy Page.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50/80 dark:bg-amber-500/10 dark:border-amber-500/30 p-4 text-xs leading-relaxed text-amber-950 dark:text-amber-200">
        <strong>Indian Consumer Protection Compliance:</strong> No returns/exchanges for change of
        mind is fine to disclose clearly, but defective, damaged, wrong, counterfeit, or materially
        misrepresented products <strong>must</strong> remain eligible for complaint review and
        lawful resolution.
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 text-xs"
      >
        <div>
          <label className="block font-semibold text-[#101828] dark:text-zinc-100">
            Policy Headline
          </label>
          <input
            required
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-sm text-[#101828] dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="block font-semibold text-[#101828] dark:text-zinc-100">
            Customer-Facing Policy Summary
          </label>
          <textarea
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 p-3 text-sm text-[#101828] dark:text-zinc-100"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
        >
          Save Return Policy
        </button>
      </form>
    </div>
  );
}

/* ==================== ADMIN PROFILE & RBAC MATRIX ==================== */
export function AdminProfile({
  adminEmail,
  onLogout,
}: {
  adminEmail?: string;
  onLogout: () => void;
}) {
  return (
    <div className="space-y-6 animate-vyraan-in max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
            Admin Profile &amp; Permissions
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Active Super Admin session: <strong>{adminEmail ?? 'Verified Admin'}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-[#EFF6FF] px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4" /> Logout Admin
        </button>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="border-b border-[#E6ECF5] dark:border-zinc-800 px-5 py-3 flex items-center gap-2 text-xs font-bold text-[#101828] dark:text-zinc-100">
          <ShieldCheck className="h-4 w-4 text-blue-600" /> Server-Side Role Separation Matrix
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F8FC] dark:bg-zinc-800 text-[#667085] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5">Capability</th>
              <th className="px-4 py-2.5 text-center">Customer</th>
              <th className="px-4 py-2.5 text-center">Super Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
            {[
              ['Browse, Cart, Wishlist & Own Orders', true, true],
              ['Submit Reviews, Q&A & Consumer Complaints', true, true],
              ['Manage Products, Categories & Brands', false, true],
              ['Configure ₹10 Platform Fee & Return Policy', false, true],
              ['Manage Orders, Refunds, Suppliers & Audit Logs', false, true],
            ].map(([label, c, a]) => (
              <tr key={String(label)}>
                <td className="px-4 py-3 font-medium text-[#101828] dark:text-zinc-100">{label}</td>
                {[c, a].map((ok, i) => (
                  <td key={i} className="px-4 py-3 text-center">
                    {ok ? (
                      <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                    ) : (
                      <span className="text-slate-300 dark:text-zinc-600">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
