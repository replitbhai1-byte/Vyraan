import { ChevronLeft, ChevronRight, SlidersHorizontal, Star, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { matchesGenderFilter } from '../../data/fashion';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { Brand, Category, Product, ProductGender, StorefrontRoute } from '../../types';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ProductCard } from './ProductCard';

interface ShopViewProps {
  categories: Category[];
  products: Product[];
  brands?: Brand[];
  wishlist: string[];
  compareIds?: string[];
  initialCategory?: string;
  initialSubcategory?: string;
  initialBrand?: string;
  initialQuery?: string;
  initialCollection?: string;
  initialGender?: ProductGender;
  onNavigate: (route: StorefrontRoute) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare?: (productId: string) => void;
  onQuickView?: (productId: string) => void;
}

type SortOption = 'featured' | 'popularity' | 'price-asc' | 'price-desc' | 'discount' | 'rating' | 'newest';
const PAGE_SIZE = 12;

export function ShopView({
  categories,
  products,
  brands = [],
  wishlist,
  compareIds = [],
  initialCategory,
  initialSubcategory,
  initialBrand,
  initialQuery,
  initialCollection,
  initialGender,
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onQuickView,
}: ShopViewProps) {
  const [selectedGender, setSelectedGender] = useState<'all' | ProductGender>(initialGender ?? 'all');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory ?? 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(
    initialSubcategory ?? 'all'
  );
  const [selectedBrand, setSelectedBrand] = useState<string>(initialBrand ?? 'all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [minDiscount, setMinDiscount] = useState<number>(0);
  const [minRating, setMinRating] = useState<number>(0);
  const [search, setSearch] = useState(initialQuery ?? '');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [minPrice, setMinPrice] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    setSelectedGender(initialGender ?? 'all');
    setSelectedCategory(initialCategory ?? 'all');
    setSelectedSubcategory(initialSubcategory ?? 'all');
    setSelectedBrand(initialBrand ?? 'all');
    setSearch(initialQuery ?? '');
  }, [initialGender, initialCategory, initialSubcategory, initialBrand, initialQuery, initialCollection]);

  const published = useMemo(() => products.filter((p) => p.status === 'Published'), [products]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === selectedCategory),
    [categories, selectedCategory]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const highestPrice = useMemo(() => {
    const m = Math.max(5000, ...published.map((p) => p.price));
    return Math.ceil(m / 1000) * 1000;
  }, [published]);

  useEffect(() => {
    setMaxPrice((prev) => (prev === 0 || prev < highestPrice && prev === 10000 ? highestPrice : prev));
  }, [highestPrice]);

  const effectiveMaxPrice = maxPrice > 0 ? maxPrice : highestPrice;

  const availableColors = useMemo(
    () =>
      Array.from(
        new Set(published.flatMap((p) => p.colors || []).map((c) => c.trim()).filter(Boolean))
      ).slice(0, 12),
    [published]
  );

  const availableSizes = useMemo(
    () =>
      Array.from(
        new Set(published.flatMap((p) => p.sizes || []).map((s) => s.trim()).filter(Boolean))
      ).slice(0, 12),
    [published]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = published.filter((p) => {
      if (initialCollection === 'featured' && !p.featured) return false;
      if (initialCollection === 'trending' && !p.trending) return false;
      if (initialCollection === 'bestsellers' && !p.bestSeller) return false;
      if (initialCollection === 'new' && !p.newArrival) return false;
      if (initialCollection === 'price-drop' || initialCollection === 'sale') {
        if (!p.priceDrop && !p.clearance && p.mrp <= p.price) return false;
      }
      if (initialCollection === 'clearance' && !p.clearance) return false;
      if (selectedGender !== 'all' && !matchesGenderFilter(p.gender, selectedGender)) {
        return false;
      }
      if (selectedCategory !== 'all' && activeCategoryObj && p.categoryId !== activeCategoryObj.id) {
        return false;
      }
      if (selectedSubcategory !== 'all' && p.subcategory.toLowerCase() !== selectedSubcategory.toLowerCase()) {
        return false;
      }
      if (selectedBrand !== 'all' && p.brandId !== selectedBrand && p.brandSlug !== selectedBrand) {
        return false;
      }
      if (selectedColor !== 'all' && !(p.colors || []).some((c) => c.toLowerCase() === selectedColor.toLowerCase())) {
        return false;
      }
      if (selectedSize !== 'all' && !(p.sizes || []).some((s) => s.toLowerCase() === selectedSize.toLowerCase())) {
        return false;
      }
      if (minDiscount > 0 && calcDiscountPercent(p.mrp, p.price) < minDiscount) {
        return false;
      }
      if (minRating > 0 && p.rating < minRating) return false;
      if (p.price < minPrice) return false;
      if (p.price > Math.max(effectiveMaxPrice, 100)) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.subcategory} ${p.sku} ${p.brandName || ''} ${p.material || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    switch (sortBy) {
      case 'popularity':
        list = [...list].sort((a, b) => (b.reviewCount + (b.bestSeller ? 100 : 0)) - (a.reviewCount + (a.bestSeller ? 100 : 0)));
        break;
      case 'price-asc':
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case 'discount':
        list = [...list].sort(
          (a, b) => calcDiscountPercent(b.mrp, b.price) - calcDiscountPercent(a.mrp, a.price)
        );
        break;
      case 'rating':
        list = [...list].sort((a, b) => b.rating - a.rating);
        break;
      case 'newest':
        list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      default:
        list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return list;
  }, [
    published,
    initialCollection,
    selectedGender,
    selectedCategory,
    activeCategoryObj,
    selectedSubcategory,
    selectedBrand,
    selectedColor,
    selectedSize,
    minDiscount,
    minRating,
    minPrice,
    effectiveMaxPrice,
    inStockOnly,
    search,
    sortBy,
  ]);

  useEffect(() => {
    setPage(1);
  }, [
    selectedGender,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedColor,
    selectedSize,
    minDiscount,
    minRating,
    minPrice,
    effectiveMaxPrice,
    inStockOnly,
    search,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const clearFilters = () => {
    setSelectedGender('all');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedColor('all');
    setSelectedSize('all');
    setMinDiscount(0);
    setMinRating(0);
    setSearch('');
    setMinPrice(0);
    setMaxPrice(highestPrice);
    setInStockOnly(false);
    setSortBy('featured');
    setPage(1);
    onNavigate({ view: 'shop' });
  };

  const genderPrefix =
    selectedGender === 'men'
      ? "Men's "
      : selectedGender === 'women'
        ? "Women's "
        : selectedGender === 'unisex'
          ? 'Unisex '
          : '';

  const pageTitle = activeCategoryObj
    ? `${genderPrefix}${activeCategoryObj.name}`
    : selectedGender !== 'all' && !initialCollection
      ? selectedGender === 'men'
        ? 'MEN'
        : selectedGender === 'women'
          ? 'WOMEN'
          : 'Unisex Collection'
      : initialCollection === 'featured'
        ? 'Featured Edit'
        : initialCollection === 'price-drop' || initialCollection === 'sale'
          ? 'Sale & Seasonal Offers'
          : initialCollection === 'clearance'
            ? 'Archive Sale'
            : initialCollection === 'new'
              ? 'New Arrivals'
              : initialCollection === 'trending'
                ? 'Trending Now'
                : initialCollection === 'bestsellers'
                  ? 'Best Sellers'
                  : 'All Collections';

  const FilterPanel = (
    <div className="space-y-6">
      <div>
        <label className="block text-xs font-semibold text-[#101828]">Search Catalog</label>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name, SKU, or keyword"
          className="mt-2 h-10 w-full rounded-lg border border-[#E6ECF5] bg-white px-3 text-sm text-[#101828] focus:border-[#101828] focus:outline-none"
        />
      </div>

      <div>
        <p className="text-xs font-semibold text-[#101828]">Style / Gender</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'men', label: 'Men' },
              { value: 'women', label: 'Women' },
              { value: 'unisex', label: 'Unisex' },
            ] as const
          ).map((g) => (
            <button
              key={g.value}
              type="button"
              onClick={() => setSelectedGender(g.value)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedGender === g.value
                  ? 'border-[#111315] bg-[#111315] text-white'
                  : 'border-stone-200 bg-white text-stone-600 hover:border-[#111315]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-[#101828]">Categories</p>
        <div className="mt-2.5 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSubcategory('all');
            }}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#101828] font-medium text-white'
                : 'text-[#667085] hover:bg-[#EEF3FA] hover:text-[#101828]'
            }`}
          >
            <span>All Departments</span>
            <span className="text-xs opacity-75 tabular-nums">{published.length}</span>
          </button>
          {categories.map((cat) => {
            const count = published.filter((p) => p.categoryId === cat.id).length;
            const active = selectedCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.slug);
                  setSelectedSubcategory('all');
                }}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? 'bg-[#101828] font-medium text-white'
                    : 'text-[#667085] hover:bg-[#EEF3FA] hover:text-[#101828]'
                }`}
              >
                <span className="truncate">{cat.name}</span>
                <span className="text-xs opacity-75 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#101828]">Subcategory</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubcategory('all')}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedSubcategory === 'all'
                  ? 'border-[#101828] bg-[#101828] text-white'
                  : 'border-[#E6ECF5] bg-white text-[#667085] hover:border-[#101828]'
              }`}
            >
              All
            </button>
            {activeCategoryObj.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubcategory(sub)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedSubcategory === sub
                    ? 'border-[#101828] bg-[#101828] text-white'
                    : 'border-[#E6ECF5] bg-white text-[#667085] hover:border-[#101828]'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#101828]">Price Range</span>
          <span className="font-mono-tabular text-slate-600">
            {formatINR(minPrice)} – {formatINR(effectiveMaxPrice)}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            max={effectiveMaxPrice}
            value={minPrice || ''}
            onChange={(e) => setMinPrice(Math.max(0, Number(e.target.value) || 0))}
            placeholder="Min ₹"
            className="h-8 rounded-lg border border-[#E6ECF5] bg-white px-2 text-xs text-[#101828]"
          />
          <input
            type="number"
            min={minPrice}
            max={highestPrice}
            value={effectiveMaxPrice}
            onChange={(e) => setMaxPrice(Math.max(0, Number(e.target.value) || highestPrice))}
            placeholder="Max ₹"
            className="h-8 rounded-lg border border-[#E6ECF5] bg-white px-2 text-xs text-[#101828]"
          />
        </div>
        <input
          type="range"
          min={500}
          max={highestPrice}
          step={100}
          value={Math.min(effectiveMaxPrice, highestPrice)}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="mt-3 w-full accent-[#2563FF]"
        />
      </div>

      {/* Brand Filter */}
      {brands.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#101828]">Brand</p>
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="mt-2 h-9 w-full rounded-lg border border-[#E6ECF5] bg-white px-2.5 text-xs font-medium text-[#101828]"
          >
            <option value="all">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Discount Filter */}
      <div>
        <p className="text-xs font-semibold text-[#101828]">Discount</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[0, 10, 20, 30, 40].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setMinDiscount(d)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                minDiscount === d
                  ? 'border-[#101828] bg-[#101828] text-white'
                  : 'border-[#E6ECF5] bg-white text-slate-600 hover:border-[#101828]'
              }`}
            >
              {d === 0 ? 'All' : `${d}%+`}
            </button>
          ))}
        </div>
      </div>

      {/* Size Filter */}
      {availableSizes.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#101828]">Size</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['all', ...availableSizes].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setSelectedSize(sz)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedSize === sz
                    ? 'border-[#101828] bg-[#101828] text-white'
                    : 'border-[#E6ECF5] bg-white text-slate-600 hover:border-[#101828]'
                }`}
              >
                {sz === 'all' ? 'All' : sz}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Color Filter */}
      {availableColors.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#101828]">Colour</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['all', ...availableColors].map((clr) => (
              <button
                key={clr}
                type="button"
                onClick={() => setSelectedColor(clr)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedColor === clr
                    ? 'border-[#101828] bg-[#101828] text-white'
                    : 'border-[#E6ECF5] bg-white text-slate-600 hover:border-[#101828]'
                }`}
              >
                {clr === 'all' ? 'All' : clr}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Rating Filter */}
      <div>
        <p className="text-xs font-semibold text-[#101828]">Customer Rating</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[0, 4, 4.5].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setMinRating(r)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                minRating === r
                  ? 'border-[#101828] bg-[#101828] text-white'
                  : 'border-[#E6ECF5] bg-white text-slate-600 hover:border-[#101828]'
              }`}
            >
              {r === 0 ? (
                'All'
              ) : (
                <>
                  {r}
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />+
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#101828]">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="h-4 w-4 rounded border-[#E6ECF5] accent-[#2563FF]"
        />
        In stock only
      </label>

      <button
        type="button"
        onClick={clearFilters}
        className="w-full rounded-lg border border-[#E6ECF5] bg-white py-2 text-xs font-semibold text-[#101828] transition-colors hover:bg-[#EEF3FA]"
      >
        Reset Filters
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10 lg:py-14 animate-vyraan-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-[#E6ECF5] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs text-[#667085]">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="hover:text-[#101828]"
            >
              Home
            </button>{' '}
            / <span className="text-[#101828]">{pageTitle}</span>
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-[#101828] sm:text-4xl">
            {pageTitle}
          </h1>
          <p className="mt-1 text-sm text-[#667085] tabular-nums">
            Showing {filtered.length} {filtered.length === 1 ? 'product' : 'products'}
            {search.trim() ? ` matching “${search.trim()}”` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#E6ECF5] bg-white px-4 text-xs font-semibold text-[#101828] lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>

          <label className="flex items-center gap-2 text-xs text-[#667085]">
            <span className="hidden sm:inline whitespace-nowrap">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="h-10 rounded-lg border border-[#E6ECF5] bg-white px-3 text-xs font-medium text-[#101828] focus:border-[#101828] focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="popularity">Popularity</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Biggest Discount</option>
              <option value="rating">Highest Rated</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </label>
        </div>
      </div>

      {/* Quick MEN / WOMEN / UNISEX Strip */}
      <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-stone-200 pb-4">
        {(
          [
            { value: 'all', label: 'All Styles' },
            { value: 'men', label: 'MEN' },
            { value: 'women', label: 'WOMEN' },
            { value: 'unisex', label: 'UNISEX' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setSelectedGender(tab.value)}
            className={`px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors border ${
              selectedGender === tab.value
                ? 'border-[#111315] bg-[#111315] text-white'
                : 'border-stone-200 bg-white text-stone-600 hover:border-[#111315] hover:text-[#111315]'
            }`}
          >
            {tab.label}
          </button>
        ))}
        {selectedSubcategory !== 'all' && (
          <button
            type="button"
            onClick={() => setSelectedSubcategory('all')}
            className="ml-2 inline-flex items-center gap-1 border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-medium text-[#111315]"
          >
            {selectedSubcategory} <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Layout Grid */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[248px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-xl border border-[#E6ECF5] bg-white p-5">
            {FilterPanel}
          </div>
        </aside>

        {/* Product Grid */}
        <div>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E6ECF5] bg-white px-6 py-16 text-center">
              <p className="font-display text-2xl font-semibold text-[#101828]">
                No matching products found
              </p>
              <p className="mt-2 max-w-sm text-sm text-[#667085]">
                Try clearing a filter, raising the maximum price, or searching a broader keyword.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 rounded-full bg-[#101828] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {paginated.map((prod, idx) => (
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
              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-3 text-xs font-semibold text-[#101828] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`h-9 min-w-[36px] rounded-lg border px-2 text-xs font-semibold ${
                        pNum === page
                          ? 'border-[#2563FF] bg-[#2563FF] text-white'
                          : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#2563FF]'
                      }`}
                    >
                      {pNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-3 text-xs font-semibold text-[#101828] disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {filtersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setFiltersOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="relative flex h-full w-80 max-w-[85vw] flex-col overflow-y-auto bg-[#F5F8FC] p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E6ECF5] pb-4 mb-5">
                <h2 className="text-base font-semibold text-[#101828]">Filter Products</h2>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  aria-label="Close filters"
                  className="rounded-lg p-1.5 text-[#667085] hover:bg-[#EEF3FA]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {FilterPanel}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="mt-6 w-full rounded-lg bg-[#101828] py-2.5 text-sm font-semibold text-white"
              >
                Show {filtered.length} Results
              </button>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
