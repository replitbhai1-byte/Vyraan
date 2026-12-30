import { ArrowRight, ChevronDown, Clock, Flame, Grid, Heart, HelpCircle, Menu, Mic, MicOff, Search, ShoppingBag, Sparkles, TrendingUp, Truck, User, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '../../data/seed';
import { useScrollY } from '../../hooks/useMotion';
import { api } from '../../services/api';
import { ArtworkKey, BrandSettings, Category, HomepageSettings, Product, StorefrontRoute } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { ProductArtwork } from '../ui/ProductArtwork';

const SEARCH_HISTORY_KEY = 'vyraan_search_history_v1';

interface HeaderProps {
  brand: BrandSettings;
  homepage: HomepageSettings;
  categories: Category[];
  products: Product[];
  route: StorefrontRoute;
  cartCount: number;
  wishlistCount: number;
  customerName?: string;
  onNavigate: (route: StorefrontRoute) => void;
  onOpenCartDrawer: () => void;
}

export function Header({
  brand,
  homepage,
  categories,
  products,
  route,
  cartCount,
  wishlistCount,
  customerName,
  onNavigate,
  onOpenCartDrawer,
}: HeaderProps) {
  const scrollY = useScrollY();
  const scrolled = scrollY > 18;

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteSuggestions, setRemoteSuggestions] = useState<
    { id: string; slug: string; name: string; price: number; mrp: number; image: string; subcategory: string; artworkKey?: string }[]
  >([]);
  const [trendingQueries, setTrendingQueries] = useState<{ query: string; count: number }[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [megaCategorySlug, setMegaCategorySlug] = useState<string | null>(null);
  const [cartBump, setCartBump] = useState(false);
  const prevCartCount = useRef(cartCount);
  const searchRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const megaTimer = useRef<number | null>(null);

  useEffect(() => {
    if (cartCount > prevCartCount.current) {
      setCartBump(true);
      const t = window.setTimeout(() => setCartBump(false), 420);
      prevCartCount.current = cartCount;
      return () => window.clearTimeout(t);
    }
    prevCartCount.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMegaCategorySlug(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    let active = true;
    api
      .trendingSearches()
      .then((res) => {
        if (active) setTrendingQueries(res.trending.slice(0, 5));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [searchOpen]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setRemoteSuggestions([]);
      return;
    }
    let active = true;
    const t = window.setTimeout(() => {
      api
        .searchSuggest(q)
        .then((res) => {
          if (active) setRemoteSuggestions(res.products.slice(0, 5));
        })
        .catch(() => {
          if (active) setRemoteSuggestions([]);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [searchQuery]);

  const recordSearchHistory = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const clearSearchHistory = () => {
    setSearchHistory([]);
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch {
      // ignore storage error
    }
  };

  const suggestions = useMemo(() => {
    if (remoteSuggestions.length > 0) return remoteSuggestions;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.status === 'Published' &&
          (p.name.toLowerCase().includes(q) ||
            p.subcategory.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q))
      )
      .slice(0, 5);
  }, [remoteSuggestions, products, searchQuery]);

  const activeMegaCategory = useMemo(
    () => categories.find((c) => c.slug === megaCategorySlug) ?? null,
    [categories, megaCategorySlug]
  );

  const megaProducts = useMemo(() => {
    if (!activeMegaCategory) return [];
    return products
      .filter((p) => p.status === 'Published' && p.categoryId === activeMegaCategory.id)
      .slice(0, 3);
  }, [products, activeMegaCategory]);

  const openMega = (slug: string) => {
    if (megaTimer.current) window.clearTimeout(megaTimer.current);
    setMegaCategorySlug(slug);
  };

  const scheduleCloseMega = () => {
    if (megaTimer.current) window.clearTimeout(megaTimer.current);
    megaTimer.current = window.setTimeout(() => setMegaCategorySlug(null), 160);
  };

  const runSearch = (term: string) => {
    const q = term.trim();
    if (q) recordSearchHistory(q);
    setSearchQuery(q);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    onNavigate({ view: 'shop', query: q });
  };

  const [voiceListening, setVoiceListening] = useState(false);

  const handleVoiceSearch = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setSearchOpen(true);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          runSearch(transcript.trim());
        }
      };
      rec.onerror = () => setVoiceListening(false);
      rec.onend = () => setVoiceListening(false);
      setVoiceListening(true);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(searchQuery);
  };

  const mainCategories = categories.slice(0, 3);

  return (
    <div ref={headerRef} onMouseLeave={scheduleCloseMega} className="sticky top-0 z-40 w-full">
      {/* Slim Utility Bar */}
      {homepage.showAnnouncement && (
        <div className="bg-[#0B1221] text-white border-b border-white/10">
          <div className="mx-auto flex h-8 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 text-[11px]">
            <p className="truncate text-slate-300">{homepage.announcementText}</p>
            <div className="hidden md:flex items-center gap-5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'track-order' })}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <Truck className="h-3 w-3 text-[#00C8FF]" /> Track Order
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'support' })}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <HelpCircle className="h-3 w-3 text-[#00C8FF]" /> Support
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                className="inline-flex items-center gap-1.5 text-[#7DD3FC] hover:text-white font-semibold transition-colors whitespace-nowrap"
              >
                Deals &amp; Offers
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Sticky Frosted Navigation Bar */}
      <header
        className={`glass-nav border-b transition-all duration-300 ${
          scrolled
            ? 'border-[#D9E3F0] shadow-[0_12px_36px_-18px_rgba(16,24,40,0.18)]'
            : 'border-[#E6ECF5]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:gap-6 lg:px-10">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 text-[#101828] hover:bg-[#F5F8FC] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMegaCategorySlug(null);
                onNavigate({ view: 'home' });
              }}
              className="focus:outline-none whitespace-nowrap shrink-0"
              aria-label={`${brand.name} Home`}
            >
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} />
            </button>
          </div>

          {/* Prominent Centered Marketplace Search Bar */}
          <div className="relative hidden md:block flex-1 max-w-2xl mx-2 lg:mx-6" ref={searchRef}>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-4 h-4 w-4 text-[#667085]" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search fashion, wireless earbuds, chargers, homeware..."
                aria-label="Search products"
                className="h-11 w-full rounded-xl border border-[#DCE4F0] bg-[#F5F8FC] pl-11 pr-32 text-xs sm:text-[13px] font-medium text-[#101828] placeholder:text-[#667085] transition-all focus:border-[#2563FF] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#2563FF]/10"
              />
              <button
                type="button"
                onClick={handleVoiceSearch}
                aria-label={voiceListening ? 'Listening for voice search' : 'Voice search'}
                title="Voice search (en-IN)"
                className={`absolute right-20 inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  voiceListening
                    ? 'bg-rose-100 text-rose-600'
                    : 'text-[#667085] hover:bg-[#E6ECF5] hover:text-[#2563FF]'
                }`}
              >
                {voiceListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="submit"
                aria-label="Submit search"
                className="absolute right-1.5 inline-flex h-8 items-center gap-1 rounded-lg bg-[#2563FF] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
              >
                Search
              </button>
            </form>

            {searchOpen && (
              <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white shadow-[0_24px_48px_-16px_rgba(16,24,40,0.2)] animate-dropdown">
                {searchQuery.trim().length === 0 ? (
                  <div className="p-4 space-y-3">
                    {searchHistory.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#667085]">
                            <Clock className="h-3 w-3" /> Recent Searches
                          </span>
                          <button
                            type="button"
                            onClick={clearSearchHistory}
                            className="text-[11px] font-semibold text-[#2563FF] hover:underline"
                          >
                            Clear
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {searchHistory.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => runSearch(term)}
                              className="rounded-full border border-[#E6ECF5] bg-[#F5F8FC] px-3 py-1 text-[11px] font-medium text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#667085]">
                        <TrendingUp className="h-3 w-3 text-[#2563FF]" /> Trending Searches
                      </span>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(trendingQueries.length > 0
                          ? trendingQueries.map((t) => t.query)
                          : ['Linen', 'GaN Charger', 'Earbuds', 'Carafe', 'Tote']
                        ).map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => runSearch(term)}
                            className="rounded-full border border-[#DCE7FB] bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : suggestions.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#667085]">
                    No products matching &ldquo;{searchQuery}&rdquo;
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0F4FA]">
                    {suggestions.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          recordSearchHistory(prod.name);
                          setSearchOpen(false);
                          setSearchQuery('');
                          onNavigate({ view: 'product', productId: prod.id });
                        }}
                        className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-[#F5F8FC]"
                      >
                        <ProductArtwork
                          src={prod.image}
                          alt={prod.name}
                          artworkKey={prod.artworkKey as ArtworkKey | undefined}
                          className="h-11 w-14 shrink-0 rounded-lg bg-[#F5F8FC]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[#101828]">
                            {prod.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#667085] tabular-nums">
                            {prod.subcategory} ·{' '}
                            <span className="font-semibold text-[#2563FF]">
                              {formatINR(prod.price)}
                            </span>
                          </p>
                        </div>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleSearchSubmit}
                      className="flex w-full items-center justify-center gap-1.5 bg-[#F5F8FC] py-2.5 text-xs font-semibold text-[#101828] hover:text-[#2563FF]"
                    >
                      View all results <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#101828] hover:bg-[#F5F8FC] md:hidden"
            >
              <Search className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMegaCategorySlug(null);
                onNavigate({ view: 'account', tab: 'profile' });
              }}
              aria-label="Customer account"
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[#101828] transition-colors hover:bg-[#F5F8FC]"
            >
              <User className="h-[18px] w-[18px]" />
              <span className="hidden lg:inline text-xs font-semibold max-w-[82px] truncate">
                {customerName ? customerName.split(' ')[0] : 'Account'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMegaCategorySlug(null);
                onNavigate({ view: 'account', tab: 'wishlist' });
              }}
              aria-label={`Wishlist (${wishlistCount})`}
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#101828] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563FF]"
            >
              <Heart className="h-[18px] w-[18px]" />
              {wishlistCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#2563FF] px-1 text-[10px] font-bold text-white tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMegaCategorySlug(null);
                onOpenCartDrawer();
              }}
              aria-label={`Shopping bag (${cartCount})`}
              className={`btn-luxury-sweep relative flex h-10 items-center gap-2 rounded-full bg-[#101828] px-4 text-white transition-all hover:bg-[#2563FF] ${
                cartBump ? 'animate-cart-bump' : ''
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline text-xs font-semibold">Bag</span>
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white/15 px-1 text-[10.5px] font-bold text-white tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Secondary Horizontal Category Strip (Desktop) — hides smoothly after scrolling */}
        <div
          className={`hidden lg:block border-t border-[#EDF2F7] bg-white/95 transition-all duration-300 overflow-hidden ${
            scrolled ? 'max-h-0 opacity-0 border-t-0 pointer-events-none' : 'max-h-12 opacity-100'
          }`}
        >
          <div className="mx-auto flex h-11 max-w-[1440px] items-center justify-between gap-6 px-6 lg:px-10">
            <nav aria-label="Primary categories" className="flex items-center gap-6 overflow-x-auto scrollbar-none text-[13px] font-medium text-[#344054]">
              <button
                type="button"
                onMouseEnter={() => {
                  if (mainCategories[0]) openMega(mainCategories[0].slug);
                }}
                onClick={() => {
                  setMegaCategorySlug(null);
                  onNavigate({ view: 'shop' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F8FC] px-3 py-1.5 text-xs font-semibold text-[#101828] transition-colors hover:bg-[#EFF6FF] hover:text-[#2563FF] whitespace-nowrap shrink-0"
              >
                <Grid className="h-3.5 w-3.5 text-[#2563FF]" />
                All Categories
              </button>

              {categories.slice(0, 6).map((cat) => {
                const isActive =
                  (route.view === 'shop' && route.category === cat.slug) ||
                  megaCategorySlug === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseEnter={() => openMega(cat.slug)}
                    onClick={() => {
                      setMegaCategorySlug(null);
                      onNavigate({ view: 'shop', category: cat.slug });
                    }}
                    className={`relative inline-flex items-center gap-1 py-2 whitespace-nowrap shrink-0 transition-colors hover:text-[#2563FF] ${
                      isActive ? 'font-semibold text-[#2563FF]' : ''
                    }`}
                  >
                    <span>{cat.name}</span>
                    <ChevronDown
                      className={`h-3 w-3 opacity-60 transition-transform duration-200 ${
                        megaCategorySlug === cat.slug ? 'rotate-180 text-[#2563FF] opacity-100' : ''
                      }`}
                    />
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-4 shrink-0 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'new' })}
                className="inline-flex items-center gap-1 text-[#101828] transition-colors hover:text-[#2563FF] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#2563FF]" /> Just Arrived
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'shop', collection: 'price-drop' })}
                className="inline-flex items-center gap-1 text-[#2563FF] transition-colors hover:text-[#1D4ED8] whitespace-nowrap"
              >
                <Flame className="h-3.5 w-3.5" /> Top Deals
              </button>
            </div>
          </div>
        </div>

        {/* Animated Futuristic Mega Menu */}
        {activeMegaCategory && (
          <div
            onMouseEnter={() => {
              if (megaTimer.current) window.clearTimeout(megaTimer.current);
            }}
            onMouseLeave={scheduleCloseMega}
            className="hidden lg:block border-t border-[#E6ECF5] bg-white/95 backdrop-blur-xl shadow-[0_24px_60px_-20px_rgba(16,24,40,0.2)] animate-dropdown"
          >
            <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-8 px-10 py-8">
              <div className="col-span-3 flex flex-col justify-between border-r border-[#E6ECF5] pr-6">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2563FF] uppercase">
                    Department
                  </p>
                  <h3 className="mt-1.5 font-display text-2xl font-bold text-[#101828]">
                    {activeMegaCategory.name}
                  </h3>
                  <ul className="mt-4 space-y-2.5">
                    {activeMegaCategory.subcategories.map((sub) => (
                      <li key={sub}>
                        <button
                          type="button"
                          onClick={() => {
                            setMegaCategorySlug(null);
                            onNavigate({
                              view: 'shop',
                              category: activeMegaCategory.slug,
                              subcategory: sub,
                            });
                          }}
                          className="group inline-flex items-center text-sm font-medium text-[#667085] transition-colors hover:text-[#2563FF]"
                        >
                          <span className="transition-transform duration-200 group-hover:translate-x-1">
                            {sub}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMegaCategorySlug(null);
                    onNavigate({ view: 'shop', category: activeMegaCategory.slug });
                  }}
                  className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-[#2563FF] hover:text-[#1D4ED8]"
                >
                  Explore {activeMegaCategory.name} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="col-span-9 grid grid-cols-3 gap-6">
                {megaProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      setMegaCategorySlug(null);
                      onNavigate({ view: 'product', productId: prod.id });
                    }}
                    className="group text-left"
                  >
                    <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-[#E6ECF5] bg-[#F5F8FC]">
                      <ProductArtwork
                        src={prod.image}
                        alt={prod.name}
                        artworkKey={prod.artworkKey}
                        className="h-full w-full"
                        imgClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-2.5 text-xs text-[#667085]">{prod.subcategory}</p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-[#101828] group-hover:text-[#2563FF]">
                      {prod.name}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#101828]">
                      {formatINR(prod.price)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mobile Inline Search */}
        {searchOpen && (
          <div className="border-t border-[#E6ECF5] bg-white px-4 py-3 md:hidden animate-dropdown">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#667085]" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search fashion, chargers, homeware..."
                className="h-10 w-full rounded-full border border-[#E6ECF5] bg-[#F5F8FC] pl-10 pr-4 text-sm text-[#101828] focus:border-[#2563FF] focus:outline-none"
              />
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[#0B1221]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex h-full w-80 max-w-[86vw] flex-col bg-white p-6 shadow-2xl animate-drawer-left">
            <div className="flex items-center justify-between border-b border-[#E6ECF5] pb-4">
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full p-1.5 text-[#667085] hover:bg-[#F5F8FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-5 flex-1 overflow-y-auto space-y-1">
              {[
                { label: 'Home', target: { view: 'home' } as StorefrontRoute },
                { label: 'All Products', target: { view: 'shop' } as StorefrontRoute },
                ...categories.map((cat) => ({
                  label: cat.name,
                  target: { view: 'shop', category: cat.slug } as StorefrontRoute,
                })),
                { label: 'Track Order', target: { view: 'track-order' } as StorefrontRoute },
                { label: 'Customer Support', target: { view: 'support' } as StorefrontRoute },
                { label: 'Return & Refund Policy', target: { view: 'return-policy' } as StorefrontRoute },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    onNavigate(item.target);
                    setMobileMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left text-sm font-medium text-[#101828] hover:bg-[#F5F8FC] hover:text-[#2563FF]"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" />
                </button>
              ))}
            </nav>

            <div className="border-t border-[#E6ECF5] pt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onNavigate({ view: 'shop', collection: 'price-drop' });
                  setMobileMenuOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2.5 text-xs font-bold text-[#1D4ED8]"
              >
                View Deals &amp; Offers
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigate({ view: 'account', tab: 'profile' });
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-xl bg-[#101828] px-3 py-3 text-center text-xs font-bold text-white hover:bg-[#2563FF] transition-colors"
              >
                My Account &amp; Orders
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
