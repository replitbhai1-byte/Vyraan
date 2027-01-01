import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminLoginGate } from './components/admin/AdminLoginGate';
import { AccountView } from './components/storefront/AccountView';
import { CartDrawer, CartView } from './components/storefront/CartView';
import { CheckoutView, OrderConfirmationView } from './components/storefront/CheckoutView';
import { CompareBar, CompareModal } from './components/storefront/CompareModal';
import { Footer } from './components/storefront/Footer';
import { Header } from './components/storefront/Header';
import { HomeView } from './components/storefront/HomeView';
import {
  AboutPage,
  ContactPage,
  LegalDocPage,
  ReturnPolicyPage,
} from './components/storefront/InfoPagesView';
import { MobileBottomNav } from './components/storefront/MobileBottomNav';
import { ProductDetailView } from './components/storefront/ProductDetailView';
import { QuickViewModal } from './components/storefront/QuickViewModal';
import { ShopView } from './components/storefront/ShopView';
import { StyleOnboardingModal } from './components/storefront/StyleOnboardingModal';
import { SupportWidget } from './components/storefront/SupportWidget';
import { AiShopperWidget } from './components/storefront/AiShopperWidget';
import { SupportView, TrackOrderView } from './components/storefront/SupportTrackView';
import { ScrollProgressBar } from './components/ui/LuxuryMotion';
import { Toast, ToastMessage } from './components/ui/Toast';
import { api } from './services/api';
import { useStore } from './store/useStore';
import { AdminSection, StorefrontRoute, StylePreference } from './types';

const ADMIN_PATH = '/admin';
const LEGACY_ADMIN_PATH = '/vyraan-control';
const ACCOUNT_PATH = '/account';

function parseRouteFromLocation(): StorefrontRoute {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (
    pathname === ADMIN_PATH ||
    pathname.startsWith(`${ADMIN_PATH}/`) ||
    pathname === LEGACY_ADMIN_PATH ||
    pathname.startsWith(`${LEGACY_ADMIN_PATH}/`)
  ) {
    const prefix = pathname.startsWith(LEGACY_ADMIN_PATH) ? LEGACY_ADMIN_PATH : ADMIN_PATH;
    const rest = pathname.slice(prefix.length).replace(/^\/+/, '');
    const rawSection = rest.split('/')[0] || 'overview';
    const section = (rawSection === 'coupons' ? 'overview' : rawSection) as AdminSection;
    return { view: 'admin', section };
  }
  if (pathname === ACCOUNT_PATH || pathname.startsWith(`${ACCOUNT_PATH}/`)) {
    const rawTab = pathname.slice(ACCOUNT_PATH.length).replace(/^\/+/, '').split('/')[0] || 'profile';
    const tab = (rawTab === 'rewards' || rawTab === 'coupons' ? 'profile' : rawTab) as
      | 'profile'
      | 'orders'
      | 'wishlist'
      | 'addresses'
      | 'returns'
      | 'reviews'
      | 'support'
      | 'notifications'
      | 'settings';
    return { view: 'account', tab };
  }
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'track-order') return { view: 'track-order' };
  if (hash === 'support') return { view: 'support' };
  if (hash === 'shop') return { view: 'shop' };
  if (hash === 'cart') return { view: 'cart' };
  if (hash === 'checkout') return { view: 'checkout' };
  if (hash === 'account') return { view: 'account', tab: 'profile' };
  if (hash === 'return-policy') return { view: 'return-policy' };
  if (hash === 'about') return { view: 'about' };
  if (hash === 'contact') return { view: 'contact' };
  if (hash === 'privacy') return { view: 'privacy' };
  if (hash === 'terms') return { view: 'terms' };
  return { view: 'home' };
}

