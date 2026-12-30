import {
  Archive,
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
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, formatINR } from '../../data/seed';
import {
  api,
  type AdminCatalogAnalyticsDTO,
  type AdminCatalogProductDTO,
} from '../../services/api';
import { ArtworkKey, Brand, Category, Product } from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ProductArtwork } from '../ui/ProductArtwork';
import { ProductEditor } from './ProductEditor';
import { SmartProductImporter } from './SmartProductImporter';

const ARTWORK_OPTIONS: { key: ArtworkKey; label: string }[] = [
  { key: 'tote', label: 'Structured Tote' },
  { key: 'earbuds', label: 'Wireless Earbuds' },
  { key: 'overshirt', label: 'Overshirt' },
  { key: 'knitwear', label: 'Cotton Knitwear' },
  { key: 'belt', label: 'Leather Belt' },
  { key: 'magsafe-case', label: 'MagSafe Case' },
  { key: 'gan-charger', label: 'GaN Charger' },
  { key: 'usb-cable', label: 'USB-C Cable' },
  { key: 'carafe-set', label: 'Stoneware Carafe' },
  { key: 'brass-ladle', label: 'Brass Ladle Duo' },
  { key: 'glass-canister', label: 'Glass Canister' },
  { key: 'desk-lamp', label: 'Brass Desk Lamp' },
];

export function readImageAsDataUrl(file: File, onLoaded: (url: string) => void, onError: (msg: string) => void) {
  if (file.size > 1_800_000) {
    onError('Please upload an image smaller than 1.8 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') onLoaded(reader.result);
  };
  reader.onerror = () => onError('Unable to read image file.');
  reader.readAsDataURL(file);
}

/* ==================== PRODUCTS ADMIN ==================== */
export { AdminProducts } from "./AdminProductsView";

