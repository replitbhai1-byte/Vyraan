import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  auth,
  completeGoogleRedirectIfPresent,
  logOut,
  signInWithGoogle,
} from '../lib/firebase';
import {
  api,
  type BannerDTO,
  type BrandDTO,
  type CartItemDTO,
  type CategoryDTO,
  type IntegrationFlags,
  type NotificationDTO,
  type OrderDTO,
  type ProductDTO,
  type SupplierDTO,
  type UserDTO,
  type WishlistDTO,
} from '../services/api';
import {
  ArtworkKey,
  Banner,
  Brand,
  BrandSettings,
  CartItem,
  Category,
  Customer,
  HomepageSettings,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductQuestion,
  ReturnRequest,
  Review,
  SavedAddress,
  StoreState,
  Supplier,
  SupportTicket,
  WebsiteSettings,
} from '../types';

const GUEST_CART_KEY = 'vyraan_guest_cart_v1';
const RECENT_KEY = 'vyraan_recent_v1';

const DEFAULT_BRAND: BrandSettings = {
  name: 'VYRAAN',
  tagline: 'Refined Fashion & Accessories.',
  logoUrl: '',
  faviconUrl: '',
  contactEmail: 'velaroux11@gmail.com',
  contactPhone: '9934434820',
  address: 'VYRAAN Luxury Fashion, India',
  instagram: '',
  facebook: '',
  twitter: '',
  youtube: '',
};

const DEFAULT_HOMEPAGE: HomepageSettings = {
  announcementText: 'Free delivery above ₹999 · Complimentary styling curation · Pan-India dispatch',
  showAnnouncement: true,
  heroEyebrow: 'VYRAAN 2027 Edit',
  heroHeading: 'Architectural Silhouettes. Timeless Accessories.',
  heroSubheading:
    'Discover refined menswear, womenswear, and considered fashion accessories crafted for the modern wardrobe.',
  heroCtaLabel: 'Explore Collection',
  heroImage: '/src/assets/images/fashion_hero_banner_1798726781917.jpg',
  showCategories: true,
  showTrending: true,
  showBestSellers: true,
  showNewArrivals: true,
  showOffers: true,
  showFeaturedCollections: true,
  showWhyVyraan: true,
  showNewsletter: true,
};

const DEFAULT_WEBSITE: WebsiteSettings = {
  freeShippingThreshold: 999,
  flatShippingFee: 79,
  platformFeeEnabled: true,
  platformFeeAmount: 10,
  returnPolicyHeadline: 'Transparent Consumer Protection Policy',
  returnPolicySummary:
    'Change-of-mind returns are restricted on select hygiene and final-sale items. Under Indian consumer protection laws, defective, damaged, wrong, counterfeit, or materially misrepresented products remain eligible for inspection and full remedy.',
  enableCOD: true,
  showDemoBanner: false,
  gstNote: 'All displayed prices are inclusive of applicable GST.',
  footerCopyright: '© 2027 VYRAAN. All rights reserved.',
  footerDescription:
    'An exclusive house for refined menswear, womenswear, and considered fashion accessories crafted with lasting materiality and quiet poise.',
  footerPaymentNote:
    'Direct UPI QR (GPay, PhonePe, Paytm, BHIM) · Cash on Delivery · Flat ₹10 Platform Fee · GST Inclusive',
  askAiEnabled: true,
  askAiTitle: 'Ask VYRAAN AI',
  askAiGreeting:
    'Ask me in English or Hinglish for Men & Women outfits, accessories, prices, UPI/COD, shipping, returns, or order tracking.',
  askAiPlaceholder: 'Ask in English or Hinglish...',
  mobileBottomNavEnabled: true,
  supportWidgetEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: '',
  dashboardDisplayZero: false,
  dashboardReportingStartAt: null,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function dtoCategory(c: CategoryDTO): Category {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    image: c.image,
    subcategories: Array.isArray(c.subcategories) ? c.subcategories : [],
    featured: true,
  };
}

function dtoBrand(b: BrandDTO): Brand {
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    description: b.description,
    logoUrl: b.logoUrl || '',
    active: b.active,
  };
}

function dtoProduct(p: ProductDTO): Product {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    description: p.description,
    categoryId: p.categoryId,
    subcategory: p.subcategory,
    mrp: p.mrp,
    price: p.price,
    stock: p.stock,
    status: p.status === 'Published' ? 'Published' : 'Draft',
    image: p.image,
    gallery: Array.isArray(p.gallery) ? p.gallery : [],
    videoUrl: p.videoUrl || '',
    artworkKey: (p.artworkKey || undefined) as ArtworkKey | undefined,
    featured: p.featured,
    trending: p.trending,
    bestSeller: p.bestSeller,
    newArrival: p.newArrival,
    variants: Array.isArray(p.variants) ? p.variants : [],
    specs: Array.isArray(p.specs) ? p.specs : [],
    rating: Number(p.rating || 0),
    reviewCount: Number(p.reviewCount || 0),
    brandId: p.brandId,
    brandName: p.brandName,
    brandSlug: p.brandSlug,
    shortDescription: p.shortDescription || '',
    highlights: Array.isArray(p.highlights) ? p.highlights : [],
    keyFeatures: Array.isArray(p.keyFeatures) ? p.keyFeatures : [],
    tags: Array.isArray(p.tags) ? p.tags : [],
    keywords: Array.isArray(p.keywords) ? p.keywords : [],
    model: p.model || '',
    manufacturer: p.manufacturer || '',
    countryOfOrigin: p.countryOfOrigin || '',
    careInstructions: p.careInstructions || '',
    packageContents: p.packageContents || '',
    dimensions: p.dimensions || '',
    weight: p.weight || '',
    shippingInfo: p.shippingInfo || '',
    sourceUrl: p.sourceUrl || '',
    colors: Array.isArray(p.colors) ? p.colors : [],
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    material: p.material || '',
    warrantyInfo: p.warrantyInfo || '',
    priceDrop: Boolean(p.priceDrop),
    clearance: Boolean(p.clearance),
    gender: p.gender === 'men' || p.gender === 'women' || p.gender === 'unisex' ? p.gender : 'unisex',
    createdAt: p.createdAt,
  };
}

