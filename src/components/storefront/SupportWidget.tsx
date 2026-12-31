import { ArrowRight, Headphones, Mail, MessageSquare, PackageSearch, X } from 'lucide-react';
import { useState } from 'react';
import { BrandSettings, StorefrontRoute } from '../../types';

export function SupportWidget({
  brand,
  enabled = true,
  onNavigate,
}: {
  brand: BrandSettings;
  enabled?: boolean;
  onNavigate: (r: StorefrontRoute) => void;
}) {
  const [open, setOpen] = useState(false);
  const supportEmail = brand.contactEmail || 'velaroux11@gmail.com';
  if (!enabled) return null;

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-6 lg:right-6">
      {open && (
        <div
          className="mb-3 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white shadow-[0_24px_60px_-20px_rgba(11,18,33,0.35)] animate-modal-pop"
          role="dialog"
          aria-label="VYRAAN Support Desk"
        >
          <div className="flex items-start justify-between bg-[#0B1221] px-5 py-4 text-white">
            <div>
              <p className="text-[11px] font-semibold text-[#00C8FF]">Client Concierge</p>
              <h3 className="mt-0.5 font-display text-lg font-bold">How can we help?</h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support menu"
              className="rounded-full p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-3 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate({ view: 'track-order' });
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-[#101828] transition-colors hover:bg-[#F5F8FC] hover:text-[#2563FF]"
            >
              <PackageSearch className="h-4 w-4 text-[#2563FF] shrink-0" />
              <span className="flex-1">Track an Order</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate({ view: 'support' });
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-[#101828] transition-colors hover:bg-[#F5F8FC] hover:text-[#2563FF]"
            >
              <MessageSquare className="h-4 w-4 text-[#2563FF] shrink-0" />
              <span className="flex-1">Raise a Support Ticket &amp; FAQs</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" />
            </button>

            <a
              href={`mailto:${supportEmail}`}
              className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-[#101828] transition-colors hover:bg-[#F5F8FC] hover:text-[#2563FF]"
            >
              <Mail className="h-4 w-4 text-[#2563FF] shrink-0" />
              <span className="flex-1 truncate">{supportEmail}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" />
            </a>
          </div>

          <div className="border-t border-[#E6ECF5] bg-[#F5F8FC] px-4 py-2.5 text-[11px] text-[#667085]">
            CEO: <span className="font-semibold text-[#101828]">Anurag</span> · Producer:{' '}
            <span className="font-semibold text-[#101828]">✭ᴘʀɪɴᴄᴇ✭</span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close support menu' : 'Open customer support'}
        className="btn-luxury-sweep flex h-12 w-12 items-center justify-center rounded-full bg-[#2563FF] text-white shadow-[0_14px_30px_-8px_rgba(37,99,255,0.65)] transition-transform duration-200 hover:scale-105 hover:bg-[#1D4ED8]"
      >
        {open ? <X className="h-5 w-5" /> : <Headphones className="h-5 w-5" />}
      </button>
    </div>
  );
}