/* ==================== CATEGORIES ADMIN ==================== */
export function AdminCategories({
  categories,
  brands = [],
  products,
  onUpsert,
  onDelete,
  onRefresh,
  onNotify,
}: {
  categories: Category[];
  brands?: Brand[];
  products: Product[];
  onUpsert: (c: Category) => void;
  onDelete: (id: string) => void;
  onRefresh?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [subText, setSubText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandDesc, setBrandDesc] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);

  const handleAddBrand = async (e: FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    setSavingBrand(true);
    try {
      await api.adminSaveBrand({
        name: brandName.trim(),
        slug: brandName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
        description: brandDesc.trim(),
        active: true,
      });
      setBrandName('');
      setBrandDesc('');
      onRefresh?.();
      onNotify('Brand saved to database.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save brand.');
    } finally {
      setSavingBrand(false);
    }
  };

  const handleDeleteBrand = async (id: string) => {
    try {
      await api.adminDeleteBrand(id);
      onRefresh?.();
      onNotify('Brand removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove brand.');
    }
  };

  const openNew = () => {
    setEditing({
      id: `cat-${Date.now()}`,
      name: '',
      slug: '',
      description: '',
      image: ASSETS.catFashion,
      subcategories: [],
      featured: true,
    });
    setSubText('');
  };

  const openEdit = (cat: Category) => {
    setEditing({ ...cat });
    setSubText(cat.subcategories.join(', '));
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    const slug =
      editing.slug.trim() ||
      editing.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    onUpsert({
      ...editing,
      name: editing.name.trim(),
      slug,
      subcategories: subText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setEditing(null);
    onNotify('Category saved and updated on storefront.');
  };

  return (
    <div className="space-y-5 animate-vyraan-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Categories</h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Organize departments, subcategories, and showcase images.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#101828] hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" /> Add Category
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => {
          const count = products.filter((p) => p.categoryId === cat.id).length;
          return (
            <div
              key={cat.id}
              className="flex flex-col overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900"
            >
              <ProductArtwork
                src={cat.image}
                alt={cat.name}
                className="aspect-[16/9] w-full"
              />
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#101828] dark:text-zinc-100">{cat.name}</h3>
                    <p className="text-xs text-[#667085] dark:text-zinc-400 tabular-nums">
                      /{cat.slug} · {count} products
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="rounded-md p-1.5 text-[#667085] dark:text-zinc-400 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800"
                      aria-label={`Edit ${cat.name}`}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(cat)}
                      className="rounded-md p-1.5 text-[#667085] dark:text-zinc-400 hover:bg-[#FEF3F2] hover:text-[#B42318]"
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[#667085] dark:text-zinc-400 leading-relaxed">{cat.description}</p>
                {cat.subcategories.length > 0 && (
                  <p className="mt-3 pt-3 border-t border-[#E6ECF5] dark:border-zinc-800 text-[11px] text-[#667085] dark:text-zinc-400">
                    {cat.subcategories.join(' · ')}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-2xl animate-modal-pop text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101828] dark:text-zinc-100">
                {categories.some((c) => c.id === editing.id) ? 'Edit Category' : 'New Category'}
              </h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-[#667085] dark:text-zinc-400" />
              </button>
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Category Name *</label>
              <input
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Description</label>
              <textarea
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">
                Subcategories (comma separated)
              </label>
              <input
                value={subText}
                onChange={(e) => setSubText(e.target.value)}
                placeholder="Watches, Sunglasses, Wallets"
                className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
              />
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Image URL or Upload</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={editing.image}
                  onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                  className="h-9 flex-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 font-medium">
                  <Upload className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) readImageAsDataUrl(f, (url) => setEditing({ ...editing, image: url }), onNotify);
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E6ECF5] px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#101828] dark:bg-[#2563FF] dark:text-white px-5 py-2 font-semibold text-white"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete category?"
        message={`Delete "${deleteTarget?.name}"? Products assigned to this category will remain in your catalog until reassigned.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget.id);
            onNotify('Category deleted.');
          }
          setDeleteTarget(null);
        }}
      />

      {/* Brands Management */}
      <div className="space-y-4 pt-6 border-t border-[#E6ECF5] dark:border-zinc-800">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#101828] dark:text-zinc-100">
            Brands ({brands.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#667085] dark:text-zinc-400">
            Add or remove storefront brands used in catalog filters and product specs.
          </p>
        </div>

        <form
          onSubmit={handleAddBrand}
          className="grid grid-cols-1 gap-3 rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:grid-cols-3 text-xs"
        >
          <input
            required
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Brand name (e.g. Studio Loom)"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-[#101828] dark:text-zinc-100"
          />
          <input
            value={brandDesc}
            onChange={(e) => setBrandDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 text-[#101828] dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={savingBrand}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#2563FF] px-4 font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" /> {savingBrand ? 'Saving...' : 'Add Brand'}
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((b) => (
            <div
              key={b.id}
              className="flex items-start justify-between gap-2 rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#101828] dark:text-zinc-100 truncate">{b.name}</p>
                <p className="text-[11px] text-[#667085] dark:text-zinc-400">/{b.slug}</p>
                {b.description && (
                  <p className="mt-1 text-[#667085] dark:text-zinc-400 line-clamp-2">{b.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDeleteBrand(b.id)}
                aria-label={`Delete brand ${b.name}`}
                className="rounded p-1 text-[#667085] hover:bg-[#FEF3F2] hover:text-[#B42318]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== INVENTORY ADMIN ==================== */
export function AdminInventory({
  products,
  onUpdateStock,
  onNotify,
}: {
  products: Product[];
  onUpdateStock: (id: string, stock: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [lowOnly, setLowOnly] = useState(false);
  const list = useMemo(
    () => (lowOnly ? products.filter((p) => p.stock <= 10) : products),
    [products, lowOnly]
  );

  return (
    <div className="space-y-5 animate-vyraan-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Inventory</h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Adjust stock quantities directly to keep storefront availability accurate.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#101828] dark:text-zinc-100">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => setLowOnly(e.target.checked)}
            className="h-4 w-4 accent-[#101828]"
          />
          Show low stock only (≤10)
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6ECF5] dark:border-zinc-800 dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 text-[#667085] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 text-right font-medium">Unit Price</th>
                <th className="px-4 py-3 font-medium">Availability</th>
                <th className="px-4 py-3 text-right font-medium">Stock Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
              {list.map((p) => (
                <tr key={p.id} className="hover:bg-[#F5F8FC] dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-mono-tabular text-[#667085] dark:text-zinc-400">{p.sku}</td>
                  <td className="px-4 py-3 font-medium text-[#101828] dark:text-zinc-100">{p.name}</td>
                  <td className="px-4 py-3 text-right font-mono-tabular">{formatINR(p.price)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        p.stock === 0
                          ? 'text-[#B42318] font-medium'
                          : p.stock <= 10
                          ? 'text-[#2563FF] font-medium'
                          : 'text-[#15803D]'
                      }
                    >
                      {p.stock === 0 ? 'Out of stock' : p.stock <= 10 ? 'Low stock' : 'Healthy'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateStock(p.id, p.stock - 1)}
                        className="h-7 w-7 rounded border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={p.stock}
                        onChange={(e) => {
                          onUpdateStock(p.id, Number(e.target.value));
                        }}
                        onBlur={() => onNotify(`Stock updated for ${p.sku}.`)}
                        className="h-7 w-16 rounded border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 text-center font-mono-tabular"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateStock(p.id, p.stock + 5)}
                        className="h-7 rounded border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800"
                      >
                        +5
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