function dtoBanner(b: BannerDTO): Banner {
  return {
    id: b.id,
    title: b.title,
    subtitle: b.subtitle,
    ctaLabel: b.ctaLabel,
    targetCategory: b.targetCategory,
    image: b.image,
    active: b.active,
    placement: b.placement === 'Mid Banner' ? 'Mid Banner' : 'Offer Split',
  };
}

function dtoSupplier(s: SupplierDTO): Supplier {
  return {
    id: s.id,
    name: s.name,
    contact: [s.contactName, s.phone || s.email].filter(Boolean).join(' · '),
    supplierProductId: s.city || 'India',
    linkedProductId: '',
    supplierCost: 0,
    sellingPrice: 0,
    deliveryTime: `${s.leadTimeDays} days`,
    inventoryStatus: 'In Stock',
    forwardingStatus: 'Manual',
    trackingId: s.notes || '',
    status: s.status,
  };
}

function dtoOrder(o: OrderDTO): Order {
  return {
    id: o.id,
    customerId: String(o.userId),
    customerName: o.customerName,
    mobile: o.mobile,
    email: o.email,
    address: o.address,
    items: Array.isArray(o.items)
      ? o.items.map((i) => ({
          productId: i.productId ?? null,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          variant: i.variant || undefined,
          image: i.image || '',
        }))
      : [],
    subtotal: o.subtotal,
    discount: o.discount,
    couponCode: o.couponCode || undefined,
    shipping: o.shipping,
    platformFee: o.platformFee,
    total: o.total,
    policyAcknowledged: o.policyAcknowledged,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    taxAmount: o.taxAmount,
    razorpayOrderId: o.razorpayOrderId || undefined,
    razorpayPaymentId: o.razorpayPaymentId || undefined,
    upiRef: o.upiRef || undefined,
    upiTxnId: o.upiTxnId || undefined,
    legacyOrderId: o.legacyOrderId || undefined,
    legacyPaymentId: o.legacyPaymentId || undefined,
    status: o.status as OrderStatus,
    trackingId: o.trackingId || undefined,
    courier: o.courier || undefined,
    estimatedDelivery: o.estimatedDelivery || undefined,
    createdAt: o.createdAt,
    note: o.note || undefined,
  };
}

const CATALOG_CACHE_KEY = 'vyraan_catalog_swr_v1';
const CATALOG_CACHE_MAX_BYTES = 2 * 1024 * 1024; // 2 MB safety cap

interface CachedCatalogSnapshot {
  version: 1;
  cachedAt: number;
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  products: Product[];
  brand: BrandSettings;
  homepage: HomepageSettings;
  website: WebsiteSettings;
}

function readCatalogSnapshot(): CachedCatalogSnapshot | null {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw || raw.length > CATALOG_CACHE_MAX_BYTES) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCatalogSnapshot>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.products)
    ) {
      return null;
    }
    return {
      version: 1,
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : 0,
      categories: parsed.categories,
      brands: Array.isArray(parsed.brands) ? parsed.brands : [],
      banners: Array.isArray(parsed.banners) ? parsed.banners : [],
      products: parsed.products,
      brand: { ...DEFAULT_BRAND, ...(parsed.brand || {}) },
      homepage: { ...DEFAULT_HOMEPAGE, ...(parsed.homepage || {}) },
      website: { ...DEFAULT_WEBSITE, ...(parsed.website || {}) },
    };
  } catch {
    return null;
  }
}

function writeCatalogSnapshot(snapshot: Omit<CachedCatalogSnapshot, 'version' | 'cachedAt'>) {
  try {
    const payload: CachedCatalogSnapshot = {
      version: 1,
      cachedAt: Date.now(),
      ...snapshot,
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length <= CATALOG_CACHE_MAX_BYTES) {
      localStorage.setItem(CATALOG_CACHE_KEY, serialized);
    } else {
      localStorage.removeItem(CATALOG_CACHE_KEY);
    }
  } catch {
    // Ignore storage quota or restricted-mode errors safely
  }
}

function emptyState(): StoreState {
  const cached = typeof window !== 'undefined' ? readCatalogSnapshot() : null;
  return {
    categories: cached?.categories ?? [],
    brands: cached?.brands ?? [],
    products: cached?.products ?? [],
    orders: [],
    customers: [],
    returns: [],
    tickets: [],
    coupons: [],
    reviews: [],
    questions: [],
    banners: cached?.banners ?? [],
    suppliers: [],
    cart: readJson<CartItem[]>(GUEST_CART_KEY, []),
    wishlist: [],
    recentlyViewed: readJson<string[]>(RECENT_KEY, []),
    brand: cached?.brand ?? DEFAULT_BRAND,
    homepage: cached?.homepage ?? DEFAULT_HOMEPAGE,
    website: cached?.website ?? DEFAULT_WEBSITE,
    session: {
      customer: null,
      isAdmin: false,
      adminEmail: undefined,
    },
  };
}

