import { CheckCircle2, FileText, Mail, MapPin, Phone, ShieldAlert, ShieldCheck } from 'lucide-react';
import { BrandSettings, StorefrontRoute, WebsiteSettings } from '../../types';

export function ReturnPolicyPage({
  website,
  brand,
  onNavigate,
}: {
  website: WebsiteSettings;
  brand: BrandSettings;
  onNavigate: (r: StorefrontRoute) => void;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 animate-vyraan-in space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-700">
          <FileText className="h-3.5 w-3.5" /> Official Policy
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
          Return, Exchange &amp; Refund Policy
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Transparent guidelines for every order placed on {brand.name}.
        </p>
      </div>

      {/* Standard No-Return for Change of Mind */}
      <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8 space-y-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-[#101828]">{website.returnPolicyHeadline}</h2>
            <p className="mt-2 text-sm leading-relaxed text-amber-950/90">
              {website.returnPolicySummary}
            </p>
          </div>
        </div>
        <ul className="ml-8 list-disc space-y-1.5 text-xs text-amber-950/90">
          <li>No returns or exchanges simply for change of mind or personal preference.</li>
          <li>No returns or exchanges because you ordered a wrong size or color by mistake.</li>
          <li>Customers acknowledge this policy at checkout before placing any order.</li>
        </ul>
      </div>

      {/* Consumer Protection Exceptions */}
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-[#101828]">
              Customer Protection — Eligible Complaint Cases
            </h2>
            <p className="mt-1 text-sm text-emerald-950/85">
              In line with applicable Indian consumer protection laws, you are always protected in
              these situations:
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs text-emerald-950">
          {[
            'Defective product received',
            'Product arrived visibly damaged',
            'Wrong item delivered',
            'Counterfeit or unauthentic product',
            'Product materially different from description',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2 rounded-xl bg-white/80 px-3.5 py-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">{item}</span>
            </div>
          ))}
        </div>
        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'account', tab: 'orders' })}
            className="rounded-full bg-[#101828] px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-600 transition-colors"
          >
            File a Complaint from My Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'support' })}
            className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs font-bold text-[#101828]"
          >
            Contact Help Centre
          </button>
        </div>
      </div>
    </div>
  );
}

