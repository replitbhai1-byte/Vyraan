import {
  BarChart3,
  Bell,
  Boxes,
  ExternalLink,
  FileText,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  CreditCard,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import { BrandEmblem } from '../ui/BrandLogo';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { formatINR } from '../../data/seed';
import type { IntegrationFlags } from '../../services/api';
import {
  AdminSection,
  Banner,
  Brand,
  BrandSettings,
  Category,
  Customer,
  HomepageSettings,
  Order,
  OrderStatus,
  Product,
  ProductQuestion,
  ReturnRequest,
  Review,
  Supplier,
  SupportTicket,
  WebsiteSettings,
} from '../../types';
import { AdminCategories, AdminInventory, AdminProducts } from './AdminCatalog';
import {
  AdminNotifications,
  AdminReports,
  AdminReturnsRefunds,
} from './AdminExtras';
import { AdminCustomers, AdminOrders, AdminReviews } from './AdminOperations';
import { AdminOverview } from './AdminOverview';
import { AdminPlatformFee, AdminProfile, AdminReturnPolicy } from './AdminPolicyFee';
import {
  AdminBanners,
  AdminBrandSettings,
  AdminHomepageEditor,
  AdminWebsiteSettings,
} from './AdminSettings';
import { AdminSuppliers } from './AdminSuppliers';
import { AdminUpiSettings } from './AdminUpiSettings';
import { AdminUpiTransactions } from './AdminUpiTransactions';
import { AdminAskAiView } from './AdminAskAiView';

interface AdminLayoutProps {
  section: AdminSection;
  brand: BrandSettings;
  homepage: HomepageSettings;
  website: WebsiteSettings;
  categories: Category[];
  brands: Brand[];
  products: Product[];
  orders: Order[];
  customers: Customer[];
  returns: ReturnRequest[];
  tickets: SupportTicket[];
  reviews: Review[];
  banners: Banner[];
  suppliers: Supplier[];
  questions?: ProductQuestion[];
  integrations?: IntegrationFlags;
  adminEmail?: string;
  onAdminLogout: () => void;
  onSectionChange: (section: AdminSection) => void;
  onBackToStore: () => void;
  onUpsertProduct: (p: Product) => void | Promise<void>;
  onDeleteProduct: (id: string) => void | Promise<void>;
  onUpdateStock: (id: string, stock: number) => void | Promise<void>;
  onUpsertCategory: (c: Category) => void | Promise<void>;
  onDeleteCategory: (id: string) => void | Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void | Promise<void>;
  onUpdateOrderTracking: (
    orderId: string,
    patch: { trackingId?: string; courier?: string; forwardingStatus?: Order['forwardingStatus'] }
  ) => void | Promise<void>;
  onDeleteOrder: (orderId: string) => void | Promise<void>;
  onUpdateReturnStatus: (returnId: string, status: ReturnRequest['status']) => void | Promise<void>;
  onToggleReviewStatus: (id: string) => void | Promise<void>;
  onDeleteReview: (id: string) => void | Promise<void>;
  onUpsertBanner: (b: Banner) => void | Promise<void>;
  onDeleteBanner: (id: string) => void | Promise<void>;
  onUpsertSupplier: (s: Supplier) => void | Promise<void>;
  onDeleteSupplier: (id: string) => void | Promise<void>;
  onUpdateHomepage: (patch: Partial<HomepageSettings>) => void | Promise<void>;
  onUpdateBrand: (patch: Partial<BrandSettings>) => void | Promise<void>;
  onUpdateWebsite: (patch: Partial<WebsiteSettings>) => void | Promise<void>;
  onExportBackup: () => void;
  onResetDemoData: () => void;
  onRefreshCatalog?: () => void;
  syncVersion?: number;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}

const SIDEBAR_ITEMS: { id: AdminSection; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'ask-ai', label: 'VYRAAN Ask AI', icon: Sparkles },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories & Brands', icon: FolderTree },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'homepage', label: 'Homepage Editor', icon: LayoutTemplate },
  { id: 'banners', label: 'Banner Management', icon: ImageIcon },
  { id: 'reviews', label: 'Reviews & Q&A', icon: MessageSquare },
  { id: 'returns', label: 'Returns & Complaints', icon: RotateCcw },
  { id: 'refunds', label: 'Refunds Queue', icon: ReceiptIndianRupee },
  { id: 'suppliers', label: 'Suppliers & Dropship', icon: Truck },
  { id: 'platform-fee', label: 'Platform Fee (₹10)', icon: ReceiptIndianRupee },
  { id: 'upi-payments', label: 'Direct UPI Transactions', icon: CreditCard },
  { id: 'upi-settings', label: 'UPI Payment Settings', icon: QrCode },
  { id: 'return-policy', label: 'Return Policy', icon: FileText },
  { id: 'reports', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'notifications', label: 'Notifications & Support', icon: Bell },
  { id: 'website-settings', label: 'Website Settings', icon: Settings },
  { id: 'brand-settings', label: 'Brand Settings', icon: Palette },
  { id: 'admin-profile', label: 'Admin Profile', icon: ShieldCheck },
];

