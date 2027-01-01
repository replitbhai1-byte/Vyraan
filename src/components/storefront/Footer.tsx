import { ArrowUpRight } from 'lucide-react';
import { BrandSettings, Category, StorefrontRoute, WebsiteSettings } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { RevealSection } from '../ui/LuxuryMotion';

interface FooterProps {
  brand: BrandSettings;
  categories: Category[];
  website?: WebsiteSettings;
  onNavigate: (route: StorefrontRoute) => void;
}

export function Footer({ brand, website, onNavigate }: FooterProps) {
  const copyrightText =
    website?.footerCopyright?.trim() || `© 2027 ${brand.name}. All rights reserved.`;
  const descriptionText =
    website?.footerDescription?.trim() ||
    'An exclusive house for refined menswear, womenswear, and considered fashion accessories crafted with lasting materiality and quiet poise.';
  const paymentNote =
    website?.footerPaymentNote?.trim() ||
    'Direct UPI QR (GPay, PhonePe, Paytm, BHIM) · Cash on Delivery · Flat ₹10 Platform Fee · GST Inclusive';
  return (
    <footer className="bg-[#0B0D10] text-white border-t border-white/10">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10 lg:py-16">
        <RevealSection className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="focus:outline-none"
            >
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} inverted />
            </button>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-stone-300">
              {brand.tagline}
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone-400">
              {descriptionText}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'new' })}
                className="inline-flex items-center gap-1 bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0B0D10] hover:bg-stone-200 transition-colors"
              >
                New Arrivals <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'track-order' })}
                className="inline-flex items-center gap-1 border border-white/25 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white hover:border-white transition-colors"
              >
                Track Order <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-400">
              Collections
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-200">
              {[
                { label: 'Men', route: { view: 'shop', gender: 'men' } as StorefrontRoute },
                { label: 'Women', route: { view: 'shop', gender: 'women' } as StorefrontRoute },
                { label: 'Clothing', route: { view: 'shop', category: 'clothing' } as StorefrontRoute },
                { label: 'Accessories', route: { view: 'shop', category: 'accessories' } as StorefrontRoute },
                { label: 'New Arrivals', route: { view: 'shop', collection: 'new' } as StorefrontRoute },
                { label: 'Sale', route: { view: 'shop', collection: 'price-drop' } as StorefrontRoute },
              ].map((link) => (
                <li key={link.label}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.route)}
                    className="link-luxury hover:text-white transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-400">
              Customer &amp; Policies
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-200">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'account', tab: 'profile' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Customer Portal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'track-order' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Track Your Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'return-policy' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Return &amp; Refund Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'support' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Help &amp; Support Center
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'about' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'contact' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'privacy' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'terms' })}
                  className="hover:text-white hover:underline underline-offset-4 transition-colors"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-400">
              Contact
            </h3>
            <div className="mt-4 space-y-2.5 text-sm text-stone-300">
              <p>
                <a href="mailto:velaroux11@gmail.com" className="hover:text-white transition-colors">
                  velaroux11@gmail.com
                </a>
              </p>
              <p className="leading-relaxed">{brand.address}</p>
              <div className="mt-3 border-t border-white/10 pt-3 text-xs text-stone-300 space-y-1">
                <p>
                  <span className="text-stone-400">CEO:</span>{' '}
                  <span className="font-semibold text-white">Anurag</span>
                </p>
                <p>
                  <span className="text-stone-400">Producer:</span>{' '}
                  <span className="font-semibold text-white">✭ᴘʀɪɴᴄᴇ✭</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 text-xs">
                {brand.instagram && (
                  <a href={brand.instagram} target="_blank" rel="noreferrer" className="text-stone-400 hover:text-white">
                    Instagram
                  </a>
                )}
                {brand.facebook && (
                  <a href={brand.facebook} target="_blank" rel="noreferrer" className="text-stone-400 hover:text-white">
                    Facebook
                  </a>
                )}
                {brand.twitter && (
                  <a href={brand.twitter} target="_blank" rel="noreferrer" className="text-stone-400 hover:text-white">
                    X
                  </a>
                )}
                {brand.youtube && (
                  <a href={brand.youtube} target="_blank" rel="noreferrer" className="text-stone-400 hover:text-white">
                    YouTube
                  </a>
                )}
              </div>
            </div>
          </div>
        </RevealSection>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-stone-400 sm:flex-row sm:items-center sm:justify-between">
          <p>{copyrightText}</p>
          <p className="text-stone-300">{paymentNote}</p>
        </div>
      </div>
    </footer>
  );
}