export function AboutPage({ brand, onNavigate }: { brand: BrandSettings; onNavigate: (r: StorefrontRoute) => void }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 animate-vyraan-in space-y-6">
      <h1 className="font-display text-4xl font-bold text-[#101828]">About {brand.name}</h1>
      <p className="text-lg font-medium text-blue-600">{brand.tagline}</p>
      <p className="text-sm leading-relaxed text-slate-600">
        {brand.name} brings together curated Fashion &amp; Clothing, precision Mobile Accessories,
        and modern Home &amp; Kitchen essentials on one transparent platform built for Indian
        shoppers. Every order clearly discloses pricing, discounts, shipping, and the fixed ₹10
        platform fee before checkout.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2">
        {[
          { t: 'Transparent Fees', d: 'Fixed ₹10 platform fee disclosed upfront on every order.' },
          { t: 'Honest Policies', d: 'Clear return rules with full consumer protection exceptions.' },
          { t: 'Curated Quality', d: 'Directly managed and quality-checked lifestyle essentials.' },
        ].map((c) => (
          <div key={c.t} className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-[#101828]">{c.t}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{c.d}</p>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onNavigate({ view: 'shop' })}
        className="rounded-full bg-[#101828] px-7 py-3 text-xs font-bold text-white hover:bg-blue-600 transition-colors"
      >
        Explore {brand.name} Catalog
      </button>
    </div>
  );
}

export function ContactPage({
  brand,
  onNavigate,
}: {
  brand: BrandSettings;
  onNavigate: (r: StorefrontRoute) => void;
}) {
  const email = 'velaroux11@gmail.com';
  const phone = '9934434820';

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 animate-vyraan-in space-y-8">
      {/* Luxury Header Band */}
      <div className="relative overflow-hidden rounded-3xl bg-[#0B1221] px-7 py-10 text-white sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#2563FF]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#00C8FF]/15 blur-3xl" />
        <div className="relative max-w-2xl space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#00C8FF]">
            {brand.name} Client Concierge
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Contact {brand.name}
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Reach our dedicated client desk directly for order inquiries, UPI payment support
            assistance, warranty claims, or consumer protection support.
          </p>
        </div>
      </div>

      {/* Direct Channels */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <a
          href={`mailto:${email}`}
          className="group rounded-2xl border border-[#E6ECF5] bg-white p-6 transition-all hover:border-[#2563FF]/40 hover:shadow-md space-y-2.5"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563FF]">
            <Mail className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#64748B]">Email</p>
          <p className="break-all text-sm font-semibold text-[#101828] group-hover:text-[#2563FF] transition-colors">
            {email}
          </p>
        </a>

        <a
          href={`tel:${phone}`}
          className="group rounded-2xl border border-[#E6ECF5] bg-white p-6 transition-all hover:border-[#2563FF]/40 hover:shadow-md space-y-2.5"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563FF]">
            <Phone className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#64748B]">Phone</p>
          <p className="font-mono-tabular text-sm font-semibold text-[#101828] group-hover:text-[#2563FF] transition-colors">
            {phone}
          </p>
        </a>

        <div className="rounded-2xl border border-[#E6ECF5] bg-white p-6 space-y-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563FF]">
            <MapPin className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#64748B]">House</p>
          <p className="text-sm font-semibold text-[#101828]">{brand.address || 'India'}</p>
        </div>
      </div>

      {/* Leadership Attribution */}
      <div className="rounded-3xl border border-[#E6ECF5] bg-gradient-to-br from-[#F8FAFF] to-white p-6 sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2563FF]">
          Brand Leadership
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E6ECF5] bg-white px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
              Chief Executive Officer (CEO)
            </p>
            <p className="mt-1 font-display text-xl font-bold text-[#101828]">Anurag</p>
          </div>
          <div className="rounded-2xl border border-[#E6ECF5] bg-white px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
              Producer
            </p>
            <p className="mt-1 font-display text-xl font-bold text-[#101828]">✭ᴘʀɪɴᴄᴇ✭</p>
          </div>
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'support' })}
          className="rounded-full bg-[#101828] px-7 py-3 text-xs font-bold text-white hover:bg-[#2563FF] transition-colors"
        >
          Open Help Centre &amp; Ticket Form
        </button>
      </div>
    </div>
  );
}

export function LegalDocPage({
  type,
  brand,
}: {
  type: 'privacy' | 'terms';
  brand: BrandSettings;
}) {
  const isPrivacy = type === 'privacy';
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 animate-vyraan-in space-y-5">
      <h1 className="font-display text-4xl font-bold text-[#101828]">
        {isPrivacy ? 'Privacy Policy' : 'Terms & Conditions'}
      </h1>
      <p className="text-xs text-slate-500">Last updated December 2026</p>
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4 text-sm leading-relaxed text-slate-600">
        {isPrivacy ? (
          <>
            <p>
              <strong>Real Database Storage:</strong> Account profiles, saved addresses, orders,
              reviews, complaints, and wishlists are stored securely in PostgreSQL behind
              authenticated API routes.
            </p>
            <p>
              <strong>Zero Sensitive Secrets Stored:</strong> {brand.name} authenticates via Google
              OAuth (Firebase Auth) and never stores user passwords, card numbers, or UPI PINs.
            </p>
          </>
        ) : (
          <>
            <p>
              <strong>Transparent Pricing &amp; ₹10 Fee:</strong> Every eligible order displays the
              product subtotal, applied discount, shipping charges, fixed platform fee (default
              ₹10), applicable GST note, and final payable amount prior to confirmation.
            </p>
            <p>
              <strong>Payments:</strong> Cash on Delivery is available when enabled. Direct UPI QR
              payments (Google Pay, PhonePe, Paytm, BHIM) generate a unique QR code per order and
              are marked PAID &amp; CONFIRMED only after verified receipt of funds.
            </p>
            <p>
              <strong>Return &amp; Consumer Protection:</strong> No returns or exchanges are offered
              for change of mind. Defective, damaged, wrong, counterfeit, or materially
              misrepresented products remain eligible for review and resolution under Indian
              consumer protection laws.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