export function AdminLayout(props: AdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vyraan_admin_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('vyraan_admin_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [darkMode]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const notifications = useMemo(() => {
    const items: { id: string; title: string; detail: string; section: AdminSection }[] = [];
    props.orders
      .filter((o) => o.status === 'Pending' || o.status === 'Confirmed')
      .slice(0, 3)
      .forEach((o) =>
        items.push({
          id: `n-${o.id}`,
          title: `Order ${o.id} (${o.status})`,
          detail: `${o.customerName} · ${formatINR(o.total)}`,
          section: 'orders',
        })
      );
    props.products
      .filter((p) => p.stock <= 10)
      .slice(0, 2)
      .forEach((p) =>
        items.push({
          id: `stk-${p.id}`,
          title: `Low stock alert: ${p.sku}`,
          detail: `${p.name} — ${p.stock} remaining`,
          section: 'inventory',
        })
      );
    return items;
  }, [props.orders, props.products]);

  const activeLabel =
    SIDEBAR_ITEMS.find((i) => i.id === props.section)?.label ?? 'Dashboard Overview';

  const SidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-[#0B1221] text-white border-r border-white/10">
      <div className={`flex h-16 items-center border-b border-white/10 ${isCompact ? 'justify-center px-2' : 'justify-between px-5'}`}>
        {!isCompact ? (
          <button
            type="button"
            onClick={props.onBackToStore}
            className="group inline-flex items-center gap-2 text-left focus:outline-none truncate"
          >
            <BrandEmblem alt={`${props.brand.name} emblem`} className="h-8 w-auto" />
            <span className="font-display text-lg font-bold tracking-[0.18em] text-[#F5D78E]">
              {props.brand.name}
            </span>
            <span className="text-[9px] font-bold tracking-[0.16em] text-slate-400 uppercase">
              Admin
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={props.onBackToStore}
            title={props.brand.name}
            className="group flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 ring-1 ring-[#D4AF37]/30 transition hover:bg-white/10"
          >
            <BrandEmblem alt={`${props.brand.name} emblem`} className="h-7 w-auto" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!isCompact && (
        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Find control..."
              className="h-9 w-full rounded-lg border border-white/10 bg-white/5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#2563FF] focus:outline-none"
            />
          </div>
        </div>
      )}

      <nav aria-label="Admin sidebar" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5 scrollbar-thin">
        {SIDEBAR_ITEMS.filter((item) =>
          !menuSearch.trim() || item.label.toLowerCase().includes(menuSearch.trim().toLowerCase())
        ).map((item) => {
          const Icon = item.icon;
          const active = props.section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={isCompact ? item.label : undefined}
              onClick={() => {
                props.onSectionChange(item.id);
                setSidebarOpen(false);
              }}
              className={`group relative flex w-full items-center rounded-xl py-2.5 text-left text-[13px] font-medium transition-colors duration-200 ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-3'
              } ${
                active
                  ? 'text-white'
                  : 'text-slate-300/80 hover:bg-white/8 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={isCompact ? 'admin-sidebar-active-compact' : 'admin-sidebar-active'}
                  transition={{ duration: 0.28, ease: LUXURY_EASE }}
                  className="pointer-events-none absolute inset-0 rounded-xl bg-[#2563FF] shadow-[0_8px_22px_-8px_rgba(37,99,255,0.65)]"
                />
              )}
              <Icon className="relative z-10 h-[17px] w-[17px] shrink-0 transition-transform duration-200 group-hover:scale-105" />
              {!isCompact && <span className="relative z-10 truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-2.5 space-y-1">
        <button
          type="button"
          title={isCompact ? 'View Storefront' : undefined}
          onClick={props.onBackToStore}
          className={`flex w-full items-center rounded-xl py-2.5 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white ${
            isCompact ? 'justify-center px-0' : 'gap-3 px-3'
          }`}
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          {!isCompact && <span>View Storefront</span>}
        </button>
        <button
          type="button"
          title={isCompact ? 'Logout' : undefined}
          onClick={() => {
            props.onAdminLogout();
            props.onNotify('Signed out of Super Admin Panel.');
          }}
          className={`flex w-full items-center rounded-xl py-2.5 text-[13px] font-medium text-slate-400 transition-colors hover:bg-[#EFF6FF]0/15 hover:text-rose-300 ${
            isCompact ? 'justify-center px-0' : 'gap-3 px-3'
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCompact && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F8FC] dark:bg-[#0B1221] text-[#101828] dark:text-slate-100 transition-colors duration-300">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {SidebarContent(collapsed)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-[#0B1221]/65 backdrop-blur-[2px]"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="relative h-full w-72 max-w-[85vw] shadow-2xl"
            >
              {SidebarContent(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E6ECF5] dark:border-slate-800 bg-white/88 dark:bg-[#101828]/90 backdrop-blur-xl px-4 sm:px-6 lg:px-8 transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="rounded-xl p-2 text-[#101828] dark:text-slate-100 hover:bg-[#F5F8FC] dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex rounded-xl p-2 text-[#667085] dark:text-slate-400 transition-colors hover:bg-[#F5F8FC] dark:hover:bg-slate-800 hover:text-[#101828] dark:hover:text-white"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <p className="truncate text-xs text-[#667085] dark:text-slate-400">
              Admin Console <span className="mx-1.5 opacity-50">/</span>
              <span className="font-semibold text-[#101828] dark:text-slate-100">{activeLabel}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0" ref={notifRef}>
            {/* Persistent Ask AI Quick Entry */}
            <button
              type="button"
              onClick={() => props.onSectionChange('ask-ai')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                props.section === 'ask-ai'
                  ? 'bg-[#0B1221] text-[#F5D78E] ring-1 ring-[#D4AF37]/45'
                  : 'border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 text-[#101828] dark:text-slate-100 hover:border-[#D4AF37]'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${props.section === 'ask-ai' ? 'text-[#F5D78E]' : 'text-[#B58C1E] dark:text-[#F5D78E]'}`} />
              <span className="hidden sm:inline">Ask AI</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 text-[#101828] dark:text-slate-100 transition-colors hover:border-[#2563FF]"
            >
              {darkMode ? <Sun className="h-4 w-4 text-[#00C8FF]" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 text-[#101828] dark:text-slate-100 transition-colors hover:border-[#2563FF]"
              >
                <Bell className="h-4 w-4" />
                {!notifRead && notifications.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#2563FF]" />
                )}
              </button>

              <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: LUXURY_EASE }}
                  className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-[#101828] shadow-2xl origin-top-right"
                >
                  <div className="flex items-center justify-between border-b border-[#E6ECF5] dark:border-slate-800 px-4 py-3">
                    <p className="text-xs font-semibold text-[#101828] dark:text-slate-100">
                      Notifications
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotifRead(true)}
                      className="text-[11px] font-semibold text-[#2563FF] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-[#E6ECF5] dark:divide-slate-800 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-center text-xs text-[#667085] dark:text-slate-400">
                        You are all caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            props.onSectionChange(n.section);
                            setNotifOpen(false);
                            setNotifRead(true);
                          }}
                          className="w-full px-4 py-3 text-left transition-colors hover:bg-[#F5F8FC] dark:hover:bg-slate-800/70"
                        >
                          <p className="text-xs font-semibold text-[#101828] dark:text-slate-100">
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#667085] dark:text-slate-400">
                            {n.detail}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => props.onSectionChange('admin-profile')}
              className="hidden sm:inline-flex h-9 items-center gap-2 rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-[#101828] dark:text-slate-100 hover:border-[#2563FF] transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#2563FF]" />
              <span className="max-w-[120px] truncate">{props.adminEmail?.split('@')[0] ?? 'Super Admin'}</span>
            </button>

            <button
              type="button"
              onClick={props.onBackToStore}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2563FF] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              Storefront <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8 lg:pb-8 max-w-[1400px] w-full overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={props.section}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: LUXURY_EASE }}
            >
          {props.section === 'overview' && (
            <AdminOverview
              products={props.products}
              orders={props.orders}
              customers={props.customers}
              categories={props.categories}
              website={props.website}
              onUpdateWebsite={props.onUpdateWebsite}
              onNavigateSection={props.onSectionChange}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'ask-ai' && (
            <AdminAskAiView
              onRefreshCatalog={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'products' && (
            <AdminProducts
              products={props.products}
              categories={props.categories}
              onUpsert={props.onUpsertProduct}
              onDelete={props.onDeleteProduct}
              onRefresh={props.onRefreshCatalog}
              onOpenCategories={() => props.onSectionChange('categories')}
              syncVersion={props.syncVersion}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'categories' && (
            <AdminCategories
              categories={props.categories}
              brands={props.brands}
              products={props.products}
              onUpsert={props.onUpsertCategory}
              onDelete={props.onDeleteCategory}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'orders' && (
            <AdminOrders
              orders={props.orders}
              shiprocketConfigured={props.integrations?.shiprocketConfigured}
              onUpdateStatus={props.onUpdateOrderStatus}
              onUpdateTracking={props.onUpdateOrderTracking}
              onDeleteOrder={props.onDeleteOrder}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'customers' && (
            <AdminCustomers
              customers={props.customers}
              orders={props.orders}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'returns' && (
            <AdminReturnsRefunds
              mode="returns"
              returns={props.returns}
              onUpdateStatus={props.onUpdateReturnStatus}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'refunds' && (
            <AdminReturnsRefunds
              mode="refunds"
              returns={props.returns}
              onUpdateStatus={props.onUpdateReturnStatus}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'notifications' && (
            <AdminNotifications
              orders={props.orders}
              products={props.products}
              returns={props.returns}
              tickets={props.tickets}
              onNavigateSection={props.onSectionChange}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'reports' && (
            <AdminReports
              orders={props.orders}
              products={props.products}
              categories={props.categories}
              returns={props.returns}
              website={props.website}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'inventory' && (
            <AdminInventory
              products={props.products}
              onUpdateStock={props.onUpdateStock}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'homepage' && (
            <AdminHomepageEditor
              homepage={props.homepage}
              onUpdate={props.onUpdateHomepage}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'banners' && (
            <AdminBanners
              banners={props.banners}
              categories={props.categories}
              onUpsert={props.onUpsertBanner}
              onDelete={props.onDeleteBanner}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'reviews' && (
            <AdminReviews
              reviews={props.reviews}
              products={props.products}
              questions={props.questions}
              onToggleStatus={props.onToggleReviewStatus}
              onDelete={props.onDeleteReview}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'suppliers' && (
            <AdminSuppliers
              suppliers={props.suppliers}
              products={props.products}
              onUpsert={props.onUpsertSupplier}
              onDelete={props.onDeleteSupplier}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'platform-fee' && (
            <AdminPlatformFee
              website={props.website}
              orders={props.orders}
              onUpdate={props.onUpdateWebsite}
              onNotify={props.onNotify}
            />
          )}
          {(props.section === 'upi-payments' || props.section === 'razorpay-payments') && (
            <AdminUpiTransactions
              onNotify={props.onNotify}
              onOpenSettings={() => props.onSectionChange('upi-settings')}
            />
          )}
          {props.section === 'upi-settings' && (
            <AdminUpiSettings onNotify={props.onNotify} />
          )}
          {props.section === 'return-policy' && (
            <AdminReturnPolicy
              website={props.website}
              onUpdate={props.onUpdateWebsite}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'admin-profile' && (
            <AdminProfile
              adminEmail={props.adminEmail}
              onLogout={() => {
                props.onAdminLogout();
                props.onNotify('Signed out of Super Admin Panel.');
              }}
            />
          )}
          {props.section === 'website-settings' && (
            <AdminWebsiteSettings
              website={props.website}
              integrations={props.integrations}
              onUpdate={props.onUpdateWebsite}
              onExportBackup={props.onExportBackup}
              onResetDemoData={props.onResetDemoData}
              onRefresh={props.onRefreshCatalog}
              onNotify={props.onNotify}
            />
          )}
          {props.section === 'brand-settings' && (
            <AdminBrandSettings
              brand={props.brand}
              onUpdate={props.onUpdateBrand}
              onNotify={props.onNotify}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Admin Bottom Quick Bar */}
      <nav
        aria-label="Mobile admin quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E6ECF5] dark:border-slate-800 bg-white/95 dark:bg-[#0B1221]/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { id: 'overview' as AdminSection, label: 'Home', icon: LayoutDashboard },
            { id: 'ask-ai' as AdminSection, label: 'Ask AI', icon: Sparkles },
            { id: 'products' as AdminSection, label: 'Products', icon: Package },
            { id: 'orders' as AdminSection, label: 'Orders', icon: ShoppingCart },
          ].map((item) => {
            const Icon = item.icon;
            const active = props.section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onSectionChange(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#2563FF]' : 'text-[#667085] dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold text-[#667085] dark:text-slate-400"
          >
            <Menu className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
