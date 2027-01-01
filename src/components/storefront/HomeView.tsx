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
import { FASHION_IMAGES, matchesGenderFilter } from '../../data/fashion';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { useScrollReveal } from '../../hooks/useMotion';
import { api } from '../../services/api';
import {
  Banner,
  BrandSettings,
  Category,
  HomepageSettings,
  Product,
  StorefrontRoute,
  StylePreference,
} from '../../types';
import { LUXURY_EASE, LuxuryLine } from '../ui/LuxuryMotion';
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
  stylePreference?: StylePreference | null;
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
  stylePreference,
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
  const [activeGenderFilter, setActiveGenderFilter] = useState<'all' | 'men' | 'women'>(
    stylePreference ?? 'all'
  );
  const [tabLoading, setTabLoading] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [subscribedMsg, setSubscribedMsg] = useState('');
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stylePreference) {
      setActiveGenderFilter(stylePreference);
    }
  }, [stylePreference]);

  const heroSlides = useMemo(
    () => [
      {
        eyebrow: homepage.heroEyebrow || 'VYRAAN 2027 Edit',
        heading: homepage.heroHeading || 'Architectural Silhouettes. Timeless Accessories.',
        subheading:
          homepage.heroSubheading ||
          'Refined menswear, womenswear, and leather essentials tailored for the modern wardrobe.',
        cta: homepage.heroCtaLabel || 'Explore Collection',
        image: homepage.heroImage || FASHION_IMAGES.heroBanner,
        target: stylePreference
          ? ({ view: 'shop', gender: stylePreference } as StorefrontRoute)
          : ({ view: 'shop' } as StorefrontRoute),
      },
      {
        eyebrow: "Men's Wardrobe",
        heading: 'Sharp tailoring meets effortless everyday ease.',
        subheading:
          'Crisp shirts, structured jackets, relaxed trousers, and understated leather accents.',
        cta: 'Shop MEN',
        image: FASHION_IMAGES.onboardingMen,
        target: { view: 'shop', gender: 'men' } as StorefrontRoute,
      },
      {
        eyebrow: "Women's Wardrobe",
        heading: 'Fluid form, sculpted knitwear & evening elegance.',
        subheading:
          'Modern dresses, refined tops, tonal tailoring, structured bags, and fashion jewellery.',
        cta: 'Shop WOMEN',
        image: FASHION_IMAGES.onboardingWomen,
        target: { view: 'shop', gender: 'women' } as StorefrontRoute,
      },
      {
        eyebrow: 'Accessories Edit',
        heading: 'Minimalist leather goods, eyewear & watches.',
        subheading:
          'Finishing pieces chosen for proportion, durability, and quiet luxury appeal.',
        cta: 'Shop Accessories',
        image: FASHION_IMAGES.accessoriesEdit,
        target: { view: 'shop', category: 'accessories' } as StorefrontRoute,
      },
    ],
    [stylePreference]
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
      activeGenderFilter === 'all'
        ? publishedProducts
        : publishedProducts.filter((p) => matchesGenderFilter(p.gender, activeGenderFilter));

    const pool =
      activeTab === 'bestsellers'
        ? base.filter((p) => p.bestSeller)
        : activeTab === 'trending'
          ? base.filter((p) => p.trending)
          : base.filter((p) => p.newArrival);

    return (pool.length > 0 ? pool : base.length > 0 ? base : publishedProducts).slice(0, 4);
  }, [publishedProducts, activeTab, activeGenderFilter]);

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

  const DEFAULT_ORDER = ['categories', 'catalogTabs', 'offers', 'whyVyraan', 'newsletter'];
  const activeOrder =
    homepage.sectionOrder && homepage.sectionOrder.length > 0
      ? homepage.sectionOrder
      : DEFAULT_ORDER;
  const ORDER_CLASSES = ['order-1', 'order-2', 'order-3', 'order-4', 'order-5'] as const;
  const orderClass = (id: string) => {
    const idx = activeOrder.indexOf(id);
    return ORDER_CLASSES[idx >= 0 && idx < 5 ? idx : 4];
  };

  return (
    <div className="bg-[#FAF9F6]">
      {/* 1. LUXURY EDITORIAL CAMPAIGN HERO */}
      <section className="bg-white border-b border-stone-200">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-10 lg:py-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
            {/* Left 8-col Hero Slider */}
            <div
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="group relative min-h-[380px] sm:min-h-[440px] lg:col-span-8 lg:min-h-[500px] overflow-hidden bg-[#0B0D10]"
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
                      className={`h-full w-full object-cover object-top ${
                        active ? 'animate-hero-kenburns' : ''
                      }`}
                    />
                  </div>
                );
              })}

              <div
                className="absolute inset-0 z-[2] bg-gradient-to-r from-[#0B0D10]/85 via-[#0B0D10]/45 to-transparent"
                aria-hidden="true"
              />

              <div
                key={heroSlide}
                className="relative z-10 flex h-full max-w-xl flex-col justify-center p-7 sm:p-10 lg:p-14"
              >
                <p className="hero-mask-inner text-[11px] font-semibold tracking-[0.24em] text-stone-200 uppercase">
                  {currentSlide.eyebrow}
                </p>
                <h1
                  className="hero-mask-inner mt-3 font-display text-[clamp(2rem,3.8vw,3.4rem)] font-semibold leading-[1.06] text-white"
                  style={{ animationDelay: '70ms' }}
                >
                  {currentSlide.heading}
                </h1>
                <p
                  className="hero-mask-inner mt-4 max-w-md text-sm sm:text-[15px] leading-relaxed text-stone-200"
                  style={{ animationDelay: '130ms' }}
                >
                  {currentSlide.subheading}
                </p>
                <div
                  className="mt-7 flex flex-wrap items-center gap-3 animate-vyraan-in"
                  style={{ animationDelay: '180ms' }}
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(currentSlide.target)}
                    className="inline-flex items-center gap-2 bg-white px-7 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#0B0D10] transition hover:bg-stone-200 whitespace-nowrap"
                  >
                    {currentSlide.cta}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                    className="border border-white/40 bg-black/20 px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white backdrop-blur-xs transition hover:bg-white hover:text-[#0B0D10] whitespace-nowrap"
                  >
                    Shop Sale
                  </button>
                </div>
              </div>

              {/* Prev / Next Arrows */}
              <button
                type="button"
                onClick={() => setHeroSlide((s) => (s - 1 + heroSlides.length) % heroSlides.length)}
                aria-label="Previous slide"
                className="absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#111315] opacity-0 shadow-md backdrop-blur-sm transition-all duration-200 hover:bg-white group-hover:opacity-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setHeroSlide((s) => (s + 1) % heroSlides.length)}
                aria-label="Next slide"
                className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#111315] opacity-0 shadow-md backdrop-blur-sm transition-all duration-200 hover:bg-white group-hover:opacity-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Progress Indicators */}
              <div className="absolute bottom-5 left-7 sm:left-10 lg:left-14 z-20 flex items-center gap-2">
                {heroSlides.map((s, idx) => (
                  <button
                    key={s.eyebrow}
                    type="button"
                    onClick={() => setHeroSlide(idx)}
                    aria-label={`Slide ${idx + 1}: ${s.eyebrow}`}
                    className={`h-1 transition-all duration-300 ${
                      idx === heroSlide ? 'w-10 bg-white' : 'w-4 bg-white/40 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Right 4-col Split MEN / WOMEN Editorial Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 lg:col-span-4 gap-4">
              <motion.button
                type="button"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.65, delay: 0.12, ease: LUXURY_EASE }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => onNavigate({ view: 'shop', gender: 'men' })}
                className="group relative flex min-h-[220px] lg:min-h-0 flex-1 flex-col justify-end overflow-hidden bg-[#0B0D10] p-6 text-left"
              >
                <img
                  src={FASHION_IMAGES.onboardingMen}
                  alt="MEN luxury fashion edit"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/85 via-[#0B0D10]/25 to-transparent" />
                <div className="relative z-10 flex items-end justify-between">
                  <div>
                    <p className="text-[10.5px] font-semibold tracking-[0.22em] text-stone-300 uppercase">
                      {stylePreference === 'men' ? 'Your Style Edit' : 'Department'}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold tracking-[0.12em] text-white">
                      MEN
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
                    Explore <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </motion.button>

              <motion.button
                type="button"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.65, delay: 0.22, ease: LUXURY_EASE }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => onNavigate({ view: 'shop', gender: 'women' })}
                className="group relative flex min-h-[220px] lg:min-h-0 flex-1 flex-col justify-end overflow-hidden bg-[#0B0D10] p-6 text-left"
              >
                <img
                  src={FASHION_IMAGES.onboardingWomen}
                  alt="WOMEN luxury fashion edit"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/85 via-[#0B0D10]/25 to-transparent" />
                <div className="relative z-10 flex items-end justify-between">
                  <div>
                    <p className="text-[10.5px] font-semibold tracking-[0.22em] text-stone-300 uppercase">
                      {stylePreference === 'women' ? 'Your Style Edit' : 'Department'}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold tracking-[0.12em] text-white">
                      WOMEN
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
                    Explore <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </motion.button>
            </div>
          </div>

          <LuxuryLine className="mt-6 text-[#111315]" />

          {/* 2. 4-Column Luxury Service Standards */}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { icon: ReceiptIndianRupee, title: 'Pricing', desc: 'GST inclusive upfront' },
              { icon: QrCode, title: 'Platform Fee', desc: 'Flat ₹10 per order' },
              { icon: Truck, title: 'Delivery', desc: 'Free above ₹999' },
              { icon: ShieldCheck, title: 'Protection', desc: 'Verified buyer care' },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.48, delay: idx * 0.06, ease: LUXURY_EASE }}
                  className="flex items-center gap-3 border border-stone-200 bg-[#FAF9F6] px-4 py-3.5 transition-colors hover:border-stone-300 hover:bg-white"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-stone-200 bg-white text-[#111315]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-500">
                      {item.title}
                    </p>
                    <p className="truncate text-xs sm:text-[13px] font-semibold text-[#111315]">
                      {item.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Live Featured Pieces Strip */}
      {dealTickerProducts.length > 0 && (
        <section className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-3 sm:px-6 lg:px-10">
            <div className="hidden sm:flex shrink-0 items-center gap-2 pr-4 border-r border-stone-200">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#111315] whitespace-nowrap">
                Curated Now
              </span>
            </div>
            <div className="flex flex-1 items-center gap-3 overflow-x-auto scrollbar-none py-0.5">
              {dealTickerProducts.map((prod) => {
                const disc = calcDiscountPercent(prod.mrp, prod.price);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => onNavigate({ view: 'product', productId: prod.id })}
                    className="group flex shrink-0 items-center gap-2.5 border border-stone-200 bg-[#FAF9F6] px-2.5 py-1.5 pr-4 text-left transition-colors hover:border-[#111315]"
                  >
                    <ProductArtwork
                      src={prod.image}
                      alt={prod.name}
                      artworkKey={prod.artworkKey}
                      className="h-9 w-9 shrink-0 bg-stone-100"
                    />
                    <div className="min-w-0">
                      <p className="max-w-[150px] truncate text-xs font-semibold text-[#111315]">
                        {prod.name}
                      </p>
                      <p className="text-[11px] font-semibold text-stone-600 tabular-nums">
                        {formatINR(prod.price)}{' '}
                        {disc > 0 && (
                          <span className="ml-1 font-semibold text-rose-700">−{disc}%</span>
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

      {/* Reorderable Storefront Sections controlled by Admin Homepage Editor */}
      <div className="flex flex-col">
      {/* 4. Clothing & Accessories Editorial Showcase */}
      {homepage.showCategories && (
        <section className={`${orderClass('categories')} w-full mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-16`}>
          <RevealBlock>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-stone-500 uppercase">
                  Two Pillars of Dress
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#111315] sm:text-3xl">
                  Clothing &amp; Accessories
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop' })}
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] hover:underline underline-offset-4 whitespace-nowrap"
              >
                View All <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', category: 'clothing' })}
                className="group relative aspect-[4/3] overflow-hidden bg-[#111315] text-left"
              >
                <img
                  src={FASHION_IMAGES.clothingEdit}
                  alt="VYRAAN Clothing collection"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/80 via-[#0B0D10]/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-7 sm:p-8 text-white">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-stone-300">
                    Apparel
                  </p>
                  <h3 className="mt-1 font-display text-3xl font-semibold">Clothing</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-stone-200 max-w-md">
                    T-Shirts, Shirts, Jackets, Knitwear, Trousers, Dresses &amp; Ethnic Wear
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em]">
                    Shop Clothing <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', category: 'accessories' })}
                className="group relative aspect-[4/3] overflow-hidden bg-[#111315] text-left"
              >
                <img
                  src={FASHION_IMAGES.accessoriesEdit}
                  alt="VYRAAN Accessories collection"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/80 via-[#0B0D10]/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-7 sm:p-8 text-white">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-stone-300">
                    Finishing Details
                  </p>
                  <h3 className="mt-1 font-display text-3xl font-semibold">Accessories</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-stone-200 max-w-md">
                    Bags, Wallets, Belts, Caps, Sunglasses, Watches, Jewellery &amp; Scarves
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em]">
                    Shop Accessories <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>
            </div>

            {/* Clean Subcategory Quick Directory */}
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { label: 'T-Shirts', category: 'clothing', sub: 'T-Shirts' },
                { label: 'Shirts', category: 'clothing', sub: 'Shirts' },
                { label: 'Jackets', category: 'clothing', sub: 'Jackets' },
                { label: 'Dresses', category: 'clothing', sub: 'Dresses' },
                { label: 'Bags', category: 'accessories', sub: 'Bags' },
                { label: 'Watches', category: 'accessories', sub: 'Watches' },
                { label: 'Sunglasses', category: 'accessories', sub: 'Sunglasses' },
                { label: 'Jewellery', category: 'accessories', sub: 'Fashion Jewellery' },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'shop', category: item.category, subcategory: item.sub })
                  }
                  className="border border-stone-200 bg-white px-3 py-3 text-center text-xs font-semibold uppercase tracking-[0.12em] text-[#111315] transition-colors hover:border-[#111315] hover:bg-[#111315] hover:text-white"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </RevealBlock>
        </section>
      )}

      {/* 5. Tabbed Curated Collection with MEN / WOMEN Filter */}
      {(homepage.showBestSellers || homepage.showTrending || homepage.showNewArrivals) && (
        <section className={`${orderClass('catalogTabs')} w-full mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10`}>
          <RevealBlock>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-stone-500 uppercase">
                  {stylePreference ? `Curated for ${stylePreference === 'men' ? 'MEN' : 'WOMEN'}` : 'Selected Wardrobe'}
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#111315] sm:text-3xl">
                  {activeTab === 'bestsellers'
                    ? 'Best Sellers'
                    : activeTab === 'trending'
                      ? 'Trending Now'
                      : 'New Arrivals'}
                </h2>
              </div>

              <div
                className="inline-flex items-center gap-1 border border-stone-200 bg-white p-1 self-start sm:self-auto"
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
                      className={`relative px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors whitespace-nowrap ${
                        activeTab === t.id ? 'text-white' : 'text-stone-600 hover:text-[#111315]'
                      }`}
                    >
                      {activeTab === t.id && (
                        <motion.span
                          layoutId="home-curated-tab"
                          className="absolute inset-0 bg-[#111315]"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  ))}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {(
                [
                  { id: 'all', label: 'All Styles' },
                  { id: 'men', label: 'MEN' },
                  { id: 'women', label: 'WOMEN' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGenderFilter(g.id)}
                  className={`shrink-0 border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                    activeGenderFilter === g.id
                      ? 'border-[#111315] bg-[#111315] text-white'
                      : 'border-stone-200 bg-white text-stone-600 hover:border-[#111315] hover:text-[#111315]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {tabLoading ? (
                <ProductGridSkeleton count={4} />
              ) : filteredCurated.length === 0 ? (
                <div className="border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                  New season fashion pieces will appear here as soon as they are published.
                </div>
              ) : (
                <div
                  key={`${activeTab}-${activeGenderFilter}`}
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

      <div className={`${orderClass('offers')} w-full`}>
      {/* 6. Limited-Time Deals Obsidian Showcase */}
      {homepage.showOffers && publishedProducts.length > 0 && (
        <FlashSaleSection
          products={publishedProducts}
          onSelectProduct={(id) => onNavigate({ view: 'product', productId: id })}
          onAddToCart={onAddToCart}
          onViewAllDeals={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
        />
      )}

      {/* 7. Top Rated & Most Loved Horizontal Rail */}
      {topRated.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-stone-500 uppercase">
                  Wardrobe Signatures
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#111315] sm:text-3xl">
                  Most Coveted Pieces
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollCarousel(-1)}
                  aria-label="Scroll products left"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-[#111315] hover:border-[#111315]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarousel(1)}
                  aria-label="Scroll products right"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-[#111315] hover:border-[#111315]"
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
            <div className="group relative grid grid-cols-1 items-stretch overflow-hidden bg-[#0B0D10] shadow-xl lg:grid-cols-2">
              <div className="relative z-10 flex flex-col justify-center p-8 sm:p-12 lg:p-14">
                <p className="relative text-[11px] font-semibold tracking-[0.22em] text-stone-400 uppercase">
                  Private Offer
                </p>
                <h2 className="relative mt-2.5 font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">
                  {offerBanner.title}
                </h2>
                <p className="relative mt-3 max-w-md text-sm leading-relaxed text-stone-300">
                  {offerBanner.subtitle}
                </p>
                <div className="relative mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                    className="inline-flex items-center gap-2 bg-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#0B0D10] hover:bg-stone-200 transition"
                  >
                    {offerBanner.ctaLabel} <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    className="inline-flex items-center gap-2 border border-dashed border-white/40 px-5 py-3 font-mono-tabular text-xs font-semibold text-white hover:bg-white/10"
                  >
                    VYRAAN10 <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="relative min-h-[260px] overflow-hidden bg-[#181A1E]">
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
      </div>

      {/* 9. Brand Standards Band */}
      {homepage.showWhyVyraan && (
        <section className={`${orderClass('whyVyraan')} w-full mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10`}>
          <RevealBlock>
            <div className="relative grid grid-cols-1 items-center gap-10 overflow-hidden bg-[#0B0D10] p-8 sm:p-12 lg:grid-cols-12">
              <div className="relative z-10 lg:col-span-7">
                <p className="text-[11px] font-semibold tracking-[0.22em] text-stone-400 uppercase">
                  The {brand.name} Standard
                </p>
                <h2 className="mt-2 font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">
                  Tailored commerce, transparent from selection to doorstep.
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
                      desc: 'Server-verified order totals with zero hidden fees or surprise charges.',
                    },
                    {
                      icon: RefreshCw,
                      title: 'Effortless reorder',
                      desc: 'Access past wardrobe purchases and saved pieces anytime.',
                    },
                    {
                      icon: Star,
                      title: 'Buyer protection',
                      desc: 'Defective, damaged, wrong, or misrepresented pieces covered under Indian law.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="border border-white/10 bg-white/5 p-4">
                        <Icon className="h-5 w-5 text-stone-200" />
                        <h3 className="mt-2.5 text-sm font-semibold text-white">{item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-stone-300">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="relative z-10 lg:col-span-5">
                <div className="mx-auto max-w-sm bg-white p-6 text-[#111315] shadow-2xl">
                  <div className="flex items-center justify-between border-b border-stone-200 pb-3.5">
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-stone-500">
                        Order Journey
                      </p>
                      <p className="font-display text-lg font-semibold text-[#111315]">
                        Transparent Every Step
                      </p>
                    </div>
                    <CheckCircle2 className="h-6 w-6 text-[#111315]" />
                  </div>
                  <div className="mt-4 space-y-3 text-xs">
                    {[
                      { label: 'Order placed & price locked', done: true },
                      { label: 'Garment inspection & pressed packing', done: true },
                      { label: 'Dispatched with tracking ID', done: true },
                      { label: 'Delivered to your doorstep', done: false },
                    ].map((s) => (
                      <div key={s.label} className="flex items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            s.done
                              ? 'bg-[#111315] text-white'
                              : 'border border-stone-300 bg-stone-50 text-stone-500'
                          }`}
                        >
                          {s.done ? '✓' : '·'}
                        </span>
                        <span className={s.done ? 'font-semibold text-[#111315]' : 'text-stone-500'}>
                          {s.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'track-order' })}
                    className="mt-5 flex h-10 w-full items-center justify-center gap-1.5 bg-[#111315] text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#2A2E33] transition-colors"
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
        <section className="order-6 w-full mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <RevealBlock>
            <h2 className="font-display text-2xl font-semibold text-[#111315]">Recently Viewed</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {recentlyViewed.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'product', productId: prod.id })}
                  className="group flex items-center gap-3 border border-stone-200 bg-white p-3 text-left transition-colors hover:border-[#111315]"
                >
                  <ProductArtwork
                    src={prod.image}
                    alt={prod.name}
                    artworkKey={prod.artworkKey}
                    className="h-16 w-14 shrink-0 bg-stone-100"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#111315]">
                      {prod.name}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-stone-600">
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
        <section className={`${orderClass('newsletter')} w-full mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10`}>
          <RevealBlock>
            <div className="mx-auto max-w-3xl border border-stone-200 bg-white p-8 sm:p-12 text-center">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-stone-500 uppercase">
                Private List
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-[#111315] sm:text-4xl">
                First Access to Seasonal Releases
              </h2>
              <p className="mt-2 text-sm text-stone-600">
                Receive notes on new {brand.name} collections, capsule drops, and private sale invitations.
              </p>
              {subscribed ? (
                <p className="mt-6 border border-emerald-200 bg-emerald-50 px-6 py-3 text-sm font-semibold text-emerald-800 animate-vyraan-in">
                  {subscribedMsg || `Thank you for subscribing to ${brand.name}.`}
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
                    className="h-12 w-full border border-stone-300 bg-white px-5 text-sm text-[#111315] focus:border-[#111315] focus:outline-none sm:max-w-sm"
                  />
                  <button
                    type="submit"
                    disabled={subscribing}
                    className="h-12 bg-[#111315] px-8 text-xs font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#2A2E33] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {subscribing ? 'Subscribing...' : 'Join List'}
                  </button>
                </form>
              )}
            </div>
          </RevealBlock>
        </section>
      )}
      </div>
    </div>
  );
}
