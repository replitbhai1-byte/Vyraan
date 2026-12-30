import { ArrowUpRight } from 'lucide-react';
import { BrandSettings, Category, StorefrontRoute } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';

interface FooterProps {
  brand: BrandSettings;
  categories: Category[];
  onNavigate: (route: StorefrontRoute) => void;
}

export function Footer({ brand, categories, onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#0B1221] text-white border-t border-white/10">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="focus:outline-none"
            >
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} inverted />
            </button>
            <p className="mt-3 text-sm font-semibold text-[#00C8FF]">{brand.tagline}</p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-300">
              Modern Indian commerce for curated fashion, precision mobile accessories, and refined
              home &amp; kitchen essentials with transparent pricing.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                className="inline-flex items-center gap-1 rounded-xl bg-[#2563FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                Deals &amp; Offers <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'track-order' })}
                className="inline-flex items-center gap-1 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-semibold text-white hover:border-[#00C8FF] hover:text-[#00C8FF] transition-colors"
              >
                Track Order <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold tracking-wide text-white">Departments</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'shop' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  All Products
                </button>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'shop', category: cat.slug })}
                    className="hover:text-[#00C8FF] transition-colors"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold tracking-wide text-white">Customer &amp; Policies</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'account', tab: 'profile' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Customer Portal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'track-order' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Track Your Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'return-policy' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Return &amp; Refund Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'support' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Help &amp; Support Center
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'about' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'contact' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'privacy' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'terms' })}
                  className="hover:text-[#00C8FF] transition-colors"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold tracking-wide text-white">Contact</h3>
            <div className="mt-4 space-y-2.5 text-sm text-slate-300">
              <p>
                <a href="mailto:velaroux11@gmail.com" className="hover:text-[#00C8FF] transition-colors">
                  velaroux11@gmail.com
                </a>
              </p>
              <p className="leading-relaxed">{brand.address}</p>
              <div className="mt-3 border-t border-white/10 pt-3 text-xs text-slate-300 space-y-1">
                <p>
                  <span className="text-slate-400">CEO:</span> <span className="font-semibold text-white">Anurag</span>
                </p>
                <p>
                  <span className="text-slate-400">Producer:</span> <span className="font-semibold text-white">✭ᴘʀɪɴᴄᴇ✭</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 text-xs">
                {brand.instagram && (
                  <a href={brand.instagram} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-[#00C8FF]">
                    Instagram
                  </a>
                )}
                {brand.facebook && (
                  <a href={brand.facebook} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-[#00C8FF]">
                    Facebook
                  </a>
                )}
                {brand.twitter && (
                  <a href={brand.twitter} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-[#00C8FF]">
                    X
                  </a>
                )}
                {brand.youtube && (
                  <a href={brand.youtube} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-[#00C8FF]">
                    YouTube
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {brand.name}. All rights reserved.</p>
          <p className="text-slate-300">
            Direct UPI QR (GPay, PhonePe, Paytm, BHIM) · Cash on Delivery · Flat ₹10 Platform Fee · GST Inclusive
          </p>
        </div>
      </div>
    </footer>
  );
}
