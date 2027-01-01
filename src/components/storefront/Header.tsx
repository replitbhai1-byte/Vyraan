import {
  ArrowRight,
  ChevronDown,
  Clock,
  Heart,
  HelpCircle,
  Menu,
  Mic,
  MicOff,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import {
  ACCESSORIES_SUBCATEGORIES,
  CLOTHING_SUBCATEGORIES,
  FASHION_IMAGES,
  FASHION_TRENDING_SEARCHES,
  matchesGenderFilter,
  MEN_ACCESSORIES_SUBCATEGORIES,
  MEN_CLOTHING_SUBCATEGORIES,
  WOMEN_ACCESSORIES_SUBCATEGORIES,
  WOMEN_CLOTHING_SUBCATEGORIES,
} from '../../data/fashion';
import { formatINR } from '../../data/seed';
import { useScrollY } from '../../hooks/useMotion';
import { api } from '../../services/api';
import {
  ArtworkKey,
  BrandSettings,
  Category,
  HomepageSettings,
  Product,
  StorefrontRoute,
  StylePreference,
} from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { ProductArtwork } from '../ui/ProductArtwork';

const SEARCH_HISTORY_KEY = 'vyraan_search_history_v1';

type MegaKey = 'men' | 'women' | 'clothing' | 'accessories' | null;

interface HeaderProps {
  brand: BrandSettings;
  homepage: HomepageSettings;
  categories: Category[];
  products: Product[];
  route: StorefrontRoute;
  cartCount: number;
  wishlistCount: number;
  customerName?: string;
  stylePreference?: StylePreference | null;
  onNavigate: (route: StorefrontRoute) => void;
  onOpenCartDrawer: () => void;
}

export function Header({
  brand,
  homepage,
  products,
  route,
  cartCount,
  wishlistCount,
  customerName,
  stylePreference,
  onNavigate,
  onOpenCartDrawer,
}: HeaderProps) {
  const scrollY = useScrollY();
  const scrolled = scrollY > 18;

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteSuggestions, setRemoteSuggestions] = useState<
    {
      id: string;
      slug: string;
      name: string;
      price: number;
      mrp: number;
      image: string;
      subcategory: string;
      gender?: string;
      artworkKey?: string;
    }[]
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
  const [megaKey, setMegaKey] = useState<MegaKey>(null);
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
        setMegaKey(null);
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

  const megaProducts = useMemo(() => {
    const published = products.filter((p) => p.status === 'Published');
    if (megaKey === 'men') {
      return published.filter((p) => matchesGenderFilter(p.gender, 'men')).slice(0, 2);
    }
    if (megaKey === 'women') {
      return published.filter((p) => matchesGenderFilter(p.gender, 'women')).slice(0, 2);
    }
    if (megaKey === 'clothing') {
      return published.filter((p) => p.categoryId === 'cat-clothing').slice(0, 2);
    }
    if (megaKey === 'accessories') {
      return published.filter((p) => p.categoryId === 'cat-accessories').slice(0, 2);
    }
    return [];
  }, [products, megaKey]);

  const openMega = (key: MegaKey) => {
    if (megaTimer.current) window.clearTimeout(megaTimer.current);
    setMegaKey(key);
  };

  const scheduleCloseMega = () => {
    if (megaTimer.current) window.clearTimeout(megaTimer.current);
    megaTimer.current = window.setTimeout(() => setMegaKey(null), 160);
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

  const go = (next: StorefrontRoute) => {
    setMegaKey(null);
    setMobileMenuOpen(false);
    onNavigate(next);
  };

  const navActive = {
    home: route.view === 'home',
    men: route.view === 'shop' && route.gender === 'men',
    women: route.view === 'shop' && route.gender === 'women',
    clothing: route.view === 'shop' && route.category === 'clothing' && !route.gender,
    accessories: route.view === 'shop' && route.category === 'accessories' && !route.gender,
    new: route.view === 'shop' && route.collection === 'new',
    sale: route.view === 'shop' && (route.collection === 'price-drop' || route.collection === 'sale' || route.collection === 'clearance'),
  };

  const megaEditorialImage =
    megaKey === 'men'
      ? FASHION_IMAGES.onboardingMen
      : megaKey === 'women'
        ? FASHION_IMAGES.onboardingWomen
        : megaKey === 'accessories'
          ? FASHION_IMAGES.accessoriesEdit
          : FASHION_IMAGES.clothingEdit;

  return (
    <div ref={headerRef} onMouseLeave={scheduleCloseMega} className="sticky top-0 z-40 w-full">
      {/* Slim Utility Bar */}
      {homepage.showAnnouncement && (
        <div className="bg-[#0B0D10] text-white border-b border-white/10">
          <div className="mx-auto flex h-8 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 text-[11px]">
            <p className="truncate tracking-wide text-stone-300">{homepage.announcementText}</p>
            <div className="hidden md:flex items-center gap-5 shrink-0">
              {stylePreference && (
                <button
                  type="button"
                  onClick={() => go({ view: 'shop', gender: stylePreference })}
                  className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-stone-200 hover:text-white transition-colors whitespace-nowrap"
                >
                  Edit: {stylePreference === 'men' ? 'MEN' : 'WOMEN'}
                </button>
              )}
              <button
                type="button"
                onClick={() => go({ view: 'track-order' })}
                className="inline-flex items-center gap-1.5 text-stone-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <Truck className="h-3 w-3" /> Track Order
              </button>
              <button
                type="button"
                onClick={() => go({ view: 'support' })}
                className="inline-flex items-center gap-1.5 text-stone-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <HelpCircle className="h-3 w-3" /> Support
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Sticky Editorial Navigation Bar */}
      <header
        className={`glass-nav border-b transition-all duration-300 ${
          scrolled
            ? 'border-stone-200/90 shadow-[0_12px_36px_-18px_rgba(11,13,16,0.16)]'
            : 'border-stone-200/70'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:gap-6 lg:px-10">
          {/* Left: Mobile menu + Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-[#111315] hover:bg-stone-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => go({ view: 'home' })}
              className="focus:outline-none whitespace-nowrap shrink-0"
              aria-label={`${brand.name} Home`}
            >
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} />
            </button>
          </div>

          {/* Center: Single-Line Premium Fashion Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5 xl:gap-7 shrink-0"
          >
            <button
              type="button"
              onMouseEnter={() => setMegaKey(null)}
              onClick={() => go({ view: 'home' })}
              className={`py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.home
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              HOME
            </button>

            <button
              type="button"
              onMouseEnter={() => openMega('men')}
              onClick={() => go({ view: 'shop', gender: 'men' })}
              className={`inline-flex items-center gap-1 py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.men || megaKey === 'men'
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              <span>MEN</span>
              <ChevronDown
                className={`h-3 w-3 opacity-60 transition-transform ${megaKey === 'men' ? 'rotate-180 opacity-100' : ''}`}
              />
            </button>

            <button
              type="button"
              onMouseEnter={() => openMega('women')}
              onClick={() => go({ view: 'shop', gender: 'women' })}
              className={`inline-flex items-center gap-1 py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.women || megaKey === 'women'
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              <span>WOMEN</span>
              <ChevronDown
                className={`h-3 w-3 opacity-60 transition-transform ${megaKey === 'women' ? 'rotate-180 opacity-100' : ''}`}
              />
            </button>

            <button
              type="button"
              onMouseEnter={() => openMega('clothing')}
              onClick={() => go({ view: 'shop', category: 'clothing' })}
              className={`inline-flex items-center gap-1 py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.clothing || megaKey === 'clothing'
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              <span>CLOTHING</span>
              <ChevronDown
                className={`h-3 w-3 opacity-60 transition-transform ${megaKey === 'clothing' ? 'rotate-180 opacity-100' : ''}`}
              />
            </button>

            <button
              type="button"
              onMouseEnter={() => openMega('accessories')}
              onClick={() => go({ view: 'shop', category: 'accessories' })}
              className={`inline-flex items-center gap-1 py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.accessories || megaKey === 'accessories'
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              <span>ACCESSORIES</span>
              <ChevronDown
                className={`h-3 w-3 opacity-60 transition-transform ${megaKey === 'accessories' ? 'rotate-180 opacity-100' : ''}`}
              />
            </button>

            <button
              type="button"
              onMouseEnter={() => setMegaKey(null)}
              onClick={() => go({ view: 'shop', collection: 'new' })}
              className={`py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.new
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-stone-600 hover:text-[#111315]'
              }`}
            >
              NEW ARRIVALS
            </button>

            <button
              type="button"
              onMouseEnter={() => setMegaKey(null)}
              onClick={() => go({ view: 'shop', collection: 'price-drop' })}
              className={`py-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                navActive.sale
                  ? 'border-rose-700 text-rose-700'
                  : 'border-transparent text-rose-700/85 hover:text-rose-800'
              }`}
            >
              SALE
            </button>
          </nav>

          {/* Right Controls: Search toggle, Account, Wishlist, Bag */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="relative" ref={searchRef}>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search fashion catalog"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#111315] transition-colors hover:bg-stone-100"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>

              {searchOpen && (
                <div className="fixed inset-x-4 top-[104px] z-50 overflow-hidden border border-stone-200 bg-white shadow-[0_24px_56px_-18px_rgba(11,13,16,0.22)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[400px] animate-dropdown">
                  <form onSubmit={handleSearchSubmit} className="relative flex items-center border-b border-stone-200">
                    <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-stone-400" />
                    <input
                      type="search"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search shirts, dresses, jackets, bags, watches..."
                      aria-label="Search fashion products"
                      className="h-12 w-full bg-white pl-10 pr-20 text-sm text-[#111315] placeholder:text-stone-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVoiceSearch}
                      aria-label={voiceListening ? 'Listening for voice search' : 'Voice search'}
                      className={`absolute right-10 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                        voiceListening ? 'bg-rose-100 text-rose-700' : 'text-stone-500 hover:bg-stone-100'
                      }`}
                    >
                      {voiceListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      aria-label="Close search"
                      className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </form>

                  {searchQuery.trim().length === 0 ? (
                    <div className="p-4 space-y-3">
                      {searchHistory.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                              <Clock className="h-3 w-3" /> Recent
                            </span>
                            <button
                              type="button"
                              onClick={clearSearchHistory}
                              className="text-[11px] font-semibold text-[#111315] underline-offset-2 hover:underline"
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
                                className="border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-[#111315] hover:border-[#111315]"
                              >
                                {term}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                          <TrendingUp className="h-3 w-3" /> Trending
                        </span>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(trendingQueries.length > 0
                            ? trendingQueries.map((t) => t.query)
                            : [...FASHION_TRENDING_SEARCHES]
                          ).map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => runSearch(term)}
                              className="border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#111315] hover:border-[#111315] hover:bg-stone-50"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : suggestions.length === 0 ? (
                    <div className="p-5 text-center text-xs text-stone-500">
                      No fashion pieces matching &ldquo;{searchQuery}&rdquo;
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-100">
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
                          className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-stone-50"
                        >
                          <ProductArtwork
                            src={prod.image}
                            alt={prod.name}
                            artworkKey={prod.artworkKey as ArtworkKey | undefined}
                            className="h-12 w-10 shrink-0 bg-stone-100"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-[#111315]">
                              {prod.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-stone-500 tabular-nums">
                              {prod.subcategory} ·{' '}
                              <span className="font-semibold text-[#111315]">
                                {formatINR(prod.price)}
                              </span>
                            </p>
                          </div>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleSearchSubmit}
                        className="flex w-full items-center justify-center gap-1.5 bg-stone-50 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#111315] hover:bg-stone-100"
                      >
                        View all results <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => go({ view: 'account', tab: 'profile' })}
              aria-label="Customer account"
              className="flex items-center gap-1.5 rounded-full px-2.5 py-2 text-[#111315] transition-colors hover:bg-stone-100"
            >
              <User className="h-[18px] w-[18px]" />
              <span className="hidden xl:inline text-xs font-medium max-w-[78px] truncate">
                {customerName ? customerName.split(' ')[0] : 'Account'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => go({ view: 'account', tab: 'wishlist' })}
              aria-label={`Wishlist (${wishlistCount})`}
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#111315] transition-colors hover:bg-stone-100"
            >
              <Heart className="h-[18px] w-[18px]" />
              {wishlistCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#111315] px-1 text-[10px] font-bold text-white tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMegaKey(null);
                onOpenCartDrawer();
              }}
              aria-label={`Shopping bag (${cartCount})`}
              className={`relative flex h-10 items-center gap-2 bg-[#111315] px-4 text-white transition-colors hover:bg-[#2A2E33] ${
                cartBump ? 'animate-cart-bump' : ''
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-[0.14em]">
                Bag
              </span>
              <motion.span
                key={cartCount}
                initial={{ scale: 0.72, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.24, ease: LUXURY_EASE }}
                className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white/15 px-1 text-[10.5px] font-bold text-white tabular-nums"
              >
                {cartCount}
              </motion.span>
            </button>
          </div>
        </div>

        {/* Premium Editorial Mega Menu */}
        {megaKey && (
          <div
            onMouseEnter={() => {
              if (megaTimer.current) window.clearTimeout(megaTimer.current);
            }}
            onMouseLeave={scheduleCloseMega}
            className="hidden lg:block border-t border-stone-200 bg-[#FAF9F6] shadow-[0_24px_60px_-20px_rgba(11,13,16,0.2)] animate-dropdown"
          >
            <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-8 px-10 py-8">
              {/* Column links */}
              <div className="col-span-6 grid grid-cols-2 gap-8 border-r border-stone-200/80 pr-8">
                {(megaKey === 'men' || megaKey === 'women') && (
                  <>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        {megaKey === 'men' ? "Men's Clothing" : "Women's Clothing"}
                      </p>
                      <ul className="mt-4 space-y-2">
                        {(megaKey === 'men' ? MEN_CLOTHING_SUBCATEGORIES : WOMEN_CLOTHING_SUBCATEGORIES).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() =>
                                go({
                                  view: 'shop',
                                  gender: megaKey,
                                  category: 'clothing',
                                  subcategory: sub,
                                })
                              }
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        {megaKey === 'men' ? "Men's Accessories" : "Women's Accessories"}
                      </p>
                      <ul className="mt-4 space-y-2">
                        {(megaKey === 'men' ? MEN_ACCESSORIES_SUBCATEGORIES : WOMEN_ACCESSORIES_SUBCATEGORIES).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() =>
                                go({
                                  view: 'shop',
                                  gender: megaKey,
                                  category: 'accessories',
                                  subcategory: sub,
                                })
                              }
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => go({ view: 'shop', gender: megaKey })}
                        className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] hover:underline underline-offset-4"
                      >
                        Shop All {megaKey === 'men' ? 'MEN' : 'WOMEN'} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}

                {megaKey === 'clothing' && (
                  <>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        Apparel Categories
                      </p>
                      <ul className="mt-4 grid grid-cols-1 gap-2">
                        {CLOTHING_SUBCATEGORIES.slice(0, 6).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() => go({ view: 'shop', category: 'clothing', subcategory: sub })}
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        More Silhouettes
                      </p>
                      <ul className="mt-4 grid grid-cols-1 gap-2">
                        {CLOTHING_SUBCATEGORIES.slice(6).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() => go({ view: 'shop', category: 'clothing', subcategory: sub })}
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => go({ view: 'shop', category: 'clothing' })}
                        className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] hover:underline underline-offset-4"
                      >
                        All Clothing <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}

                {megaKey === 'accessories' && (
                  <>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        Leather &amp; Everyday Carry
                      </p>
                      <ul className="mt-4 space-y-2">
                        {ACCESSORIES_SUBCATEGORIES.slice(0, 4).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() => go({ view: 'shop', category: 'accessories', subcategory: sub })}
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-stone-500">
                        Eyewear, Time &amp; Accents
                      </p>
                      <ul className="mt-4 space-y-2">
                        {ACCESSORIES_SUBCATEGORIES.slice(4).map((sub) => (
                          <li key={sub}>
                            <button
                              type="button"
                              onClick={() => go({ view: 'shop', category: 'accessories', subcategory: sub })}
                              className="text-sm text-stone-700 transition-colors hover:text-[#111315] hover:underline underline-offset-4"
                            >
                              {sub}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => go({ view: 'shop', category: 'accessories' })}
                        className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] hover:underline underline-offset-4"
                      >
                        All Accessories <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Right: Editorial highlight + live products */}
              <div className="col-span-6 grid grid-cols-3 gap-5">
                <button
                  type="button"
                  onClick={() =>
                    megaKey === 'men' || megaKey === 'women'
                      ? go({ view: 'shop', gender: megaKey })
                      : go({ view: 'shop', category: megaKey })
                  }
                  className="group relative aspect-[3/4] overflow-hidden bg-[#111315] text-left"
                >
                  <img
                    src={megaEditorialImage}
                    alt={`${megaKey} editorial`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/80">
                      Editorial Edit
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold uppercase tracking-wider">
                      {megaKey}
                    </p>
                  </div>
                </button>

                {megaProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => go({ view: 'product', productId: prod.id })}
                    className="group flex flex-col text-left"
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden bg-stone-100">
                      <ProductArtwork
                        src={prod.image}
                        alt={prod.name}
                        artworkKey={prod.artworkKey}
                        className="h-full w-full"
                        imgClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-2.5 text-[11px] uppercase tracking-wider text-stone-500">
                      {prod.subcategory}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-medium text-[#111315]">
                      {prod.name}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-[#111315]">
                      {formatINR(prod.price)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="absolute inset-0 bg-[#0B0D10]/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="relative flex h-full w-80 max-w-[86vw] flex-col bg-[#FAF9F6] p-6 shadow-2xl"
            >
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <BrandLogo name={brand.name} logoUrl={brand.logoUrl} compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full p-1.5 text-stone-600 hover:bg-stone-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-5 flex-1 overflow-y-auto space-y-1">
              {[
                { label: 'HOME', target: { view: 'home' } as StorefrontRoute },
                { label: 'MEN', target: { view: 'shop', gender: 'men' } as StorefrontRoute },
                { label: 'WOMEN', target: { view: 'shop', gender: 'women' } as StorefrontRoute },
                { label: 'CLOTHING', target: { view: 'shop', category: 'clothing' } as StorefrontRoute },
                { label: 'ACCESSORIES', target: { view: 'shop', category: 'accessories' } as StorefrontRoute },
                { label: 'NEW ARRIVALS', target: { view: 'shop', collection: 'new' } as StorefrontRoute },
                { label: 'SALE', target: { view: 'shop', collection: 'price-drop' } as StorefrontRoute },
                { label: 'Track Order', target: { view: 'track-order' } as StorefrontRoute },
                { label: 'Customer Support', target: { view: 'support' } as StorefrontRoute },
                { label: 'Return & Refund Policy', target: { view: 'return-policy' } as StorefrontRoute },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => go(item.target)}
                  className="flex w-full items-center justify-between px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em] text-[#111315] hover:bg-stone-200/60"
                >
                  <span className={item.label === 'SALE' ? 'text-rose-700' : ''}>{item.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-stone-400" />
                </button>
              ))}
            </nav>

            <div className="border-t border-stone-200 pt-4 space-y-2.5">
              {stylePreference && (
                <p className="text-center text-[11px] uppercase tracking-[0.16em] text-stone-500">
                  Style Edit: <strong className="text-[#111315]">{stylePreference === 'men' ? 'MEN' : 'WOMEN'}</strong>
                </p>
              )}
              <button
                type="button"
                onClick={() => go({ view: 'account', tab: 'profile' })}
                className="w-full bg-[#111315] px-3 py-3 text-center text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#2A2E33] transition-colors"
              >
                My Account &amp; Orders
              </button>
            </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