export default function App() {
  const store = useStore();
  const { state } = store;

  const [route, setRoute] = useState<StorefrontRoute>(() => parseRouteFromLocation());
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const [styleModalOpen, setStyleModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [adminSessionState, setAdminSessionState] = useState<'idle' | 'checking' | 'verified' | 'denied'>('idle');

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const adminSection = route.view === 'admin' ? route.section : undefined;

  // Strictly verify Super Admin privileges against GET /api/admin/session when visiting /admin.
  // Authenticated customer accounts attempting direct /admin URL access are redirected straight to /account.
  useEffect(() => {
    if (route.view !== 'admin') {
      setAdminSessionState('idle');
      return;
    }
    if (window.location.pathname.startsWith(LEGACY_ADMIN_PATH)) {
      const normalized = `${ADMIN_PATH}${adminSection && adminSection !== 'overview' ? `/${adminSection}` : ''}`;
      window.history.replaceState({}, '', normalized);
    }
    if (!store.authReady) {
      setAdminSessionState('checking');
      return;
    }
    if (!store.authUser) {
      setAdminSessionState('denied');
      return;
    }
    let cancelled = false;
    setAdminSessionState('checking');
    api
      .adminSession()
      .then((sess) => {
        if (cancelled) return;
        if (sess.authorized && sess.role === 'super_admin') {
          setAdminSessionState('verified');
          void store.refreshAdminOverview();
        } else {
          setAdminSessionState('denied');
          window.history.replaceState({}, '', ACCOUNT_PATH);
          setRoute({ view: 'account', tab: 'profile' });
          notify('Access denied. Only the authorized Super Admin account can access /admin.', 'error');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setAdminSessionState('denied');
        window.history.replaceState({}, '', ACCOUNT_PATH);
        setRoute({ view: 'account', tab: 'profile' });
        notify('Access denied. Customer accounts are redirected to the Customer Portal.', 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [route.view, adminSection, store.authReady, store.authUser?.uid, store.refreshAdminOverview, notify]);

  const navigate = useCallback(
    (next: StorefrontRoute) => {
      setRoute(next);
      if (next.view === 'product') {
        store.markRecentlyViewed(next.productId);
      }
      if (next.view === 'admin') {
        const nextPath =
          next.section && next.section !== 'overview' ? `${ADMIN_PATH}/${next.section}` : ADMIN_PATH;
        if (window.location.pathname !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
      } else if (next.view === 'account') {
        const nextPath =
          next.tab && next.tab !== 'profile' ? `${ACCOUNT_PATH}/${next.tab}` : ACCOUNT_PATH;
        if (window.location.pathname !== nextPath || window.location.hash) {
          window.history.pushState({}, '', nextPath);
        }
      } else {
        const leavingSpecialPath =
          window.location.pathname.startsWith(ADMIN_PATH) ||
          window.location.pathname.startsWith(LEGACY_ADMIN_PATH) ||
          window.location.pathname.startsWith(ACCOUNT_PATH);
        if (leavingSpecialPath) {
          window.history.pushState({}, '', next.view === 'home' ? '/' : `/#${next.view}`);
        } else if (next.view === 'home') {
          window.location.hash = '';
        } else if (
          next.view === 'shop' ||
          next.view === 'cart' ||
          next.view === 'checkout' ||
          next.view === 'track-order' ||
          next.view === 'support' ||
          next.view === 'return-policy' ||
          next.view === 'about' ||
          next.view === 'contact' ||
          next.view === 'privacy' ||
          next.view === 'terms'
        ) {
          window.location.hash = next.view;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [store]
  );

  useEffect(() => {
    const onLocationChange = () => setRoute(parseRouteFromLocation());
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    return () => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, []);

  const handleAddToCart = useCallback(
    (productId: string, qty = 1, variant?: string) => {
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return;
      if (prod.stock <= 0) {
        notify(`${prod.name} is currently out of stock.`, 'error');
        return;
      }
      store.addToCart(productId, qty, variant ?? '');
      notify(`Added ${prod.name} to your bag.`);
      setCartDrawerOpen(true);
    },
    [state.products, store, notify]
  );

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      const exists = state.wishlist.includes(productId);
      store.toggleWishlist(productId);
      notify(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
    },
    [state.wishlist, store, notify]
  );

  const handleToggleCompare = useCallback(
    (productId: string) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          notify('Removed from compare list.', 'info');
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 3) {
          notify('You can compare up to 3 products at once.', 'info');
          return prev;
        }
        notify('Added to comparison bar.');
        return [...prev, productId];
      });
    },
    [notify]
  );

  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => state.products.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [compareIds, state.products]
  );

  const totalCartItems = state.cart.reduce((sum, item) => sum + item.quantity, 0);

  // Separate private Super Admin Dashboard at /vyraan-control (strictly server-verified owner session)
  if (route.view === 'admin') {
    if (adminSessionState === 'checking' || adminSessionState === 'idle') {
      return (
        <MotionConfig reducedMotion="user">
          <div className="min-h-screen bg-[#0B1221] text-white flex items-center justify-center p-6">
            <div className="text-center space-y-3">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#2563FF] border-t-transparent" />
              <p className="text-xs font-semibold tracking-wider uppercase text-slate-300">
                Verifying owner session...
              </p>
            </div>
          </div>
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </MotionConfig>
      );
    }

    if (adminSessionState !== 'verified' || !state.session.isAdmin) {
      return (
        <MotionConfig reducedMotion="user">
          <AdminLoginGate
            brand={state.brand}
            currentUser={store.authUser}
            onAdminVerified={(user) => {
              store.adminVerified(user);
              setAdminSessionState('verified');
            }}
            onCustomerRedirect={() => {
              navigate({ view: 'account', tab: 'profile' });
            }}
            onBackToStore={() => navigate({ view: 'home' })}
            onNotify={notify}
          />
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </MotionConfig>
      );
    }

    return (
      <MotionConfig reducedMotion="user">
        {store.adminError && (
          <div className="bg-rose-600 px-4 py-2 text-center text-xs font-medium text-white flex flex-wrap items-center justify-center gap-3">
            <span>Admin data error: {store.adminError}</span>
            <button
              type="button"
              onClick={() => void store.refreshAdminOverview()}
              className="rounded-md bg-white/20 px-2.5 py-1 text-[11px] font-bold hover:bg-white/30"
            >
              Retry
            </button>
          </div>
        )}
        <AdminLayout
          section={route.section ?? 'overview'}
          brand={state.brand}
          homepage={state.homepage}
          website={state.website}
          categories={state.categories}
          brands={state.brands}
          products={state.products}
          orders={state.orders}
          customers={state.customers}
          returns={state.returns}
          tickets={state.tickets}
          reviews={state.reviews}
          banners={state.banners}
          suppliers={state.suppliers}
          questions={state.questions}
          integrations={store.integrations}
          adminEmail={state.session.adminEmail}
          onAdminLogout={() => {
            void store.logoutAccount();
            notify('Signed out of Super Admin Panel.', 'info');
          }}
          onSectionChange={(section) => navigate({ view: 'admin', section })}
          onBackToStore={() => navigate({ view: 'home' })}
          onUpsertProduct={store.upsertProduct}
          onDeleteProduct={store.deleteProduct}
          onUpdateStock={store.updateStock}
          onUpsertCategory={store.upsertCategory}
          onDeleteCategory={store.deleteCategory}
          onUpdateOrderStatus={store.updateOrderStatus}
          onUpdateOrderTracking={store.updateOrderTracking}
          onDeleteOrder={store.deleteOrder}
          onUpdateReturnStatus={store.updateReturnStatus}
          onToggleReviewStatus={store.toggleReviewStatus}
          onDeleteReview={store.deleteReview}
          onUpsertBanner={store.upsertBanner}
          onDeleteBanner={store.deleteBanner}
          onUpsertSupplier={store.upsertSupplier}
          onDeleteSupplier={store.deleteSupplier}
          onUpdateHomepage={store.updateHomepage}
          onUpdateBrand={store.updateBrand}
          onUpdateWebsite={store.updateWebsite}
          onExportBackup={store.exportBackupJson}
          onResetDemoData={store.resetDemoData}
          onRefreshCatalog={() => {
            void store.refreshAdminOverview();
            void store.refreshCatalog();
          }}
          syncVersion={store.syncVersion}
          onNotify={notify}
        />
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </MotionConfig>
    );
  }

  // Active Storefront View
  const activeProduct =
    route.view === 'product'
      ? state.products.find((p) => p.id === route.productId)
      : undefined;

  const confirmedOrder =
    route.view === 'order-confirmation'
      ? state.orders.find((o) => o.id === route.orderId)
      : undefined;

  const activeStylePreference: StylePreference | null = store.authUser?.stylePreference ?? null;
  const needsStyleOnboarding =
    store.authReady &&
    Boolean(store.authUser) &&
    Boolean(state.session.customer) &&
    !activeStylePreference &&
    store.authUser?.role !== 'super_admin';

  const routeKey =
    route.view === 'product'
      ? `product-${route.productId}`
      : route.view === 'shop'
        ? `shop-${route.gender ?? 'all'}-${route.category ?? 'all'}-${route.subcategory ?? 'all'}-${route.brand ?? 'all'}-${route.query ?? ''}-${route.collection ?? ''}`
        : route.view === 'account'
          ? `account-${route.tab ?? 'profile'}`
          : route.view;

  return (
    <MotionConfig reducedMotion="user">
      <ScrollProgressBar />
      <div className="flex min-h-screen flex-col bg-white text-[#101828] pb-16 lg:pb-0">
        <Header
          brand={state.brand}
          homepage={state.homepage}
          categories={state.categories}
          products={state.products}
          route={route}
          cartCount={totalCartItems}
          wishlistCount={state.wishlist.length}
          customerName={state.session.customer?.name}
          stylePreference={activeStylePreference}
          onNavigate={navigate}
          onOpenCartDrawer={() => setCartDrawerOpen(true)}
        />

        {state.website.maintenanceMode && state.website.maintenanceMessage?.trim() && (
          <div className="bg-[#0B1221] px-4 py-2.5 text-center text-xs font-medium text-white border-b border-white/10">
            {state.website.maintenanceMessage}
          </div>
        )}

        {store.bootstrapError && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
            Store settings could not be refreshed.{' '}
            <button type="button" className="font-semibold underline" onClick={() => void store.refreshBootstrap()}>
              Retry
            </button>
          </div>
        )}

        {store.catalogError && (
          <div
            role="alert"
            className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-center text-xs text-rose-900"
          >
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-3">
              <span>
                <strong>Connection Error:</strong> {store.catalogError}
              </span>
              <button
                type="button"
                onClick={() => void store.refreshCatalog()}
                className="rounded-md bg-rose-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-800"
              >
                Retry Connection
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {store.loading && state.products.length === 0 && !store.catalogError ? (
            <div className="flex min-h-[45vh] items-center justify-center px-4">
              <div className="text-center space-y-3">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#2563FF] border-t-transparent" />
                <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                  Loading live VYRAAN catalog...
                </p>
              </div>
            </div>
          ) : null}
          <AnimatePresence mode="wait">
            <motion.div
              key={routeKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {route.view === 'home' && (
                <HomeView
                  brand={state.brand}
                  homepage={state.homepage}
                  categories={state.categories}
                  products={state.products}
                  recentlyViewedIds={state.recentlyViewed}
                  banners={state.banners}
                  wishlist={state.wishlist}
                  compareIds={compareIds}
                  stylePreference={activeStylePreference}
                  onNavigate={navigate}
                  onAddToCart={(id) => handleAddToCart(id, 1)}
                  onToggleWishlist={handleToggleWishlist}
                  onToggleCompare={handleToggleCompare}
                  onQuickView={(id) => setQuickViewId(id)}
                  onNotify={notify}
                />
              )}

              {route.view === 'shop' && (
                <ShopView
                  categories={state.categories}
                  brands={state.brands}
                  products={state.products}
                  wishlist={state.wishlist}
                  compareIds={compareIds}
                  initialGender={route.gender}
                  initialCategory={route.category}
                  initialSubcategory={route.subcategory}
                  initialBrand={route.brand}
                  initialQuery={route.query}
                  initialCollection={route.collection}
                  onNavigate={navigate}
                  onAddToCart={(id) => handleAddToCart(id, 1)}
                  onToggleWishlist={handleToggleWishlist}
                  onToggleCompare={handleToggleCompare}
                  onQuickView={(id) => setQuickViewId(id)}
                />
              )}

              {route.view === 'product' && activeProduct && (
                <ProductDetailView
                  product={activeProduct}
                  categories={state.categories}
                  allProducts={state.products}
                  reviews={state.reviews}
                  questions={state.questions}
                  website={state.website}
                  wishlist={state.wishlist}
                  recentlyViewedIds={state.recentlyViewed}
                  compared={compareIds.includes(activeProduct.id)}
                  isSignedIn={Boolean(store.authUser)}
                  customerName={state.session.customer?.name}
                  onNavigate={navigate}
                  onAddToCart={handleAddToCart}
                  onToggleWishlist={handleToggleWishlist}
                  onToggleCompare={handleToggleCompare}
                  onAddReview={store.addReview}
                  onAddQuestion={store.addProductQuestion}
                  onNotify={notify}
                />
              )}

              {route.view === 'product' && !activeProduct && (
                <div className="mx-auto max-w-xl px-4 py-20 text-center">
                  <h1 className="font-display text-3xl font-bold text-[#101828]">
                    Product not found
                  </h1>
                  <p className="mt-2 text-sm text-[#475569]">
                    This item may have been removed or is currently unavailable.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'shop' })}
                    className="mt-6 rounded-full bg-[#101828] px-6 py-2.5 text-xs font-bold text-white"
                  >
                    Browse Catalog
                  </button>
                </div>
              )}

              {route.view === 'cart' && (
                <CartView
                  cart={state.cart}
                  products={state.products}
                  website={state.website}
                  savedForLaterRows={store.savedForLaterRows}
                  isSignedIn={Boolean(store.authUser)}
                  onUpdateQty={store.updateCartQty}
                  onRemoveItem={store.removeFromCart}
                  onSaveForLater={store.saveForLater}
                  onRemoveSavedItem={store.removeSavedItem}
                  onNavigate={navigate}
                  onNotify={notify}
                />
              )}

              {route.view === 'checkout' && !store.bootstrapReady && (
                <div role="status" className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-[#667085]">
                  {store.bootstrapError ? 'Checkout settings are unavailable.' : 'Loading checkout settings…'}
                  {store.bootstrapError && (
                    <button type="button" className="ml-2 font-semibold underline" onClick={() => void store.refreshBootstrap()}>
                      Retry
                    </button>
                  )}
                </div>
              )}
              {route.view === 'checkout' && store.bootstrapReady && (
                <CheckoutView
                  cart={state.cart}
                  products={state.products}
                  website={state.website}
                  customer={state.session.customer}
                  authUser={store.authUser}
                  integrations={store.integrations}
                  onGoogleLogin={async () => {
                    await store.loginWithGoogle();
                  }}
                  onPlaceOrder={async (payload) => {
                    return store.placeOrderAsync(payload);
                  }}
                  onRefreshUser={async () => {
                    await store.refreshUserData();
                  }}
                  onNotify={notify}
                  onNavigate={navigate}
                />
              )}

              {route.view === 'order-confirmation' && (
                <OrderConfirmationView
                  order={confirmedOrder}
                  integrations={store.integrations}
                  onRefreshUser={async () => {
                    await store.refreshUserData();
                  }}
                  onNotify={notify}
                  onNavigate={navigate}
                />
              )}

              {route.view === 'track-order' && (
                <TrackOrderView orders={state.orders} initialOrderId={route.orderId} />
              )}

              {route.view === 'support' && (
                <SupportView
                  brand={state.brand}
                  tickets={state.tickets}
                  onSubmitTicket={store.submitSupportTicket}
                  onNotify={notify}
                />
              )}

              {route.view === 'account' && (
                <AccountView
                  brand={state.brand}
                  customer={state.session.customer}
                  authUser={store.authUser}
                  orders={state.orders}
                  returns={state.returns}
                  products={state.products}
                  categories={state.categories}
                  wishlist={state.wishlist}
                  wishlists={store.wishlists}
                  notifications={store.notifications}
                  integrations={store.integrations}
                  stylePreference={activeStylePreference}
                  initialTab={route.tab}
                  onGoogleLogin={async () => {
                    const user = await store.loginWithGoogle();
                    if (user?.role === 'super_admin') {
                      navigate({ view: 'admin', section: 'overview' });
                      notify('Verified Super Admin session.', 'success');
                    } else if (user) {
                      navigate({ view: 'account', tab: 'profile' });
                      notify('Signed in with Google.');
                    }
                    return user;
                  }}
                  onLogout={store.logoutAccount}
                  onUpdateProfile={store.updateCustomerProfile}
                  onUpdateStylePreference={store.updateStylePreference}
                  onOpenStylePicker={() => setStyleModalOpen(true)}
                  onSaveAddress={store.saveCustomerAddress}
                  onDeleteAddress={store.deleteCustomerAddress}
                  onRequestReturn={store.requestReturn}
                  onToggleWishlist={handleToggleWishlist}
                  onAddToCart={(id) => handleAddToCart(id, 1)}
                  onNavigate={navigate}
                  onNotify={notify}
                  onRefreshUser={async () => {
                    await store.refreshUserData();
                  }}
                />
              )}

              {route.view === 'return-policy' && (
                <ReturnPolicyPage
                  website={state.website}
                  brand={state.brand}
                  onNavigate={navigate}
                />
              )}

              {route.view === 'about' && (
                <AboutPage brand={state.brand} onNavigate={navigate} />
              )}

              {route.view === 'contact' && (
                <ContactPage brand={state.brand} onNavigate={navigate} />
              )}

              {route.view === 'privacy' && (
                <LegalDocPage type="privacy" brand={state.brand} />
              )}

              {route.view === 'terms' && (
                <LegalDocPage type="terms" brand={state.brand} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <Footer
          brand={state.brand}
          categories={state.categories}
          website={state.website}
          onNavigate={navigate}
        />

        {state.website.mobileBottomNavEnabled !== false && (
          <MobileBottomNav
            route={route}
            cartCount={totalCartItems}
            wishlistCount={state.wishlist.length}
            onNavigate={navigate}
            onOpenCartDrawer={() => setCartDrawerOpen(true)}
          />
        )}

        <CompareBar
          products={compareProducts}
          onOpenModal={() => setCompareOpen(true)}
          onRemove={(id) => setCompareIds((p) => p.filter((x) => x !== id))}
          onClear={() => setCompareIds([])}
        />

        <CompareModal
          open={compareOpen}
          products={compareProducts}
          categories={state.categories}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareIds((p) => p.filter((x) => x !== id))}
          onAddToCart={(id) => handleAddToCart(id, 1)}
          onSelectProduct={(id) => navigate({ view: 'product', productId: id })}
        />

        <CartDrawer
          open={cartDrawerOpen}
          onClose={() => setCartDrawerOpen(false)}
          cart={state.cart}
          products={state.products}
          website={state.website}
          onUpdateQty={store.updateCartQty}
          onRemoveItem={store.removeFromCart}
          onAddToCart={(id) => handleAddToCart(id, 1)}
          onNavigate={navigate}
          onNotify={notify}
        />

        <QuickViewModal
          product={quickViewId ? state.products.find((p) => p.id === quickViewId) ?? null : null}
          categoryName={
            quickViewId
              ? state.categories.find(
                  (c) => c.id === state.products.find((p) => p.id === quickViewId)?.categoryId
                )?.name
              : undefined
          }
          wishlisted={quickViewId ? state.wishlist.includes(quickViewId) : false}
          onClose={() => setQuickViewId(null)}
          onAddToCart={(id, qty, variant) => handleAddToCart(id, qty, variant)}
          onBuyNow={(id, qty, variant) => {
            store.addToCart(id, qty, variant ?? '');
            setCartDrawerOpen(false);
            navigate({ view: 'checkout' });
          }}
          onToggleWishlist={handleToggleWishlist}
          onViewFull={(id) => navigate({ view: 'product', productId: id })}
        />

        <AiShopperWidget
          website={state.website}
          onNavigate={navigate}
          onAddToCart={(id, qty = 1) => handleAddToCart(id, qty)}
        />
        <SupportWidget
          brand={state.brand}
          enabled={state.website.supportWidgetEnabled !== false}
          onNavigate={navigate}
        />

        <StyleOnboardingModal
          open={needsStyleOnboarding || styleModalOpen}
          customerName={state.session.customer?.name}
          currentPreference={activeStylePreference}
          allowClose={!needsStyleOnboarding}
          onClose={() => setStyleModalOpen(false)}
          onSelect={async (pref) => {
            await store.updateStylePreference(pref);
            setStyleModalOpen(false);
            notify(`Style preference saved: ${pref === 'men' ? 'MEN' : 'WOMEN'}.`);
          }}
        />

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </MotionConfig>
  );
}
