import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  PackageCheck,
  QrCode,
  ReceiptIndianRupee,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, calcDiscountPercent, formatINR } from '../../data/seed';
import { useScrollReveal } from '../../hooks/useMotion';
import { api } from '../../services/api';
import {
  Banner,
  BrandSettings,
  Category,
  HomepageSettings,
  Product,
  StorefrontRoute,
} from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';
import { ProductGridSkeleton } from '../ui/Skeleton';
import { FlashSaleSection } from './FlashSaleBar';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  brand: BrandSettings;
  homepage: HomepageSettings;
  categories: Category[];
  products: Product[];
  recentlyViewedIds: string[];
  banners: Banner[];
  wishlist: string[];
  compareIds?: string[];
  onNavigate: (route: StorefrontRoute) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare?: (productId: string) => void;
  onQuickView?: (productId: string) => void;
  onNotify: (msg: string) => void;
}

function RevealBlock({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { ref, visible } = useScrollReveal<HTMLDivElement>(0.08);
  return (
    <div ref={ref} className={`vyraan-reveal ${visible ? 'vyraan-visible' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function HomeView({
  brand,
  homepage,
  categories,
  products,
  recentlyViewedIds,
  banners,
  wishlist,
  compareIds = [],
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onQuickView,
  onNotify,
}: HomeViewProps) {
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeTab, setActiveTab] = useState<'bestsellers' | 'trending' | 'new'>('bestsellers');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [tabLoading, setTabLoading] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [subscribedMsg, setSubscribedMsg] = useState('');
  const carouselRef = useRef<HTMLDivElement>(null);

  const heroSlides = useMemo(
    () => [
      {
        eyebrow: homepage.heroEyebrow || 'VYRAAN 2026 Collection',
        heading: homepage.heroHeading || 'Curated Essentials. Engineered for Daily Life.',
        subheading:
          homepage.heroSubheading ||
          'Luxury-inspired fashion, precision mobile accessories, and refined homeware with transparent ₹10 platform pricing.',
        cta: homepage.heroCtaLabel || 'Shop Now',
        image: ASSETS.hero,
        target: { view: 'shop' } as StorefrontRoute,
      },
      {
        eyebrow: 'Fashion Collection',
        heading: 'Tailored silhouettes built for modern India.',
        subheading:
          'Breathable linen essentials, structured everyday bags, and timeless statement layers.',
        cta: 'Explore Fashion',
        image: ASSETS.heroFashion,
        target: { view: 'shop', category: 'fashion' } as StorefrontRoute,
      },
      {
        eyebrow: 'Mobile Accessories',
        heading: 'Precision audio & fast power on the move.',
        subheading:
          'Noise-cancelling wireless earbuds, compact GaN chargers, and minimalist magnetic protection.',
        cta: 'Shop Tech Gear',
        image: ASSETS.heroTech,
        target: { view: 'shop', category: 'mobile-accessories' } as StorefrontRoute,
      },
      {
        eyebrow: 'Home & Kitchen',
        heading: 'Calm ceramics & architectural living.',
        subheading:
          'Sculpted stoneware, smoked borosilicate glassware, and warm cordless ambient lamps.',
        cta: 'Shop Home & Kitchen',
        image: ASSETS.catHome,
        target: { view: 'shop', category: 'home-kitchen' } as StorefrontRoute,
      },
      {
        eyebrow: 'Season Best Deals',
        heading: 'Free delivery above ₹999 on every drop.',
        subheading:
          'Save on top-rated VYRAAN picks with honest upfront pricing and verified buyer protection.',
        cta: 'View All Deals',
        image: ASSETS.dealsBanner,
        target: { view: 'shop', collection: 'price-drop' } as StorefrontRoute,
      },
    ],
    [homepage]
  );

  useEffect(() => {
    if (heroPaused) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const id = window.setInterval(() => setHeroSlide((s) => (s + 1) % heroSlides.length), 6200);
    return () => window.clearInterval(id);
  }, [heroSlides.length, heroPaused]);

  const publishedProducts = useMemo(
    () => products.filter((p) => p.status === 'Published'),
    [products]
  );
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const dealTickerProducts = useMemo(() => {
    return [...publishedProducts]
      .sort((a, b) => calcDiscountPercent(b.mrp, b.price) - calcDiscountPercent(a.mrp, a.price))
      .slice(0, 6);
  }, [publishedProducts]);

  const filteredCurated = useMemo(() => {
    const base =
      activeCategoryFilter === 'all'
        ? publishedProducts
        : publishedProducts.filter((p) => p.categoryId === activeCategoryFilter);

    const pool =
      activeTab === 'bestsellers'
        ? base.filter((p) => p.bestSeller)
        : activeTab === 'trending'
          ? base.filter((p) => p.trending)
          : base.filter((p) => p.newArrival);

    return (pool.length > 0 ? pool : base).slice(0, 4);
  }, [publishedProducts, activeTab, activeCategoryFilter]);

  const topRated = useMemo(
    () => [...publishedProducts].sort((a, b) => b.rating - a.rating).slice(0, 8),
    [publishedProducts]
  );

  const recentlyViewed = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => publishedProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, publishedProducts]
  );

  const offerBanner = banners.find((b) => b.active && b.placement === 'Offer Split');
  const currentSlide = heroSlides[heroSlide] ?? heroSlides[0];

  const categoryMosaic = useMemo(() => {
    const tiles = [
      {
        title: "Men's & Women's Fashion",
        subtitle: 'Tailored everyday style',
        image: ASSETS.catFashion,
        route: { view: 'shop', category: 'fashion' } as StorefrontRoute,
      },
      {
        title: 'Bags & Accessories',
        subtitle: 'Structured carry',
        image: ASSETS.prodTote,
        route: { view: 'shop', category: 'fashion', subcategory: 'Bags' } as StorefrontRoute,
      },
      {
        title: 'Audio & Earbuds',
        subtitle: 'Pure wireless clarity',
        image: ASSETS.prodEarbuds,
        route: { view: 'shop', category: 'mobile-accessories', subcategory: 'Audio' } as StorefrontRoute,
      },
      {
        title: 'Mobile Accessories',
        subtitle: 'Fast GaN power & cases',
        image: ASSETS.catMobile,
        route: { view: 'shop', category: 'mobile-accessories' } as StorefrontRoute,
      },
      {
        title: 'Home & Kitchen',
        subtitle: 'Modern stoneware & tools',
        image: ASSETS.catHomeAlt,
        route: { view: 'shop', category: 'home-kitchen' } as StorefrontRoute,
      },
      {
        title: 'Lighting & Decor',
        subtitle: 'Ambient interiors',
        image: ASSETS.catHome,
        route: { view: 'shop', category: 'home-kitchen', subcategory: 'Lighting' } as StorefrontRoute,
      },
      {
        title: 'Trending Now',
        subtitle: 'Most wanted drops',
        image: ASSETS.heroAlt,
        route: { view: 'shop', collection: 'trending' } as StorefrontRoute,
      },
      {
        title: 'Top Deals',
        subtitle: 'Limited-time offers',
        image: ASSETS.dealsBanner,
        route: { view: 'shop', collection: 'price-drop' } as StorefrontRoute,
      },
    ];
    return tiles;
  }, []);

  const handleTabSwitch = (next: 'bestsellers' | 'trending' | 'new') => {
    if (next === activeTab) return;
    setActiveTab(next);
    setTabLoading(true);
    window.setTimeout(() => setTabLoading(false), 180);
  };

  const handleCopyCoupon = () => {
    navigator.clipboard?.writeText('VYRAAN10').catch(() => {});
    onNotify('Coupon code VYRAAN10 copied! Apply it inside your bag.');
  };

  const handleNewsletter = async (e: FormEvent) => {
    e.preventDefault();
    const email = newsletterEmail.trim();
    if (!email || !email.includes('@')) {
      onNotify('Please enter a valid email address.');
      return;
    }
    setSubscribing(true);
    try {
      const res = await api.subscribeNewsletter(email);
      setSubscribed(true);
      setSubscribedMsg(res.message);
      setNewsletterEmail('');
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setSubscribing(false);
    }
  };

  const scrollCarousel = (dir: number) => {
    carouselRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <div className="bg-[#F8FAFC]">
      {/* 1. BENTO HERO GRID (Inspired by reference video layout, original VYRAAN identity) */}
      <section className="bg-white border-b border-[#E6ECF5]">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-10 lg:py-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
            {/* Left 8-col Interactive Hero Slider */}
            <div
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="group relative min-h-[340px] sm:min-h-[420px] lg:col-span-8 lg:min-h-[460px] overflow-hidden rounded-3xl bg-[#0B1221]"
            >
              {heroSlides.map((slide, idx) => {
                const active = idx === heroSlide;
                return (
                  <div
                    key={slide.eyebrow}
                    aria-hidden={!active}
                    className={`absolute inset-0 transition-opacity duration-700 ${
                      active ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
                    }`}
                  >
                    <img
                      src={slide.image}
                      alt={slide.heading}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover object-center ${
                        active ? 'animate-hero-kenburns' : ''
                      }`}
                    />
                  </div>
                );
              })}

              {/* Crisp dark editorial scrim on left for guaranteed WCAG contrast */}
              <div
                className="absolute inset-0 z-[2] bg-gradient-to-r from-[#0B1221]/92 via-[#0B1221]/68 to-[#0B1221]/10"
                aria-hidden="true"
              />

              {/* Content */}
              <div
                key={heroSlide}
                className="relative z-10 flex h-full max-w-xl flex-col justify-center p-7 sm:p-10 lg:p-12"
              >
                <p className="hero-mask-inner text-xs font-semibold tracking-[0.16em] text-[#00C8FF] uppercase">
                  {currentSlide.eyebrow}
                </p>
                <h1
                  className="hero-mask-inner mt-3 font-display text-[clamp(1.9rem,3.6vw,3.25rem)] font-bold leading-[1.08] text-white"
                  style={{ animationDelay: '70ms' }}
                >
                  {currentSlide.heading}
                </h1>
                <p
                  className="hero-mask-inner mt-3.5 max-w-md text-sm sm:text-[15px] leading-relaxed text-slate-200"
                  style={{ animationDelay: '130ms' }}
                >
                  {currentSlide.subheading}
                </p>
                <div
                  className="mt-6 flex flex-wrap items-center gap-3 animate-vyraan-in"
                  style={{ animationDelay: '180ms' }}
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(currentSlide.target)}
                    className="btn-luxury-sweep inline-flex items-center gap-2 rounded-full bg-[#2563FF] px-6 py-3 text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(37,99,255,0.65)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
                  >
                    {currentSlide.cta}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                    className="rounded-full border border-white/25 bg-white/10 px-5 py-3 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-[#101828] whitespace-nowrap"
                  >
                    Explore Deals
                  </button>
                </div>
              </div>

              {/* Prev / Next Arrows */}
              <button
                type="button"
                onClick={() => setHeroSlide((s) => (s - 1 + heroSlides.length) % heroSlides.length)}
                aria-label="Previous slide"
                className="absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#101828] opacity-0 shadow-md backdrop-blur-sm transition-all duration-200 hover:bg-white group-hover:opacity-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setHeroSlide((s) => (s + 1) % heroSlides.length)}
                aria-label="Next slide"
                className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#101828] opacity-0 shadow-md backdrop-blur-sm transition-all duration-200 hover:bg-white group-hover:opacity-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Progress Indicators */}
              <div className="absolute bottom-5 left-7 sm:left-10 lg:left-12 z-20 flex items-center gap-2">
                {heroSlides.map((s, idx) => (
                  <button
                    key={s.eyebrow}
                    type="button"
                    onClick={() => setHeroSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${s.eyebrow}`}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === heroSlide ? 'w-9 bg-[#00C8FF]' : 'w-3 bg-white/40 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Right 4-col Stacked Editorial Promo Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 lg:col-span-4 gap-4">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'new' })}
                className="group relative flex min-h-[210px] lg:min-h-0 flex-1 flex-col justify-end overflow-hidden rounded-3xl bg-[#0B1221] p-6 text-left"
              >
                <img
                  src={ASSETS.promoArrivals}
                  alt="Just Arrived collection"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/90 via-[#0B1221]/35 to-transparent" />
                <div className="relative z-10">
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#00C8FF] uppercase">
                    New Season
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">Just Arrived</h2>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-white group-hover:text-[#00C8FF] transition-colors">
                    Explore Now <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'bestsellers' })}
                className="group relative flex min-h-[210px] lg:min-h-0 flex-1 flex-col justify-end overflow-hidden rounded-3xl bg-[#0B1221] p-6 text-left"
              >
                <img
                  src={ASSETS.promoBestsellers}
                  alt="Bestsellers collection"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/90 via-[#0B1221]/35 to-transparent" />
                <div className="relative z-10">
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#7DD3FC] uppercase">
                    Customer Favourites
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">Bestsellers</h2>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-white group-hover:text-[#00C8FF] transition-colors">
                    Shop Favourites <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* 2. 4-Column Trust & Value Proposition Bar */}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { icon: ReceiptIndianRupee, title: 'Pricing', desc: 'GST inclusive upfront' },
              { icon: QrCode, title: 'Platform Fee', desc: 'Flat ₹10 per order' },
              { icon: Truck, title: 'Delivery', desc: 'Free above ₹999' },
              { icon: ShieldCheck, title: 'Protection', desc: 'Damaged / wrong covered' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] px-4 py-3.5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#E6ECF5] text-[#2563FF]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#667085]">
                      {item.title}
                    </p>
                    <p className="truncate text-xs sm:text-[13px] font-bold text-[#101828]">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Slim Live Deals Strip (Real published products) */}
      {dealTickerProducts.length > 0 && (
        <section className="border-b border-[#E6ECF5] bg-white">
          <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-3 sm:px-6 lg:px-10">
            <div className="hidden sm:flex shrink-0 items-center gap-2 pr-3 border-r border-[#E6ECF5]">
              <span className="text-xs font-bold text-[#101828] whitespace-nowrap">Featured Drops</span>
            </div>
            <div className="flex flex-1 items-center gap-3 overflow-x-auto scrollbar-none py-0.5">
              {dealTickerProducts.map((prod) => {
                const disc = calcDiscountPercent(prod.mrp, prod.price);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => onNavigate({ view: 'product', productId: prod.id })}
                    className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-[#E6ECF5] bg-[#F8FAFC] px-2.5 py-1.5 pr-3.5 text-left transition-all hover:border-[#2563FF]/50 hover:bg-white"
                  >
                    <ProductArtwork
                      src={prod.image}
                      alt={prod.name}
                      artworkKey={prod.artworkKey}
                      className="h-9 w-9 shrink-0 rounded-lg bg-white"
                    />
                    <div className="min-w-0">
                      <p className="max-w-[130px] truncate text-xs font-semibold text-[#101828] group-hover:text-[#2563FF]">
                        {prod.name}
                      </p>
                      <p className="text-[11px] font-bold text-[#101828] tabular-nums">
                        {formatINR(prod.price)}{' '}
                        {disc > 0 && (
                          <span className="ml-1 font-semibold text-[#2563FF]">−{disc}%</span>
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. Bento "Shop by Category" Image Mosaic */}
      {homepage.showCategories && (
        <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-14">
          <RevealBlock>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#2563FF] uppercase">
                  Browse Departments
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#101828] sm:text-3xl">
                  Shop by Category
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop' })}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#101828] hover:text-[#2563FF] whitespace-nowrap"
              >
                View all <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3.5 md:grid-cols-4 lg:grid-cols-5">
              {/* Left Tall Featured Card */}
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', category: 'home-kitchen' })}
                className="group relative col-span-2 row-span-1 min-h-[220px] md:col-span-2 lg:col-span-1 lg:row-span-2 lg:min-h-[340px] flex flex-col justify-end overflow-hidden rounded-3xl bg-[#0B1221] p-5 text-left"
              >
                <img
                  src={ASSETS.catHome}
                  alt="Home & Kitchen collection"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/92 via-[#0B1221]/30 to-transparent" />
                <div className="relative z-10">
                  <p className="text-[11px] font-semibold text-[#00C8FF]">Signature Edit</p>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">
                    Home &amp; Living
                  </h3>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-white">
                    Explore <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>

              {/* Right 8 Image Category Tiles */}
              {categoryMosaic.map((tile) => (
                <button
                  key={tile.title}
                  type="button"
                  onClick={() => onNavigate(tile.route)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[#BFD4FF] hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F8FC]">
                    <img
                      src={tile.image}
                      alt={tile.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3">
                    <p className="truncate text-xs sm:text-[13px] font-bold text-[#101828] group-hover:text-[#2563FF]">
                      {tile.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#667085]">{tile.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 5. Tabbed Best Sellers / Trending / New Arrivals with Category Filter Chips */}
      {(homepage.showBestSellers || homepage.showTrending || homepage.showNewArrivals) && (
        <section className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#2563FF] uppercase">
                  Customer Favourites
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#101828] sm:text-3xl">
                  {activeTab === 'bestsellers'
                    ? 'Best Sellers'
                    : activeTab === 'trending'
                      ? 'Trending Now'
                      : 'New Arrivals'}
                </h2>
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-full border border-[#E6ECF5] bg-white p-1 self-start sm:self-auto"
                role="tablist"
              >
                {[
                  { id: 'bestsellers' as const, label: 'Best Sellers', show: homepage.showBestSellers },
                  { id: 'trending' as const, label: 'Trending', show: homepage.showTrending },
                  { id: 'new' as const, label: 'New Arrivals', show: homepage.showNewArrivals },
                ]
                  .filter((t) => t.show)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => handleTabSwitch(t.id)}
                      className={`relative rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeTab === t.id ? 'text-white' : 'text-[#667085] hover:text-[#101828]'
                      }`}
                    >
                      {activeTab === t.id && (
                        <motion.span
                          layoutId="home-curated-tab"
                          className="absolute inset-0 rounded-full bg-[#2563FF]"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Horizontal category filter pills */}
            <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveCategoryFilter('all')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeCategoryFilter === 'all'
                    ? 'bg-[#101828] text-white'
                    : 'border border-[#E6ECF5] bg-white text-[#475467] hover:border-[#2563FF] hover:text-[#2563FF]'
                }`}
              >
                All Departments
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCategoryFilter(c.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    activeCategoryFilter === c.id
                      ? 'bg-[#101828] text-white'
                      : 'border border-[#E6ECF5] bg-white text-[#475467] hover:border-[#2563FF] hover:text-[#2563FF]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {tabLoading ? (
                <ProductGridSkeleton count={4} />
              ) : filteredCurated.length === 0 ? (
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                  No products found in this filter yet.
                </div>
              ) : (
                <div
                  key={`${activeTab}-${activeCategoryFilter}`}
                  className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
                >
                  {filteredCurated.map((prod, idx) => (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      staggerIndex={idx}
                      categoryName={categoryMap.get(prod.categoryId)}
                      wishlisted={wishlist.includes(prod.id)}
                      compared={compareIds.includes(prod.id)}
                      onSelect={() => onNavigate({ view: 'product', productId: prod.id })}
                      onAddToCart={() => onAddToCart(prod.id)}
                      onToggleWishlist={() => onToggleWishlist(prod.id)}
                      onToggleCompare={onToggleCompare ? () => onToggleCompare(prod.id) : undefined}
                      onQuickView={onQuickView ? () => onQuickView(prod.id) : undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 6. Limited-Time Deals Obsidian Showcase */}
      {homepage.showOffers && (
        <FlashSaleSection
          products={publishedProducts}
          onSelectProduct={(id) => onNavigate({ view: 'product', productId: id })}
          onAddToCart={onAddToCart}
          onViewAllDeals={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
        />
      )}

      {/* 7. Top Rated & Recommended Horizontal Rail */}
      {topRated.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#2563FF] uppercase">
                  Recommended For You
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#101828] sm:text-3xl">
                  Top Rated &amp; Most Loved
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Scroll products left"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE7FB] bg-white text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Scroll products right"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DCE7FB] bg-white text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              ref={carouselRef}
              className="mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 scroll-smooth"
            >
              {topRated.map((prod, idx) => (
                <div key={prod.id} className="w-[260px] shrink-0 snap-start sm:w-[290px]">
                  <ProductCard
                    product={prod}
                    staggerIndex={idx}
                    categoryName={categoryMap.get(prod.categoryId)}
                    wishlisted={wishlist.includes(prod.id)}
                    compared={compareIds.includes(prod.id)}
                    onSelect={() => onNavigate({ view: 'product', productId: prod.id })}
                    onAddToCart={() => onAddToCart(prod.id)}
                    onToggleWishlist={() => onToggleWishlist(prod.id)}
                    onToggleCompare={onToggleCompare ? () => onToggleCompare(prod.id) : undefined}
                    onQuickView={onQuickView ? () => onQuickView(prod.id) : undefined}
                  />
                </div>
              ))}
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 8. Split Offer Banner (from Admin Banner DB) */}
      {homepage.showOffers && offerBanner && (
        <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="group relative grid grid-cols-1 items-stretch overflow-hidden rounded-3xl bg-[#0B1221] shadow-[0_32px_70px_-32px_rgba(16,24,40,0.45)] lg:grid-cols-2">
              <div className="relative z-10 flex flex-col justify-center p-8 sm:p-12 lg:p-14">
                <div
                  className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-[#2563FF]/30 blur-[80px]"
                  aria-hidden="true"
                />
                <p className="relative text-xs font-semibold tracking-[0.16em] text-[#00C8FF] uppercase">
                  Exclusive Offer
                </p>
                <h2 className="relative mt-2.5 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                  {offerBanner.title}
                </h2>
                <p className="relative mt-3 max-w-md text-sm leading-relaxed text-slate-300">
                  {offerBanner.subtitle}
                </p>
                <div className="relative mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        view: 'shop',
                        category:
                          offerBanner.targetCategory === 'all'
                            ? undefined
                            : offerBanner.targetCategory,
                      })
                    }
                    className="btn-luxury-sweep inline-flex items-center gap-2 rounded-full bg-[#2563FF] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    {offerBanner.ctaLabel} <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    className="inline-flex items-center gap-2 rounded-full border border-dashed border-[#00C8FF]/60 bg-white/8 px-5 py-3 font-mono-tabular text-xs font-semibold text-[#7DD3FC] hover:bg-white/15"
                  >
                    VYRAAN10 <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="relative min-h-[260px] overflow-hidden bg-[#101828]">
                <ProductArtwork
                  src={offerBanner.image}
                  alt={offerBanner.title}
                  className="h-full w-full"
                  imgClassName="h-full w-full object-cover transition-transform duration-1000 group-hover:scale-105"
                />
              </div>
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 9. Dark Experience Showcase Band (inspired by reference video dark tracking showcase) */}
      {homepage.showWhyVyraan && (
        <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="relative grid grid-cols-1 items-center gap-10 overflow-hidden rounded-3xl bg-[#0B1221] p-8 sm:p-12 lg:grid-cols-12">
              <div
                className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#2563FF]/25 blur-[100px]"
                aria-hidden="true"
              />
              <div className="relative z-10 lg:col-span-7">
                <p className="text-xs font-semibold tracking-[0.16em] text-[#00C8FF] uppercase">
                  Built For Transparent Commerce
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                  Shop, track, and reorder with complete clarity.
                </h2>
                <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    {
                      icon: PackageCheck,
                      title: 'Live order tracking',
                      desc: 'Check shipment status and courier updates directly from your account.',
                    },
                    {
                      icon: QrCode,
                      title: 'Direct UPI QR & COD',
                      desc: 'Server-verified order totals with zero hidden fees or fake checkouts.',
                    },
                    {
                      icon: RefreshCw,
                      title: 'Fast reorder',
                      desc: 'Access past purchases and saved items anytime in your portal.',
                    },
                    {
                      icon: Star,
                      title: 'Buyer protection',
                      desc: 'Defective, damaged, wrong, or misrepresented items covered under Indian law.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
                      >
                        <Icon className="h-5 w-5 text-[#00C8FF]" />
                        <h3 className="mt-2.5 text-sm font-bold text-white">{item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Clean Order Tracking Preview Card */}
              <div className="relative z-10 lg:col-span-5">
                <div className="mx-auto max-w-sm rounded-3xl border border-white/15 bg-white p-6 text-[#101828] shadow-2xl">
                  <div className="flex items-center justify-between border-b border-[#E6ECF5] pb-3.5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                        Order Status
                      </p>
                      <p className="font-display text-lg font-bold text-[#101828]">
                        Transparent Every Step
                      </p>
                    </div>
                    <CheckCircle2 className="h-6 w-6 text-[#2563FF]" />
                  </div>
                  <div className="mt-4 space-y-3 text-xs">
                    {[
                      { label: 'Order placed & price locked', done: true },
                      { label: 'Quality inspection & packed', done: true },
                      { label: 'Dispatched with tracking ID', done: true },
                      { label: 'Delivered to your doorstep', done: false },
                    ].map((s) => (
                      <div key={s.label} className="flex items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            s.done
                              ? 'bg-[#2563FF] text-white'
                              : 'border border-[#DCE7FB] bg-[#F5F8FC] text-[#667085]'
                          }`}
                        >
                          {s.done ? '✓' : '·'}
                        </span>
                        <span className={s.done ? 'font-semibold text-[#101828]' : 'text-[#667085]'}>
                          {s.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'track-order' })}
                    className="btn-luxury-sweep mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#101828] text-xs font-semibold text-white hover:bg-[#2563FF] transition-colors"
                  >
                    Track Your Order <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 10. Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <RevealBlock>
            <h2 className="font-display text-2xl font-bold text-[#101828]">Recently Viewed</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {recentlyViewed.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'product', productId: prod.id })}
                  className="group flex items-center gap-3 rounded-2xl border border-[#E6ECF5] bg-white p-3 text-left transition-all hover:border-[#2563FF]/50 hover:shadow-sm"
                >
                  <ProductArtwork
                    src={prod.image}
                    alt={prod.name}
                    artworkKey={prod.artworkKey}
                    className="h-14 w-16 shrink-0 rounded-xl bg-[#F5F8FC]"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#101828] group-hover:text-[#2563FF]">
                      {prod.name}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#101828]">
                      {formatINR(prod.price)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 11. Newsletter */}
      {homepage.showNewsletter && (
        <section className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="ice-grid mx-auto max-w-3xl rounded-3xl border border-[#DCE7FB] bg-gradient-to-br from-[#F5F8FC] via-white to-[#EFF6FF] p-8 sm:p-12 text-center">
              <p className="text-xs font-semibold tracking-[0.16em] text-[#2563FF] uppercase">
                Stay Connected
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#101828] sm:text-4xl">
                Early Access to Next Drops
              </h2>
              <p className="mt-2 text-sm text-[#667085]">
                Join {brand.name} for member offers, new arrivals, and seasonal price drops.
              </p>
              {subscribed ? (
                <p className="mt-6 rounded-full border border-emerald-200 bg-emerald-50 px-6 py-3 text-sm font-semibold text-emerald-700 animate-vyraan-in">
                  {subscribedMsg || `Thank you for subscribing to ${brand.name}!`}
                </p>
              ) : (
                <form
                  onSubmit={handleNewsletter}
                  className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center"
                >
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="h-12 w-full rounded-full border border-[#D8E2F0] bg-white px-5 text-sm text-[#101828] focus:border-[#2563FF] focus:outline-none focus:ring-4 focus:ring-[#2563FF]/10 sm:max-w-sm"
                  />
                  <button
                    type="submit"
                    disabled={subscribing}
                    className="btn-luxury-sweep h-12 rounded-full bg-[#2563FF] px-7 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {subscribing ? 'Subscribing...' : 'Subscribe'}
                  </button>
                </form>
              )}
            </div>
          </RevealBlock>
        </section>
      )}
    </div>
  );
}