export function useStore() {
  const initialCacheRef = useRef<boolean | null>(null);
  if (initialCacheRef.current === null) {
    initialCacheRef.current = typeof window !== 'undefined' && readCatalogSnapshot() !== null;
  }
  const [state, setState] = useState<StoreState>(emptyState);
  const [loading, setLoading] = useState(() => !initialCacheRef.current);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<UserDTO | null>(null);
  const [dbCartRows, setDbCartRows] = useState<CartItemDTO[]>([]);
  const [wishlists, setWishlists] = useState<WishlistDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [syncVersion, setSyncVersion] = useState<number>(0);
  const lastDbSignatureRef = useRef<string | null>(null);
  const isAdminSessionRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<boolean>(false);
  const catalogInFlightRef = useRef<Promise<void> | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationFlags>({
    googleAuthEnabled: true,
    razorpayEnabled: false,
    razorpayMode: 'unset',
    razorpayKeyPrefix: '',
    razorpayKeyMismatch: false,
    razorpayWebhookConfigured: false,
    smsOtpConfigured: false,
    emailOtpConfigured: false,
    shiprocketConfigured: false,
  });

  // Update browser title and favicon dynamically from Admin Brand Settings
  useEffect(() => {
    document.title = `${state.brand.name} — ${state.brand.tagline}`;
    const iconHref = state.brand.faviconUrl?.trim() || '/assets/favicon-64.png';
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    if (link.getAttribute('href') !== iconHref) {
      link.setAttribute('href', iconHref);
    }
  }, [state.brand.name, state.brand.tagline, state.brand.faviconUrl]);

  // Load public catalog & settings from real PostgreSQL backend (deduplicated + updates SWR snapshot atomically)
  const refreshCatalog = useCallback(async () => {
    if (catalogInFlightRef.current) {
      return catalogInFlightRef.current;
    }
    const task = (async () => {
      setCatalogError(null);
      try {
        const [boot, prodRes] = await Promise.all([api.bootstrap(), api.products({ limit: 100 })]);

        if (!boot || typeof boot !== 'object' || !Array.isArray(boot.categories)) {
          throw new Error('Invalid storefront bootstrap payload from API server.');
        }
        if (!prodRes || typeof prodRes !== 'object' || !Array.isArray(prodRes.products)) {
          throw new Error('Invalid products payload from API server.');
        }

        const categories = boot.categories.map(dtoCategory);
        const brands = Array.isArray(boot.brands) ? boot.brands.map(dtoBrand) : [];
        const banners = Array.isArray(boot.banners) ? boot.banners.map(dtoBanner) : [];
        const products = prodRes.products.map(dtoProduct);
        const settings = boot.settings && typeof boot.settings === 'object' ? boot.settings : undefined;
        const brand = { ...DEFAULT_BRAND, ...((settings?.brand as Partial<BrandSettings>) || {}) };
        const homepage = { ...DEFAULT_HOMEPAGE, ...((settings?.homepage as Partial<HomepageSettings>) || {}) };
        const website = { ...DEFAULT_WEBSITE, ...((settings?.website as Partial<WebsiteSettings>) || {}) };

        if (boot.integrations && typeof boot.integrations === 'object') {
          setIntegrations(boot.integrations);
        }

        // Persist canonical server response so repeat visits paint instantly and deleted products never linger
        writeCatalogSnapshot({
          categories,
          brands,
          banners,
          products,
          brand,
          homepage,
          website,
        });

        setState((prev) => ({
          ...prev,
          categories,
          brands,
          banners,
          coupons: [],
          products,
          brand,
          homepage,
          website,
        }));
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load live storefront data from the server.';
        console.error('Failed to bootstrap storefront:', err);
        setCatalogError(message);
      } finally {
        setLoading(false);
        catalogInFlightRef.current = null;
      }
    })();
    catalogInFlightRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    isAdminSessionRef.current = Boolean(state.session.isAdmin && authUser?.role === 'super_admin');
  }, [state.session.isAdmin, authUser?.role]);

  const broadcastLocalSync = useCallback((scope: 'catalog' | 'settings' | 'orders' | 'all' = 'all') => {
    setSyncVersion((v) => v + 1);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('vyraan_sync');
        ch.postMessage({ scope, ts: Date.now() });
        ch.close();
      }
    } catch {
      // Ignore if BroadcastChannel is unavailable
    }
  }, []);

  const refreshAdminOverviewRef = useRef<() => Promise<void>>(async () => {});

  // Keep every device & open tab synchronized with Neon PostgreSQL (SSE + 12s DB-signature fallback + visibility/focus/online)
  const checkAndApplyRemoteSync = useCallback(
    async (force = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const ver = await api.syncVersion();
        const prevSig = lastDbSignatureRef.current;
        if (force || (prevSig !== null && ver.dbSignature !== prevSig)) {
          lastDbSignatureRef.current = ver.dbSignature;
          await refreshCatalog();
          if (isAdminSessionRef.current) {
            await refreshAdminOverviewRef.current();
          }
          setSyncVersion((v) => v + 1);
        } else if (prevSig === null) {
          lastDbSignatureRef.current = ver.dbSignature;
        }
      } catch {
        // Silent retry on next poll/event; never wipe existing UI on transient network blips
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [refreshCatalog]
  );

  // Separate effect for real-time SSE + polling + focus/visibility/online + same-browser BroadcastChannel
  // Note: refreshAdminOverview is referenced via ref below to avoid circular initialization
  const checkSyncRef = useRef(checkAndApplyRemoteSync);
  useEffect(() => {
    checkSyncRef.current = checkAndApplyRemoteSync;
  }, [checkAndApplyRemoteSync]);

  useEffect(() => {
    void checkSyncRef.current(false);

    // 1. Real-time Server-Sent Events stream for instant cross-device propagation
    let es: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        es = new EventSource('/api/sync/stream');
        es.addEventListener('sync', (evt) => {
          try {
            const data = JSON.parse((evt as MessageEvent).data) as { scope?: string; reason?: string };
            if (data.reason && data.reason !== 'init') {
              void checkSyncRef.current(true);
            }
          } catch {
            void checkSyncRef.current(true);
          }
        });
      }
    } catch {
      // Fall back to polling cleanly
    }

    // 2. Lightweight DB-signature polling fallback (every 12s when tab is visible)
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkSyncRef.current(false);
      }
    }, 12_000);

    // 3. Immediate sync when switching back to tab, focusing window, or reconnecting network
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkSyncRef.current(false);
      }
    };
    const onFocusOrOnline = () => void checkSyncRef.current(false);

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);

    // 4. Instant same-browser cross-tab sync
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('vyraan_sync');
        bc.onmessage = () => {
          void checkSyncRef.current(true);
        };
      }
    } catch {
      // Ignore if unsupported
    }

    return () => {
      es?.close();
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      bc?.close();
    };
  }, []);

  // Load authenticated user's private records (cart, wishlists, orders, complaints, notifications)
  const refreshUserData = useCallback(async () => {
    try {
      const me = await api.me();
      setAuthUser(me.user);

      // Merge any guest cart items into PostgreSQL
      const guestCart = readJson<CartItem[]>(GUEST_CART_KEY, []);
      if (guestCart.length > 0) {
        await api.mergeCart(
          guestCart.map((c) => ({ productId: c.productId, quantity: c.quantity, variant: c.variant || '' }))
        );
        localStorage.removeItem(GUEST_CART_KEY);
      }

      const [cartRes, wlRes, ordRes, cmpRes, notifRes] = await Promise.all([
        api.getCart(),
        api.getWishlists(),
        api.getOrders(),
        api.getComplaints(),
        api.getNotifications(),
      ]);

      const cartItems = Array.isArray(cartRes?.items) ? cartRes.items : [];
      const wishlistRows = Array.isArray(wlRes?.wishlists) ? wlRes.wishlists : [];
      const orderRows = Array.isArray(ordRes?.orders) ? ordRes.orders : [];
      const complaintRows = Array.isArray(cmpRes?.complaints) ? cmpRes.complaints : [];
      const notifRows = Array.isArray(notifRes?.notifications) ? notifRes.notifications : [];
      const addressRows = Array.isArray(me?.addresses) ? me.addresses : [];

      setDbCartRows(cartItems);
      setWishlists(wishlistRows);
      setNotifications(notifRows);

      const activeCart: CartItem[] = cartItems
        .filter((i) => !i.savedForLater)
        .map((i) => ({ productId: i.productId, quantity: i.quantity, variant: i.variant || undefined }));

      const allWishIds = Array.from(
        new Set(wishlistRows.flatMap((l) => (Array.isArray(l?.items) ? l.items : []).map((it) => it.productId)))
      );

      const customerObj: Customer = {
        id: String(me.user.id),
        name: me.user.name,
        email: me.user.email,
        mobile: me.user.phone || '',
        city: addressRows[0]?.city || '',
        state: addressRows[0]?.state || '',
        joinedAt: String(me.user.createdAt).slice(0, 10),
        stylePreference: me.user.stylePreference === 'men' || me.user.stylePreference === 'women' ? me.user.stylePreference : null,
        addresses: addressRows.map((a) => ({
          id: String(a.id),
          label: a.label,
          name: a.name,
          mobile: a.mobile,
          email: a.email,
          street: a.street,
          city: a.city,
          state: a.state,
          pincode: a.pincode,
          isDefault: a.isDefault,
        })),
      };

      const mappedReturns: ReturnRequest[] = complaintRows.map((c) => ({
        id: c.id,
        orderId: c.orderId,
        customerId: String(c.userId),
        customerName: me.user.name,
        productName: c.reason,
        type: 'Refund',
        reason: c.details,
        amount: c.refundAmount,
        status: (['Requested', 'Approved', 'Refunded', 'Rejected'].includes(c.status)
          ? c.status
          : 'Requested') as ReturnRequest['status'],
        createdAt: String(c.createdAt).slice(0, 10),
      }));

      setState((prev) => ({
        ...prev,
        cart: activeCart,
        wishlist: allWishIds,
        orders: orderRows.map(dtoOrder),
        returns: mappedReturns,
        session: {
          customer: customerObj,
          isAdmin: me.user.role === 'super_admin',
          adminEmail: me.user.role === 'super_admin' ? me.user.email : undefined,
        },
      }));
      setUserError(null);
      return me.user;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to sync authenticated user data.';
      console.error('Failed to sync authenticated user data:', err);
      setUserError(message);
      return null;
    }
  }, []);

  // Load full Super Admin overview from protected PostgreSQL endpoint
  const refreshAdminOverview = useCallback(async () => {
    setAdminError(null);
    try {
      const data = await api.adminOverview();
      if (!data || typeof data !== 'object' || !Array.isArray(data.products)) {
        throw new Error('Invalid admin overview response from API server.');
      }
      const customerRows = Array.isArray(data.customers) ? data.customers : [];
      const categoryRows = Array.isArray(data.categories) ? data.categories : [];
      const brandRows = Array.isArray(data.brands) ? data.brands : [];
      const orderRows = Array.isArray(data.orders) ? data.orders : [];
      const complaintRows = Array.isArray(data.complaints) ? data.complaints : [];
      const ticketRows = Array.isArray(data.tickets) ? data.tickets : [];
      const reviewRows = Array.isArray(data.reviews) ? data.reviews : [];
      const questionRows = Array.isArray(data.questions) ? data.questions : [];
      const supplierRows = Array.isArray(data.suppliers) ? data.suppliers : [];
      const bannerRows = Array.isArray(data.banners) ? data.banners : [];

      if (data.integrations && typeof data.integrations === 'object') {
        setIntegrations(data.integrations);
      }
      setState((prev) => ({
        ...prev,
        products: data.products.map(dtoProduct),
        categories: categoryRows.map(dtoCategory),
        brands: brandRows.map(dtoBrand),
        orders: orderRows.map(dtoOrder),
        customers: customerRows.map((u) => ({
          id: String(u.id),
          name: u.name,
          email: u.email,
          mobile: u.phone || '',
          city: '',
          state: '',
          joinedAt: String(u.createdAt).slice(0, 10),
          addresses: [],
          status: u.status,
        })),
        returns: complaintRows.map((c) => ({
          id: c.id,
          orderId: c.orderId,
          customerId: String(c.userId),
          customerName: customerRows.find((u) => u.id === c.userId)?.name || 'Customer',
          productName: c.reason,
          type: 'Refund',
          reason: c.details,
          amount: c.refundAmount,
          status: (['Requested', 'Approved', 'Refunded', 'Rejected'].includes(c.status)
            ? c.status
            : 'Requested') as ReturnRequest['status'],
          createdAt: String(c.createdAt).slice(0, 10),
        })),
        tickets: ticketRows.map((t) => ({
          id: t.id,
          name: t.name,
          email: t.email,
          topic: t.topic,
          message: t.message,
          orderId: t.orderId ?? null,
          adminReply: t.adminReply || '',
          status:
            t.status === 'Resolved'
              ? 'Resolved'
              : t.status === 'In Progress'
                ? 'In Progress'
                : 'Open',
          createdAt: String(t.createdAt).slice(0, 10),
        })),
        reviews: reviewRows.map((r) => ({
          id: String(r.id),
          productId: r.productId,
          customerName: r.customerName,
          rating: r.rating,
          title: r.title || '',
          comment: r.comment,
          verifiedPurchase: Boolean(r.verifiedPurchase),
          helpfulCount: Number(r.helpfulCount || 0),
          adminReply: r.adminReply || '',
          date: String(r.createdAt).slice(0, 10),
          status: r.status,
        })),
        questions: questionRows.map((q) => ({
          id: String(q.id),
          productId: q.productId,
          customerName: q.customerName,
          question: q.question,
          answer: q.answer || '',
          answeredBy: q.answeredBy || '',
          date: String(q.createdAt).slice(0, 10),
        })),
        suppliers: supplierRows.map(dtoSupplier),
        banners: bannerRows.map(dtoBanner),
        coupons: [],
      }));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load admin overview from server.';
      console.error('Failed to load admin overview:', err);
      setAdminError(message);
    }
  }, []);

  useEffect(() => {
    refreshAdminOverviewRef.current = refreshAdminOverview;
  }, [refreshAdminOverview]);

  // Listen to Firebase Auth state changes (and complete mobile redirect Google Sign-In if returning)
  useEffect(() => {
    let lastSessionUid: string | null = null;
    void completeGoogleRedirectIfPresent().then(async ({ credential }) => {
      if (credential?.user && lastSessionUid !== credential.user.uid) {
        lastSessionUid = credential.user.uid;
        await api.createServerSession().catch(() => {});
        await refreshUserData();
      }
    });
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        if (lastSessionUid !== fbUser.uid) {
          lastSessionUid = fbUser.uid;
          await api.createServerSession().catch(() => {});
        }
        await refreshUserData();
      } else {
        lastSessionUid = null;
        setAuthUser(null);
        setDbCartRows([]);
        setWishlists([]);
        setNotifications([]);
        setState((prev) => ({
          ...prev,
          cart: readJson<CartItem[]>(GUEST_CART_KEY, []),
          wishlist: [],
          orders: [],
          returns: [],
          session: { customer: null, isAdmin: false, adminEmail: undefined },
        }));
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [refreshUserData]);

  // Cart Actions (synced to PostgreSQL when signed in, guest localStorage otherwise)
  const addToCart = useCallback(
    (productId: string, quantity = 1, variant = '') => {
      api.trackProductEvent(productId, 'cart_add');
      if (authUser) {
        void api.addCart(productId, quantity, variant).then(() => refreshUserData());
        return;
      }
      setState((prev) => {
        const existing = prev.cart.find(
          (i) => i.productId === productId && (i.variant || '') === variant
        );
        const nextCart = existing
          ? prev.cart.map((i) =>
              i.productId === productId && (i.variant || '') === variant
                ? { ...i, quantity: i.quantity + quantity }
                : i
            )
          : [...prev.cart, { productId, quantity, variant: variant || undefined }];
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
        return { ...prev, cart: nextCart };
      });
    },
    [authUser, refreshUserData]
  );

  const updateCartQty = useCallback(
    (productId: string, quantity: number, variant = '') => {
      if (authUser) {
        const row = dbCartRows.find(
          (r) => !r.savedForLater && r.productId === productId && (r.variant || '') === variant
        );
        if (row) {
          void api.updateCart(row.id, quantity).then(() => refreshUserData());
        }
        return;
      }
      setState((prev) => {
        const nextCart =
          quantity <= 0
            ? prev.cart.filter((i) => !(i.productId === productId && (i.variant || '') === variant))
            : prev.cart.map((i) =>
                i.productId === productId && (i.variant || '') === variant
                  ? { ...i, quantity }
                  : i
              );
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
        return { ...prev, cart: nextCart };
      });
    },
    [authUser, dbCartRows, refreshUserData]
  );

  const removeFromCart = useCallback(
    (productId: string, variant = '') => {
      if (authUser) {
        const row = dbCartRows.find(
          (r) => !r.savedForLater && r.productId === productId && (r.variant || '') === variant
        );
        if (row) {
          void api.removeCart(row.id).then(() => refreshUserData());
        }
        return;
      }
      setState((prev) => {
        const nextCart = prev.cart.filter(
          (i) => !(i.productId === productId && (i.variant || '') === variant)
        );
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
        return { ...prev, cart: nextCart };
      });
    },
    [authUser, dbCartRows, refreshUserData]
  );

  const clearCart = useCallback(() => {
    localStorage.removeItem(GUEST_CART_KEY);
    setState((prev) => ({ ...prev, cart: [] }));
  }, []);

  const saveForLater = useCallback(
    async (productId: string, variant = '', save = true) => {
      if (!authUser) {
        throw new Error('Sign in with Google to save items for later across devices.');
      }
      const row = dbCartRows.find(
        (r) => r.savedForLater !== save && r.productId === productId && (r.variant || '') === variant
      );
      if (!row) return;
      await api.saveForLater(row.id, save);
      await refreshUserData();
    },
    [authUser, dbCartRows, refreshUserData]
  );

  const removeSavedItem = useCallback(
    async (cartRowId: number) => {
      if (!authUser) return;
      await api.removeCart(cartRowId);
      await refreshUserData();
    },
    [authUser, refreshUserData]
  );

  // Wishlist (PostgreSQL synced when signed in)
  const toggleWishlist = useCallback(
    (productId: string) => {
      if (!authUser) {
        setState((prev) => ({
          ...prev,
          wishlist: prev.wishlist.includes(productId)
            ? prev.wishlist.filter((id) => id !== productId)
            : [...prev.wishlist, productId],
        }));
        return;
      }
      const primaryList = wishlists[0];
      if (!primaryList) return;
      const exists = primaryList.items.some((i) => i.productId === productId);
      const req = exists
        ? api.removeWishlistItem(primaryList.id, productId)
        : api.addWishlistItem(primaryList.id, productId);
      void req.then(() => refreshUserData());
    },
    [authUser, wishlists, refreshUserData]
  );

  const markRecentlyViewed = useCallback((productId: string) => {
    api.trackProductEvent(productId, 'view');
    setState((prev) => {
      const next = [productId, ...prev.recentlyViewed.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return { ...prev, recentlyViewed: next };
    });
  }, []);

  // Real Order Checkout (PostgreSQL transaction)
  const placeOrderAsync = useCallback(
    async (payload: {
      customerName: string;
      mobile: string;
      email: string;
      street: string;
      city: string;
      state: string;
      pincode: string;
      paymentMethod: PaymentMethod;
      policyAcknowledged: boolean;
      note?: string;
      idempotencyKey?: string;
    }): Promise<Order> => {
      if (!payload.policyAcknowledged) {
        throw new Error('Please acknowledge the return and consumer protection policy before placing your order.');
      }
      if (payload.paymentMethod !== 'COD' && payload.paymentMethod !== 'UPI') {
        throw new Error('Only Direct UPI QR and Cash on Delivery (COD) payments are supported for new orders.');
      }
      const res = await api.placeOrder({
        ...payload,
        paymentMethod: payload.paymentMethod,
        policyAcknowledged: true,
        idempotencyKey:
          payload.idempotencyKey || `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        items: state.cart.map((c) => ({
          productId: c.productId,
          quantity: c.quantity,
          variant: c.variant || '',
        })),
      });
      await Promise.all([refreshCatalog(), refreshUserData()]);
      return dtoOrder(res.order);
    },
    [state.cart, refreshCatalog, refreshUserData]
  );

  // Real Auth Actions (Google-only OAuth + HttpOnly server-side session cookie)
  const loginWithGoogle = useCallback(async (): Promise<UserDTO | null> => {
    const result = await signInWithGoogle();
    if (result.redirected) {
      return null;
    }
    const sess = await api.createServerSession();
    const user = await refreshUserData();
    return user ?? sess.user;
  }, [refreshUserData]);

  const logoutAccount = useCallback(async () => {
    await api.logoutServerSession().catch(() => {});
    await logOut();
  }, []);

  const updateCustomerProfile = useCallback(
    async (patch: { name: string; mobile: string; city: string; state: string }) => {
      if (!authUser) return;
      await api.updateMe({ name: patch.name, phone: patch.mobile });
      await refreshUserData();
    },
    [authUser, refreshUserData]
  );

  const updateStylePreference = useCallback(
    async (stylePreference: 'men' | 'women') => {
      if (!authUser) return;
      await api.updateStylePreference(stylePreference);
      setAuthUser((prev) => (prev ? { ...prev, stylePreference } : prev));
      setState((prev) => ({
        ...prev,
        session: {
          ...prev.session,
          customer: prev.session.customer
            ? { ...prev.session.customer, stylePreference }
            : prev.session.customer,
        },
      }));
    },
    [authUser]
  );

  const saveCustomerAddress = useCallback(
    async (address: Omit<SavedAddress, 'id'> & { id?: string }) => {
      if (!authUser) return;
      await api.saveAddress({
        label: address.label,
        name: address.name,
        mobile: address.mobile,
        email: address.email,
        street: address.street,
        city: address.city,
        state: address.state,
        pincode: address.pincode,
        isDefault: Boolean(address.isDefault),
      });
      await refreshUserData();
    },
    [authUser, refreshUserData]
  );

  const deleteCustomerAddress = useCallback(
    async (addressId: string) => {
      if (!authUser) return;
      await api.deleteAddress(Number(addressId));
      await refreshUserData();
    },
    [authUser, refreshUserData]
  );

  const requestReturn = useCallback(
    async (payload: Omit<ReturnRequest, 'id' | 'status' | 'createdAt'>) => {
      const validReasons = ['Defective', 'Damaged', 'Wrong Item', 'Counterfeit', 'Materially Different'];
      const reason = validReasons.find((r) => payload.reason.toLowerCase().includes(r.toLowerCase())) || 'Defective';
      await api.submitComplaint({
        orderId: payload.orderId,
        reason,
        details: `${payload.reason} (${payload.productName})`.slice(0, 1000),
      });
      await refreshUserData();
    },
    [refreshUserData]
  );

  const submitSupportTicket = useCallback(
    async (payload: { name: string; email: string; topic: string; message: string }): Promise<SupportTicket> => {
      const res = await api.submitSupport(payload);
      return {
        id: res.ticket.id,
        name: res.ticket.name,
        email: res.ticket.email,
        topic: res.ticket.topic,
        message: res.ticket.message,
        status: res.ticket.status === 'Resolved' ? 'Resolved' : 'Open',
        createdAt: String(res.ticket.createdAt).slice(0, 10),
      };
    },
    []
  );

  // Admin Mutations (STRICTLY server-authoritative: await PostgreSQL write, throw on failure, refresh & broadcast on success!)
  const syncAfterAdminMutation = useCallback(
    async (scope: 'catalog' | 'settings' | 'orders' | 'all' = 'all') => {
      await Promise.all([refreshAdminOverview(), refreshCatalog()]);
      broadcastLocalSync(scope);
    },
    [refreshAdminOverview, refreshCatalog, broadcastLocalSync]
  );

  const upsertProduct = useCallback(
    async (product: Product) => {
      const isEdit = state.products.some((p) => p.id === product.id);
      await api.adminSaveProduct(
        {
          id: isEdit ? product.id : undefined,
          name: product.name,
          sku: product.sku,
          description: product.description,
          categoryId: product.categoryId,
          brandId: product.brandId || null,
          subcategory: product.subcategory,
          mrp: product.mrp,
          price: product.price,
          stock: product.stock,
          status: product.status,
          image: product.image,
          artworkKey: product.artworkKey,
          featured: product.featured,
          trending: product.trending,
          bestSeller: product.bestSeller,
          newArrival: product.newArrival,
          variants: product.variants || [],
          specs: product.specs || [],
          gender: product.gender || 'unisex',
        },
        isEdit
      );
      await syncAfterAdminMutation('catalog');
    },
    [state.products, syncAfterAdminMutation]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      await api.adminDeleteProduct(productId);
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const updateStock = useCallback(
    async (productId: string, stock: number) => {
      await api.adminAdjustStock(productId, stock);
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const upsertCategory = useCallback(
    async (category: Category) => {
      await api.adminSaveCategory({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        image: category.image,
        subcategories: category.subcategories,
        active: true,
      });
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      await api.adminDeleteCategory(categoryId);
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      await api.adminUpdateOrder(orderId, { status });
      await syncAfterAdminMutation('orders');
    },
    [syncAfterAdminMutation]
  );

  const updateOrderTracking = useCallback(
    async (orderId: string, patch: { trackingId?: string; courier?: string }) => {
      await api.adminUpdateOrder(orderId, patch);
      await syncAfterAdminMutation('orders');
    },
    [syncAfterAdminMutation]
  );

  const updateReturnStatus = useCallback(
    async (returnId: string, status: ReturnRequest['status']) => {
      await api.adminUpdateComplaint(returnId, status, 0);
      await syncAfterAdminMutation('orders');
    },
    [syncAfterAdminMutation]
  );

  const addReview = useCallback(
    (review: Omit<Review, 'id' | 'date' | 'status'>) => {
      if (!authUser) return;
      void api
        .submitReview({
          productId: review.productId,
          rating: review.rating,
          comment: review.comment,
        })
        .then(() => refreshCatalog());
    },
    [authUser, refreshCatalog]
  );

  const toggleReviewStatus = useCallback(
    async (reviewId: string) => {
      const target = state.reviews.find((r) => r.id === reviewId);
      if (!target) return;
      const next = target.status === 'Approved' ? 'Hidden' : 'Approved';
      await api.adminModerateReview(Number(reviewId), next);
      await syncAfterAdminMutation('all');
    },
    [state.reviews, syncAfterAdminMutation]
  );

  const deleteReview = useCallback(
    async (reviewId: string) => {
      await api.adminDeleteReview(Number(reviewId));
      await syncAfterAdminMutation('all');
    },
    [syncAfterAdminMutation]
  );

  const addProductQuestion = useCallback(
    (payload: { productId: string; customerName: string; question: string }) => {
      void api.submitQuestion(payload);
    },
    []
  );

  const upsertBanner = useCallback(
    async (banner: Banner) => {
      await api.adminSaveBanner({
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle,
        ctaLabel: banner.ctaLabel,
        targetCategory: banner.targetCategory,
        image: banner.image,
        active: banner.active,
        placement: banner.placement,
      });
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const deleteBanner = useCallback(
    async (bannerId: string) => {
      await api.adminDeleteBanner(bannerId);
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const upsertSupplier = useCallback(
    async (supplier: Supplier) => {
      await api.adminSaveSupplier({
        id: supplier.id,
        name: supplier.name,
        contactName: supplier.contact,
        city: supplier.supplierProductId,
        notes: supplier.trackingId,
        status: supplier.status,
      });
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const deleteSupplier = useCallback(
    async (supplierId: string) => {
      await api.adminDeleteSupplier(supplierId);
      await syncAfterAdminMutation('catalog');
    },
    [syncAfterAdminMutation]
  );

  const updateHomepage = useCallback(
    async (patch: Partial<HomepageSettings>) => {
      const next = { ...state.homepage, ...patch };
      const saved = await api.adminSaveSetting('homepage', next as unknown as Record<string, unknown>);
      setState((prev) => ({
        ...prev,
        homepage: { ...DEFAULT_HOMEPAGE, ...((saved?.value as Partial<HomepageSettings>) || next) },
      }));
      broadcastLocalSync('settings');
      await refreshCatalog();
    },
    [state.homepage, broadcastLocalSync, refreshCatalog]
  );

  const updateBrand = useCallback(
    async (patch: Partial<BrandSettings>) => {
      const next = { ...state.brand, ...patch };
      const saved = await api.adminSaveSetting('brand', next as unknown as Record<string, unknown>);
      setState((prev) => ({
        ...prev,
        brand: { ...DEFAULT_BRAND, ...((saved?.value as Partial<BrandSettings>) || next) },
      }));
      broadcastLocalSync('settings');
      await refreshCatalog();
    },
    [state.brand, broadcastLocalSync, refreshCatalog]
  );

  const updateWebsite = useCallback(
    async (patch: Partial<WebsiteSettings>) => {
      const next = { ...state.website, ...patch };
      const saved = await api.adminSaveSetting('website', next as unknown as Record<string, unknown>);
      setState((prev) => ({
        ...prev,
        website: { ...DEFAULT_WEBSITE, ...((saved?.value as Partial<WebsiteSettings>) || next) },
      }));
      broadcastLocalSync('settings');
      await refreshCatalog();
    },
    [state.website, broadcastLocalSync, refreshCatalog]
  );

  const adminVerified = useCallback(
    (user: UserDTO) => {
      setAuthUser(user);
      setState((prev) => ({
        ...prev,
        session: {
          ...prev.session,
          isAdmin: user.role === 'super_admin',
          adminEmail: user.role === 'super_admin' ? user.email : undefined,
        },
      }));
      void refreshAdminOverview();
    },
    [refreshAdminOverview]
  );

  const exportBackupJson = useCallback(() => {
    void api.adminExportOrdersCsv();
  }, []);

  const savedForLaterRows = dbCartRows.filter((r) => r.savedForLater);

  return {
    state,
    loading,
    catalogError,
    userError,
    adminError,
    authReady,
    authUser,
    integrations,
    wishlists,
    notifications,
    dbCartRows,
    savedForLaterRows,
    syncVersion,
    refreshCatalog,
    refreshUserData,
    refreshAdminOverview,
    addToCart,
    updateCartQty,
    removeFromCart,
    saveForLater,
    removeSavedItem,
    clearCart,
    toggleWishlist,
    markRecentlyViewed,
    placeOrderAsync,
    loginWithGoogle,
    logoutAccount,
    adminVerified,
    updateCustomerProfile,
    updateStylePreference,
    saveCustomerAddress,
    deleteCustomerAddress,
    requestReturn,
    submitSupportTicket,
    upsertProduct,
    deleteProduct,
    updateStock,
    upsertCategory,
    deleteCategory,
    updateOrderStatus,
    updateOrderTracking,
    deleteOrder: async (id: string) => {
      await api.adminDeleteOrder(id);
      await syncAfterAdminMutation('orders');
    },
    updateReturnStatus,
    addReview,
    toggleReviewStatus,
    deleteReview,
    addProductQuestion,
    upsertBanner,
    deleteBanner,
    upsertSupplier,
    deleteSupplier,
    updateHomepage,
    updateBrand,
    updateWebsite,
    resetDemoData: refreshCatalog,
    exportBackupJson,
  };
}
