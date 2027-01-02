import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  Eye,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatINR } from '../../data/seed';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import {
  api,
  type AdminCatalogAnalyticsDTO,
  type AdminCatalogProductDTO,
} from '../../services/api';
import { ArtworkKey, Brand, Category, Product, ProductGender } from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ProductArtwork } from '../ui/ProductArtwork';
import { ProductEditor } from './ProductEditor';
import { SmartProductImporter } from './SmartProductImporter';

export function AdminProducts({
  products,
  categories,
  onUpsert: _onUpsert,
  onDelete,
  onRefresh,
  onOpenCategories,
  onNotify,
  syncVersion,
}: {
  products: Product[];
  categories: Category[];
  onUpsert: (product: Product) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onRefresh?: () => void;
  onOpenCategories?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  syncVersion?: number;
}) {
  const [rows, setRows] = useState<AdminCatalogProductDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<AdminCatalogAnalyticsDTO | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);

  // Filters, search (debounced), sorting & pagination
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | ProductGender>('all');
  const [genderCounts, setGenderCounts] = useState<{ all: number; men: number; women: number; unisex: number }>({
    all: 0,
    men: 0,
    women: 0,
    unisex: 0,
  });
  const [catFilter, setCatFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  // Editor & modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorProductId, setEditorProductId] = useState<string | null>(null);
  const [previewProduct, setPreviewProduct] = useState<AdminCatalogProductDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCatalogProductDTO | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [importerTab, setImporterTab] = useState<'single' | 'bulk' | 'history' | null>(null);

  // Multi-select & bulk toolbar
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkCatId, setBulkCatId] = useState(categories[0]?.id || '');
  const [bulkGender, setBulkGender] = useState<ProductGender>('unisex');
  const [bulkDiscount, setBulkDiscount] = useState('10');
  const [bulkStock, setBulkStock] = useState('25');

  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    api
      .bootstrap()
      .then((b) => {
        if (Array.isArray(b.brands)) setBrands(b.brands);
      })
      .catch(() => {});
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, analyticsRes] = await Promise.all([
        api.adminCatalogList({
          q: debouncedQuery || undefined,
          gender: genderFilter !== 'all' ? genderFilter : undefined,
          categoryId: catFilter !== 'all' ? catFilter : undefined,
          brandId: brandFilter !== 'all' ? brandFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          stock: stockFilter !== 'all' ? stockFilter : undefined,
          sort: sortBy,
          page,
          limit,
        }),
        api.adminCatalogAnalytics(),
      ]);
      setRows(listRes.products);
      setTotal(listRes.total);
      if (listRes.genderCounts) setGenderCounts(listRes.genderCounts);
      setAnalytics(analyticsRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, genderFilter, catFilter, brandFilter, statusFilter, stockFilter, sortBy, page, limit, onNotify]);

  useEffect(() => {
    if (!editorOpen && !importerTab) {
      void loadCatalog();
    }
  }, [loadCatalog, editorOpen, importerTab, syncVersion]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const allSelectedOnPage = rows.length > 0 && rows.every((r) => selectedIds.has(r.id));
  const toggleSelectAll = () => {
    const next = new Set(selectedIds);
    if (allSelectedOnPage) rows.forEach((r) => next.delete(r.id));
    else rows.forEach((r) => next.add(r.id));
    setSelectedIds(next);
  };
  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const runBulkAction = async (
    action:
      | 'publish'
      | 'unpublish'
      | 'archive'
      | 'delete'
      | 'set_category'
      | 'set_gender'
      | 'set_discount'
      | 'set_stock'
  ) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await api.adminCatalogBulkAction({
        productIds: ids,
        action,
        ...(action === 'set_category' ? { categoryId: bulkCatId } : {}),
        ...(action === 'set_gender' ? { gender: bulkGender } : {}),
        ...(action === 'set_discount' ? { discountPercent: Number(bulkDiscount || 0) } : {}),
        ...(action === 'set_stock' ? { stock: Math.max(0, Math.floor(Number(bulkStock || 0))) } : {}),
      });
      onNotify(res.message);
      setSelectedIds(new Set());
      setBulkDeleteConfirm(false);
      await loadCatalog();
      onRefresh?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk action failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const source = selectedIds.size > 0 ? rows.filter((r) => selectedIds.has(r.id)) : rows;
    if (source.length === 0) {
      onNotify('No products to export.');
      return;
    }
    const headers = ['ID', 'Name', 'SKU', 'Gender', 'Category', 'Brand', 'MRP', 'Price', 'Stock', 'Status', 'Units Sold', 'Revenue'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...source.map((p) =>
        [
          p.id,
          p.name,
          p.sku,
          (p.gender || 'unisex').toUpperCase(),
          p.categoryName || catMap.get(p.categoryId)?.name || '',
          p.brandName || '',
          p.mrp,
          p.price,
          p.stock,
          p.status,
          p.unitsSold,
          p.revenue,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyraan-products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${source.length} product(s) to CSV.`);
  };

  const handleDuplicate = async (p: AdminCatalogProductDTO) => {
    try {
      await api.adminDuplicateProduct(p.id);
      onNotify(`Duplicated "${p.name}" as Draft.`);
      await loadCatalog();
      onRefresh?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to duplicate product.');
    }
  };

  const handleQuickArchiveToggle = async (p: AdminCatalogProductDTO) => {
    try {
      const nextAction = p.status !== 'Published' ? 'publish' : 'archive';
      await api.adminCatalogBulkAction({ productIds: [p.id], action: nextAction });
      onNotify(
        nextAction === 'archive'
          ? `Archived "${p.name}".`
          : `Published "${p.name}" live to storefront!`
      );
      await loadCatalog();
      onRefresh?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  if (importerTab) {
    return (
      <SmartProductImporter
        initialTab={importerTab}
        categories={categories}
        onClose={() => {
          setImporterTab(null);
          void loadCatalog();
        }}
        onPublished={() => {
          onRefresh?.();
          void loadCatalog();
        }}
        onNotify={onNotify}
      />
    );
  }

  if (editorOpen) {
    return (
      <ProductEditor
        productId={editorProductId}
        categories={categories}
        brands={brands}
        allProducts={products}
        onOpenCategories={onOpenCategories}
        onCancel={() => {
          setEditorOpen(false);
          setEditorProductId(null);
        }}
        onSaved={() => {
          setEditorOpen(false);
          setEditorProductId(null);
          onRefresh?.();
          void loadCatalog();
        }}
        onNotify={(msg, tone) => onNotify(msg, tone)}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101828]">Products Management</h1>
          <p className="text-xs text-[#667085]">
            {total} matching item(s) • Multi-image gallery (up to 250), variants, SEO, inventory & real analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D0D5DD] bg-white px-4 text-xs font-bold text-[#344054] hover:bg-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <div className="relative" ref={addMenuRef}>
            <div className="inline-flex items-center overflow-hidden rounded-full bg-[#2563FF] shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setEditorProductId(null);
                  setEditorOpen(true);
                }}
                className="flex h-10 items-center gap-1.5 pl-4 pr-3 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                <Plus className="h-4 w-4" /> Add Product
              </button>
              <button
                type="button"
                aria-label="More add product options"
                onClick={() => setAddMenuOpen((v) => !v)}
                className="flex h-10 items-center border-l border-white/25 px-2.5 text-white hover:bg-[#1D4ED8] transition-colors"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
            <AnimatePresence>
            {addMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: LUXURY_EASE }}
                className="absolute right-0 z-30 mt-2 w-60 rounded-2xl border border-[#E6ECF5] bg-white p-1.5 shadow-xl origin-top-right"
              >
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setEditorProductId(null);
                    setEditorOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#101828] hover:bg-[#F8FAFC]"
                >
                  <Plus className="h-4 w-4 text-[#2563FF]" />
                  <span>Add Product Manually</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setImporterTab('single');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#101828] hover:bg-[#EFF6FF]"
                >
                  <Link2 className="h-4 w-4 text-[#2563FF]" />
                  <span>Import From URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setImporterTab('bulk');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#101828] hover:bg-[#F8FAFC]"
                >
                  <Upload className="h-4 w-4 text-[#475569]" />
                  <span>Bulk URL / CSV Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setImporterTab('history');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#101828] hover:bg-[#F8FAFC]"
                >
                  <History className="h-4 w-4 text-[#475569]" />
                  <span>Import History</span>
                </button>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Real Recorded Analytics Strip */}
      {analytics && (
        <motion.div
          initial="hidden"
          animate="show"
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.045 } },
          }}
          className="grid grid-cols-2 gap-3 lg:grid-cols-5"
        >
          <motion.div
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="rounded-2xl border border-[#E6ECF5] bg-white p-4 transition-shadow hover:shadow-md"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Catalog Size</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#101828] tabular-nums">{analytics.totalProducts}</p>
            <p className="text-[11px] text-[#667085]">
              {analytics.publishedCount} live • {analytics.draftCount} draft
            </p>
          </motion.div>
          <motion.div
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="rounded-2xl border border-[#E6ECF5] bg-white p-4 transition-shadow hover:shadow-md"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Units Sold</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#101828] tabular-nums">{analytics.totalUnitsSold}</p>
            <p className="text-[11px] text-[#667085]">Non-cancelled orders</p>
          </motion.div>
          <motion.div
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="rounded-2xl border border-[#E6ECF5] bg-white p-4 transition-shadow hover:shadow-md"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Catalog Revenue</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-600 tabular-nums">
              {formatINR(analytics.totalRevenue)}
            </p>
            <p className="text-[11px] text-[#667085]">Recorded order totals</p>
          </motion.div>
          <motion.div
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="rounded-2xl border border-[#E6ECF5] bg-white p-4 transition-shadow hover:shadow-md"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Stock Alerts</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-600 tabular-nums">
              {analytics.lowStockCount + analytics.outOfStockCount}
            </p>
            <p className="text-[11px] text-[#667085]">
              {analytics.outOfStockCount} out • {analytics.lowStockCount} low
            </p>
          </motion.div>
          <motion.div
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="col-span-2 lg:col-span-1 rounded-2xl border border-[#E6ECF5] bg-white p-4 transition-shadow hover:shadow-md"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085] flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-[#2563FF]" /> Top Performer
            </p>
            <p className="mt-1 truncate text-sm font-bold text-[#101828]">
              {analytics.bestPerformers[0]?.name || 'No sales recorded yet'}
            </p>
            <p className="text-[11px] text-[#667085]">
              {analytics.bestPerformers[0]
                ? `${analytics.bestPerformers[0].unitsSold} sold • ${formatINR(analytics.bestPerformers[0].revenue)}`
                : `${analytics.totalViews} view(s) tracked`}
            </p>
          </motion.div>
        </motion.div>
      )}

      {/* Gender Segmented Switch */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Products', count: genderCounts.all },
            { id: 'men', label: 'MEN', count: genderCounts.men },
            { id: 'women', label: 'WOMEN', count: genderCounts.women },
            { id: 'unisex', label: 'UNISEX', count: genderCounts.unisex },
          ] as const
        ).map((tab) => {
          const active = genderFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setGenderFilter(tab.id);
                setPage(1);
              }}
              className={`relative inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-transparent text-white'
                  : 'border-[#E6ECF5] bg-white text-[#475569] hover:border-[#101828]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="admin-products-gender-pill"
                  transition={{ duration: 0.24, ease: LUXURY_EASE }}
                  className="pointer-events-none absolute inset-0 rounded-full bg-[#101828]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              <span className={`relative z-10 font-mono text-[10px] ${active ? 'text-white/75' : 'text-[#98A2B3]'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Multi-Filter Bar */}
      <div className="rounded-2xl border border-[#E6ECF5] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, SKU, barcode, tag, brand..."
              className="h-10 w-full rounded-full border border-[#D0D5DD] pl-10 pr-4 text-xs outline-none focus:border-[#2563FF]"
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value as 'all' | ProductGender);
              setPage(1);
            }}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium"
          >
            <option value="all">All Genders</option>
            <option value="men">Men</option>
            <option value="women">Women</option>
            <option value="unisex">Unisex</option>
          </select>
          <select
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={brandFilter}
            onChange={(e) => {
              setBrandFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium"
          >
            <option value="all">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Archived">Archived</option>
          </select>
          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium"
          >
            <option value="all">All Stock</option>
            <option value="in">In Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-10 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs font-semibold"
          >
            <option value="newest">Sort: Newest</option>
            <option value="popularity">Sort: Popularity / Sales</option>
            <option value="revenue">Sort: Revenue</option>
            <option value="price_asc">Sort: Price Low → High</option>
            <option value="price_desc">Sort: Price High → Low</option>
            <option value="stock_asc">Sort: Inventory Low → High</option>
            <option value="stock_desc">Sort: Inventory High → Low</option>
            <option value="name">Sort: Name A–Z</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      <AnimatePresence>
      {selectedIds.size > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.99 }}
          transition={{ duration: 0.2, ease: LUXURY_EASE }}
          className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs"
        >
          <span className="font-bold text-[#1D4ED8] mr-1">{selectedIds.size} selected</span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulkAction('publish')}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Publish
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulkAction('unpublish')}
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            Draft
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void runBulkAction('archive')}
            className="rounded-lg bg-slate-700 px-3 py-1.5 font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Archive
          </button>
          <div className="flex items-center gap-1">
            <select
              value={bulkCatId}
              onChange={(e) => setBulkCatId(e.target.value)}
              className="h-7 rounded-lg border border-[#BFDBFE] bg-white px-2 text-[11px]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkAction('set_category')}
              className="rounded-lg bg-white border border-[#BFDBFE] px-2.5 py-1 font-bold text-[#1D4ED8]"
            >
              Move
            </button>
          </div>
          <div className="flex items-center gap-1">
            <select
              value={bulkGender}
              onChange={(e) => setBulkGender(e.target.value as ProductGender)}
              className="h-7 rounded-lg border border-[#BFDBFE] bg-white px-2 text-[11px]"
            >
              <option value="men">Men</option>
              <option value="women">Women</option>
              <option value="unisex">Unisex</option>
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkAction('set_gender')}
              className="rounded-lg bg-white border border-[#BFDBFE] px-2.5 py-1 font-bold text-[#1D4ED8]"
            >
              Set Gender
            </button>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              max={90}
              value={bulkDiscount}
              onChange={(e) => setBulkDiscount(e.target.value)}
              className="h-7 w-14 rounded-lg border border-[#BFDBFE] bg-white px-2 text-[11px]"
            />
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkAction('set_discount')}
              className="rounded-lg bg-white border border-[#BFDBFE] px-2.5 py-1 font-bold text-[#1D4ED8]"
            >
              % Off
            </button>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              value={bulkStock}
              onChange={(e) => setBulkStock(e.target.value)}
              className="h-7 w-16 rounded-lg border border-[#BFDBFE] bg-white px-2 text-[11px]"
            />
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkAction('set_stock')}
              className="rounded-lg bg-white border border-[#BFDBFE] px-2.5 py-1 font-bold text-[#1D4ED8]"
            >
              Set Stock
            </button>
          </div>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => setBulkDeleteConfirm(true)}
            className="ml-auto rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            Delete
          </button>
          {bulkBusy && <Loader2 className="h-4 w-4 animate-spin text-[#2563FF]" />}
        </motion.div>
      )}
      </AnimatePresence>

      {/* Table */}
      <div className="overflow-x-auto rounded-3xl border border-[#E6ECF5] bg-white">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="border-b border-[#E6ECF5] bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelectedOnPage}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-[#D0D5DD]"
                />
              </th>
              <th className="px-3 py-3">Product</th>
              <th className="px-3 py-3">SKU</th>
              <th className="px-3 py-3">Gender</th>
              <th className="px-3 py-3">Category</th>
              <th className="px-3 py-3">Price / MRP</th>
              <th className="px-3 py-3">Stock</th>
              <th className="px-3 py-3">Media / Var</th>
              <th className="px-3 py-3">Sales</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7]">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td colSpan={11} className="px-4 py-4">
                    <div className="h-8 rounded-lg bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-14 text-center text-xs text-[#667085]">
                  <Package className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 font-semibold text-[#101828]">No products match your filters.</p>
                  <p className="mt-0.5">Clear filters or click &ldquo;+ Add Product&rdquo;.</p>
                </td>
              </tr>
            ) : (
              rows.map((p) => {
                const isLow = p.stock > 0 && p.stock <= p.lowStockThreshold;
                const isOut = p.stock === 0;
                return (
                  <tr
                    key={p.id}
                    className={`hover:bg-[#F8FAFC] transition ${selectedIds.has(p.id) ? 'bg-[#EFF6FF]/40' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p.id)}
                        onChange={() => toggleSelectOne(p.id)}
                        className="h-4 w-4 rounded border-[#D0D5DD]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#F2F4F7]">
                          <ProductArtwork
                            artworkKey={p.artworkKey as ArtworkKey | undefined}
                            src={p.image}
                            alt={p.name}
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 max-w-[230px]">
                          <p className="truncate font-bold text-[#101828]">{p.name}</p>
                          <p className="truncate text-[11px] text-[#667085]">
                            {p.brandName || p.subcategory}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-[#475569]">{p.sku}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          p.gender === 'men'
                            ? 'bg-slate-900 text-white'
                            : p.gender === 'women'
                              ? 'bg-[#F5EDE4] text-[#5C3D2E]'
                              : 'bg-slate-100 text-[#475569]'
                        }`}
                      >
                        {p.gender === 'men' ? 'Men' : p.gender === 'women' ? 'Women' : 'Unisex'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[#475569]">
                      {p.categoryName || catMap.get(p.categoryId)?.name || '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="font-bold text-[#101828]">{formatINR(p.price)}</span>
                      {p.mrp > p.price && (
                        <span className="ml-1.5 text-[11px] text-[#98A2B3] line-through">
                          {formatINR(p.mrp)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isOut
                            ? 'bg-rose-50 text-rose-700'
                            : isLow
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-[11px] text-[#475569]">
                      <span className="inline-flex items-center gap-1 mr-2">
                        <ImageIcon className="h-3 w-3 text-[#98A2B3]" /> {p.imageCount}
                      </span>
                      <span>{p.variantCount}v</span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-semibold text-[#101828]">{p.unitsSold} sold</p>
                      <p className="text-[10px] text-[#667085]">{formatINR(p.revenue)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.status === 'Published'
                            ? 'bg-emerald-50 text-emerald-700'
                            : p.status === 'Scheduled'
                              ? 'bg-blue-50 text-blue-700'
                              : p.status === 'Archived'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewProduct(p)}
                          title="Quick preview"
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F2F4F7]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditorProductId(p.id);
                            setEditorOpen(true);
                          }}
                          title="Edit product"
                          className="rounded-lg p-1.5 text-[#2563FF] hover:bg-[#EFF6FF]"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDuplicate(p)}
                          title="Duplicate"
                          className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F2F4F7]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        {p.status !== 'Published' ? (
                          <button
                            type="button"
                            onClick={() => void handleQuickArchiveToggle(p)}
                            title="Publish product live"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleQuickArchiveToggle(p)}
                            title="Archive / Unpublish"
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F2F4F7]"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          title="Delete"
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085]">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-lg border border-[#D0D5DD] bg-white px-2 py-1 text-xs font-semibold text-[#101828]"
          >
            <option value={12}>12</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span className="ml-2">
            Page {page} of {totalPages} ({total} total)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D0D5DD] bg-white disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Preview Modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                  {previewProduct.categoryName} • {previewProduct.sku}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#101828]">{previewProduct.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="rounded-full p-1.5 hover:bg-[#F2F4F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="aspect-square overflow-hidden rounded-2xl bg-[#F8FAFC]">
                <ProductArtwork
                  artworkKey={previewProduct.artworkKey as ArtworkKey | undefined}
                  src={previewProduct.image}
                  alt={previewProduct.name}
                  className="h-full w-full"
                />
              </div>
              <div className="space-y-2 text-xs">
                <p className="font-display text-2xl font-bold text-[#101828]">
                  {formatINR(previewProduct.price)}
                </p>
                <p className="text-[#667085]">MRP: {formatINR(previewProduct.mrp)}</p>
                <p className="text-[#667085]">Stock: {previewProduct.stock}</p>
                <p className="text-[#667085]">Images: {previewProduct.imageCount}</p>
                <p className="text-[#667085]">Variants: {previewProduct.variantCount}</p>
                <p className="text-[#667085]">
                  Sales: {previewProduct.unitsSold} units ({formatINR(previewProduct.revenue)})
                </p>
                <p className="text-[#667085]">Views tracked: {previewProduct.views}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {previewProduct.status !== 'Published' && (
                <button
                  type="button"
                  onClick={async () => {
                    const target = previewProduct;
                    setPreviewProduct(null);
                    await handleQuickArchiveToggle(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Publish Now
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const id = previewProduct.id;
                  setPreviewProduct(null);
                  setEditorProductId(id);
                  setEditorOpen(true);
                }}
                className="rounded-full bg-[#2563FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
              >
                Open Full Editor
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete product?"
        message={`Permanently delete "${deleteTarget?.name}" from the catalog? Past orders and invoices will keep the item name, price, and quantity intact.`}
        confirmLabel="Delete Product"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          try {
            await onDelete(target.id);
            onNotify(`Deleted "${target.name}" from database.`);
            await loadCatalog();
            onRefresh?.();
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
            await loadCatalog();
          }
        }}
      />
      <ConfirmModal
        open={bulkDeleteConfirm}
        title={`Delete ${selectedIds.size} selected products?`}
        message="This removes the selected products from the catalog. Past orders and invoices will keep the item name, price, and quantity intact."
        confirmLabel="Delete Selected"
        destructive
        onCancel={() => setBulkDeleteConfirm(false)}
        onConfirm={() => void runBulkAction('delete')}
      />
    </div>
  );
}
