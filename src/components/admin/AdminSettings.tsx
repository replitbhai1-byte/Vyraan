import { ArrowDown, ArrowUp, Download, Plus, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FASHION_IMAGES } from '../../data/fashion';
import { ASSETS } from '../../data/seed';
import { api, type IntegrationFlags } from '../../services/api';
import {
  Banner,
  BrandSettings,
  Category,
  HomepageSettings,
  WebsiteSettings,
} from '../../types';
import { BrandEmblem } from '../ui/BrandLogo';
import { ConfirmModal } from '../ui/ConfirmModal';
import { ProductArtwork } from '../ui/ProductArtwork';
import { readImageAsDataUrl } from './AdminCatalog';

const DEFAULT_SECTION_ORDER = [
  'categories',
  'catalogTabs',
  'offers',
  'whyVyraan',
  'newsletter',
];

const SECTION_LABELS: Record<string, { title: string; desc: string }> = {
  categories: { title: 'Shop by Category', desc: 'Men, Women, Clothing & Accessories cards' },
  catalogTabs: { title: 'Trending / Best Sellers / New Arrivals', desc: 'Tabbed product showcase' },
  offers: { title: 'Special Offers & Split Banners', desc: 'Sale products and promo banners' },
  whyVyraan: { title: 'Why Shop With VYRAAN', desc: 'Trust and delivery highlights' },
  newsletter: { title: 'Newsletter Signup', desc: 'Email capture strip at the bottom' },
};

/* ==================== HOMEPAGE EDITOR ==================== */
export function AdminHomepageEditor({
  homepage,
  onUpdate,
  onNotify,
}: {
  homepage: HomepageSettings;
  onUpdate: (patch: Partial<HomepageSettings>) => void | Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [form, setForm] = useState<HomepageSettings>(homepage);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(homepage);
  }, [homepage]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onUpdate(form);
      onNotify('Homepage saved to PostgreSQL and synced across all devices.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save homepage settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 animate-vyraan-in max-w-3xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Homepage Editor</h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Customize hero copy, announcement bar, banner image, and visible homepage sections.
          </p>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#101828] dark:bg-[#2563FF] px-5 py-2.5 text-xs font-semibold text-white dark:text-[#101828] hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          Save Changes
        </button>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 text-xs">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">Announcement & Hero Content</h2>
        <div>
          <label className="block font-medium text-[#667085] dark:text-zinc-400">Promotional Announcement Bar</label>
          <input
            value={form.announcementText}
            onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
            className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Hero Eyebrow</label>
            <input
              value={form.heroEyebrow}
              onChange={(e) => setForm({ ...form, heroEyebrow: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Primary CTA Button Text</label>
            <input
              value={form.heroCtaLabel}
              onChange={(e) => setForm({ ...form, heroCtaLabel: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block font-medium text-[#667085] dark:text-zinc-400">Hero Heading</label>
          <input
            value={form.heroHeading}
            onChange={(e) => setForm({ ...form, heroHeading: e.target.value })}
            className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
          />
        </div>
        <div>
          <label className="block font-medium text-[#667085] dark:text-zinc-400">Hero Subheading</label>
          <textarea
            rows={2}
            value={form.heroSubheading}
            onChange={(e) => setForm({ ...form, heroSubheading: e.target.value })}
            className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-3 text-sm"
          />
        </div>
        <div>
          <label className="block font-medium text-[#667085] dark:text-zinc-400">Hero Banner Image</label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
            <img
              src={form.heroImage}
              alt="Hero preview"
              className="h-24 w-40 rounded-lg border border-[#E6ECF5] object-cover shrink-0"
            />
            <div className="flex-1 space-y-2">
              <input
                value={form.heroImage}
                onChange={(e) => setForm({ ...form, heroImage: e.target.value })}
                className="h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
              />
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 font-medium">
                  <Upload className="h-3.5 w-3.5" /> Upload Banner
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) readImageAsDataUrl(f, (url) => setForm({ ...form, heroImage: url }), onNotify);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, heroImage: ASSETS.hero })}
                  className="rounded-lg border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-[#667085] dark:text-zinc-400 hover:text-[#101828] dark:text-zinc-100"
                >
                  Restore Default Hero
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">Visible Homepage Sections</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          {(
            [
              { key: 'showAnnouncement', label: 'Top Announcement Bar' },
              { key: 'showCategories', label: 'Shop by Category Grid' },
              { key: 'showTrending', label: 'Trending Products Tab' },
              { key: 'showBestSellers', label: 'Best Sellers Tab' },
              { key: 'showNewArrivals', label: 'New Arrivals Tab' },
              { key: 'showOffers', label: 'Special Offers Split Banner' },
              { key: 'showFeaturedCollections', label: 'Featured Picks Row' },
              { key: 'showWhyVyraan', label: 'Why Shop With VYRAAN' },
              { key: 'showNewsletter', label: 'Newsletter Signup Section' },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-4 py-3 text-xs font-medium text-[#101828] dark:text-zinc-100"
            >
              <span>{toggle.label}</span>
              <input
                type="checkbox"
                checked={form[toggle.key]}
                onChange={(e) => setForm({ ...form, [toggle.key]: e.target.checked })}
                className="h-4 w-4 accent-[#101828]"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">Homepage Section Order</h2>
            <p className="mt-0.5 text-xs text-[#667085] dark:text-zinc-400">
              Use the up/down arrows to change the order sections appear on your homepage, then click Save Changes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setForm({ ...form, sectionOrder: [...DEFAULT_SECTION_ORDER] })}
            className="text-[11px] font-semibold text-[#2563FF] hover:underline"
          >
            Reset Order
          </button>
        </div>
        <div className="space-y-2">
          {(form.sectionOrder && form.sectionOrder.length > 0 ? form.sectionOrder : DEFAULT_SECTION_ORDER).map(
            (sectionId, idx, list) => {
              const meta = SECTION_LABELS[sectionId] || { title: sectionId, desc: '' };
              const move = (delta: number) => {
                const next = [...list];
                const targetIdx = idx + delta;
                if (targetIdx < 0 || targetIdx >= next.length) return;
                const [item] = next.splice(idx, 1);
                next.splice(targetIdx, 0, item!);
                setForm({ ...form, sectionOrder: next });
              };
              return (
                <div
                  key={sectionId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#101828] dark:text-zinc-100">
                      {idx + 1}. {meta.title}
                    </p>
                    {meta.desc && (
                      <p className="text-[11px] text-[#667085] dark:text-zinc-400">{meta.desc}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(-1)}
                      aria-label={`Move ${meta.title} up`}
                      className="rounded-md border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1.5 text-[#101828] dark:text-zinc-100 disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === list.length - 1}
                      onClick={() => move(1)}
                      aria-label={`Move ${meta.title} down`}
                      className="rounded-md border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1.5 text-[#101828] dark:text-zinc-100 disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>
    </form>
  );
}

/* ==================== BANNERS ADMIN ==================== */
export function AdminBanners({
  banners,
  categories,
  onUpsert,
  onDelete,
  onNotify,
}: {
  banners: Banner[];
  categories: Category[];
  onUpsert: (b: Banner) => void;
  onDelete: (id: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [target, setTarget] = useState('all');
  const [image, setImage] = useState<string>(FASHION_IMAGES.clothingEdit);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onUpsert({
      id: `bnr-${Date.now()}`,
      title: title.trim(),
      subtitle: subtitle.trim(),
      ctaLabel: 'Explore Now',
      targetCategory: target,
      image,
      active: true,
      placement: 'Offer Split',
    });
    setTitle('');
    setSubtitle('');
    onNotify('Promotional banner saved.');
  };

  return (
    <div className="space-y-6 animate-vyraan-in">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Banners</h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Manage promotional banners displayed across the storefront homepage.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 text-xs"
      >
        <p className="font-semibold text-[#101828] dark:text-zinc-100">Add Promotional Banner</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Banner headline"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
          />
          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Short description"
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
          />
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-9 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
          >
            <option value="all">Link to: All Products</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                Link to: {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#101828] dark:bg-[#2563FF] font-semibold text-white dark:text-[#101828]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Banner
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={image}
            onChange={(e) => setImage(e.target.value)}
            placeholder="Image URL"
            className="h-8 flex-1 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
          />
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6ECF5] px-3 py-1.5 font-medium">
            <Upload className="h-3.5 w-3.5" /> Upload
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readImageAsDataUrl(f, setImage, onNotify);
              }}
            />
          </label>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {banners.map((bnr) => (
          <div
            key={bnr.id}
            className="overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900"
          >
            <ProductArtwork src={bnr.image} alt={bnr.title} className="aspect-[16/8] w-full" />
            <div className="p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-[#2563FF]">{bnr.placement}</p>
                <h3 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">{bnr.title}</h3>
                <p className="mt-1 text-xs text-[#667085] dark:text-zinc-400">{bnr.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => onUpsert({ ...bnr, active: !bnr.active })}
                  className={`font-semibold ${bnr.active ? 'text-[#15803D]' : 'text-[#667085]'}`}
                >
                  {bnr.active ? 'Active' : 'Hidden'}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(bnr.id)}
                  className="rounded p-1 text-[#667085] hover:text-[#B42318]"
                  aria-label="Delete banner"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== BRAND SETTINGS ==================== */
export function AdminBrandSettings({
  brand,
  onUpdate,
  onNotify,
}: {
  brand: BrandSettings;
  onUpdate: (patch: Partial<BrandSettings>) => void | Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [form, setForm] = useState<BrandSettings>(brand);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(brand);
  }, [brand]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const changes = Object.fromEntries(
        (Object.keys(form) as (keyof BrandSettings)[])
          .filter((key) => form[key] !== brand[key])
          .map((key) => [key, form[key]])
      ) as Partial<BrandSettings>;
      await onUpdate(changes);
      onNotify('Brand settings saved to PostgreSQL and synced across all devices.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save brand settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 animate-vyraan-in max-w-3xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">Brand Settings</h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Edit your brand wordmark, uploaded logo, favicon, tagline, contact details, and social links.
          </p>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[#101828] dark:bg-[#2563FF] px-5 py-2.5 text-xs font-semibold text-white dark:text-[#101828] hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          Save Brand
        </button>
      </div>

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Brand Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Tagline</label>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-4 space-y-2.5">
            <label className="block font-medium text-[#101828] dark:text-zinc-100">Website Logo (Header, Footer & Login)</label>
            <p className="text-[11px] text-[#667085] dark:text-zinc-400">
              Currently showing your official crowned golden VYRAAN emblem unless you upload a custom override.
            </p>
            <div className="flex items-center gap-2">
              <div className="flex h-12 flex-1 items-center justify-center rounded-lg border border-[#E6ECF5] bg-white px-3">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo light preview" className="h-9 object-contain" />
                ) : (
                  <BrandEmblem alt="VYRAAN gold emblem preview" className="h-9 w-auto" />
                )}
              </div>
              <div className="flex h-12 flex-1 items-center justify-center rounded-lg border border-white/10 bg-[#0B1221] px-3">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo dark preview" className="h-9 object-contain" />
                ) : (
                  <BrandEmblem alt="VYRAAN gold emblem dark preview" className="h-9 w-auto" />
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 font-medium">
                <Upload className="h-3.5 w-3.5" /> Change Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readImageAsDataUrl(f, (url) => setForm({ ...form, logoUrl: url }), onNotify);
                  }}
                />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: '' })}
                  className="text-[#B42318] font-medium"
                >
                  Restore Gold Emblem
                </button>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-4 space-y-2.5">
            <label className="block font-medium text-[#101828] dark:text-zinc-100">Browser Tab Icon (Favicon)</label>
            <p className="text-[11px] text-[#667085] dark:text-zinc-400">
              Defaults to your crowned golden VYRAAN emblem icon. Updates immediately after saving.
            </p>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#E6ECF5] bg-[#0B1221]">
                <img
                  src={form.faviconUrl || '/assets/favicon-64.png'}
                  alt="Browser tab icon preview"
                  className="h-7 w-7 object-contain"
                />
              </div>
              <span className="text-[11px] text-[#667085] dark:text-zinc-400">
                {form.faviconUrl ? 'Custom icon active' : 'Official gold emblem icon active'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 font-medium">
                <Upload className="h-3.5 w-3.5" /> Change Favicon
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readImageAsDataUrl(f, (url) => setForm({ ...form, faviconUrl: url }), onNotify);
                  }}
                />
              </label>
              {form.faviconUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, faviconUrl: '' })}
                  className="text-[#B42318] font-medium"
                >
                  Restore Gold Icon
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Contact Email</label>
            <input
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Contact Phone</label>
            <input
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Business Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Instagram URL</label>
            <input
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Facebook URL</label>
            <input
              value={form.facebook}
              onChange={(e) => setForm({ ...form, facebook: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">X / Twitter URL</label>
            <input
              value={form.twitter}
              onChange={(e) => setForm({ ...form, twitter: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">YouTube URL</label>
            <input
              value={form.youtube}
              onChange={(e) => setForm({ ...form, youtube: e.target.value })}
              className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
        </div>
      </div>
    </form>
  );
}

/* ==================== WEBSITE SETTINGS ==================== */
export function AdminWebsiteSettings({
  website,
  integrations,
  onUpdate,
  onExportBackup,
  onResetDemoData,
  onRefresh,
  onNotify,
}: {
  website: WebsiteSettings;
  integrations?: IntegrationFlags;
  onUpdate: (patch: Partial<WebsiteSettings>) => void | Promise<void>;
  onExportBackup: () => void;
  onResetDemoData: () => void;
  onRefresh?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const [form, setForm] = useState<WebsiteSettings>(website);
  const [saving, setSaving] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetCountdown, setResetCountdown] = useState(5);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetScopes, setResetScopes] = useState({
    orders: true,
    catalog: true,
    banners: true,
    suppliers: true,
    coupons: true,
    support: true,
    notificationsAndLogs: true,
    imports: true,
    auditLogs: true,
    resetDashboardFilters: true,
  });

  useEffect(() => {
    setForm(website);
  }, [website]);

  useEffect(() => {
    if (!resetOpen) return;
    setResetCountdown(5);
    const timer = window.setInterval(() => {
      setResetCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetOpen]);

  useEffect(() => {
    if (!resetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !resetBusy) {
        setResetOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetOpen, resetBusy]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onUpdate({
        ...form,
        freeShippingThreshold: Math.max(0, Number(form.freeShippingThreshold)),
        flatShippingFee: Math.max(0, Number(form.flatShippingFee)),
      });
      onNotify('All website settings saved to PostgreSQL and synced across all devices.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save website settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-vyraan-in max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#101828] dark:text-zinc-100">
          Website Settings (A–Z Control)
        </h1>
        <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
          Control shipping, checkout, footer copyright, Ask AI assistant, mobile navigation, widgets, and global notices.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-6 text-xs"
      >
        {/* Checkout & Shipping */}
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Checkout, Shipping &amp; Tax
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">
                Free Shipping Threshold (INR)
              </label>
              <input
                type="number"
                min={0}
                value={form.freeShippingThreshold}
                onChange={(e) =>
                  setForm({ ...form, freeShippingThreshold: Number(e.target.value) })
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Flat Shipping Fee (INR)</label>
              <input
                type="number"
                min={0}
                value={form.flatShippingFee}
                onChange={(e) => setForm({ ...form, flatShippingFee: Number(e.target.value) })}
                className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Checkout Tax Note</label>
            <input
              value={form.gstNote}
              onChange={(e) => setForm({ ...form, gstNote: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#101828] dark:text-zinc-100">
            <input
              type="checkbox"
              checked={form.enableCOD}
              onChange={(e) => setForm({ ...form, enableCOD: e.target.checked })}
              className="h-4 w-4 accent-[#101828]"
            />
            Enable Cash on Delivery (COD) at checkout
          </label>
        </div>

        {/* Footer & Copyright Control */}
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Footer &amp; Copyright Control
          </h2>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">
              Copyright Text
            </label>
            <input
              value={form.footerCopyright ?? '© 2027 VYRAAN. All rights reserved.'}
              onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })}
              placeholder="© 2027 VYRAAN. All rights reserved."
              className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">
              Footer Brand Description
            </label>
            <textarea
              rows={2}
              value={form.footerDescription ?? ''}
              onChange={(e) => setForm({ ...form, footerDescription: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-3"
            />
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">
              Footer Payment Line
            </label>
            <input
              value={form.footerPaymentNote ?? ''}
              onChange={(e) => setForm({ ...form, footerPaymentNote: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          </div>
        </div>

        {/* Ask AI Assistant Control */}
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
              Ask AI Shopping Assistant
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#101828] dark:text-zinc-100">
              <input
                type="checkbox"
                checked={form.askAiEnabled !== false}
                onChange={(e) => setForm({ ...form, askAiEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2563FF]"
              />
              Enabled
            </label>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Assistant Title</label>
              <input
                value={form.askAiTitle ?? 'Ask VYRAAN AI'}
                onChange={(e) => setForm({ ...form, askAiTitle: e.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
              />
            </div>
            <div>
              <label className="block font-medium text-[#667085] dark:text-zinc-400">Input Placeholder</label>
              <input
                value={form.askAiPlaceholder ?? 'Ask in English or Hinglish...'}
                onChange={(e) => setForm({ ...form, askAiPlaceholder: e.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">Welcome Greeting</label>
            <textarea
              rows={2}
              value={form.askAiGreeting ?? ''}
              onChange={(e) => setForm({ ...form, askAiGreeting: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 p-3"
            />
          </div>
        </div>

        {/* Mobile & Global Notice Control */}
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
            Mobile Navigation, Widgets &amp; Notice Bar
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-4 py-3 font-medium text-[#101828] dark:text-zinc-100">
              <span>Mobile Bottom Navigation</span>
              <input
                type="checkbox"
                checked={form.mobileBottomNavEnabled !== false}
                onChange={(e) => setForm({ ...form, mobileBottomNavEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2563FF]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-4 py-3 font-medium text-[#101828] dark:text-zinc-100">
              <span>Floating Support Button</span>
              <input
                type="checkbox"
                checked={form.supportWidgetEnabled !== false}
                onChange={(e) => setForm({ ...form, supportWidgetEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#2563FF]"
              />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#101828] dark:text-zinc-100">
            <input
              type="checkbox"
              checked={Boolean(form.maintenanceMode)}
              onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
              className="h-4 w-4 accent-[#2563FF]"
            />
            Show Global Storefront Notice Banner
          </label>
          {form.maintenanceMode && (
            <input
              value={form.maintenanceMessage ?? ''}
              onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
              placeholder="e.g., Festive dispatch schedule: Orders ship within 24 hours."
              className="h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
            />
          )}
        </div>

        {/* Non-Destructive Dashboard Reporting Configuration */}
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5 p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
              Super Admin Dashboard Display &amp; Reporting (Non-Destructive)
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-[#667085] dark:text-zinc-400">
              Control what appears on your Dashboard Overview, Reports, and Platform Fee summary cards{' '}
              <strong>without deleting any orders, payments, products, customers, or inventory</strong>.
            </p>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-white dark:bg-zinc-900 px-4 py-3 font-medium text-[#101828] dark:text-zinc-100">
            <span>Display all Dashboard KPIs &amp; financial totals as 0</span>
            <input
              type="checkbox"
              checked={Boolean(form.dashboardDisplayZero)}
              onChange={(e) => setForm({ ...form, dashboardDisplayZero: e.target.checked })}
              className="h-4 w-4 accent-amber-600"
            />
          </label>
          <div>
            <label className="block font-medium text-[#667085] dark:text-zinc-400">
              Fresh Reporting Start Date (optional — ignores earlier orders on dashboard only)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={form.dashboardReportingStartAt ? String(form.dashboardReportingStartAt).slice(0, 10) : ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dashboardReportingStartAt: e.target.value ? `${e.target.value}T00:00:00.000Z` : null,
                  })
                }
                className="h-10 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 text-[#101828] dark:text-zinc-100"
              />
              {form.dashboardReportingStartAt && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, dashboardReportingStartAt: null })}
                  className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-semibold text-[#667085] hover:text-[#101828]"
                >
                  Clear Date
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            className="w-full sm:w-auto rounded-lg bg-[#101828] dark:bg-[#2563FF] px-6 py-3 text-xs font-bold text-white hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8]"
          >
            Save All Website Settings
          </button>
        </div>
      </form>

      {/* Server Integration Status */}
      {integrations && (
        <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#2563FF]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
              Connected Integrations
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { label: 'Google OAuth (Firebase)', ok: integrations.googleAuthEnabled, badge: integrations.googleAuthEnabled ? 'Active' : 'Pending Env Key' },
              {
                label: 'Direct UPI QR Payments',
                ok: Boolean(integrations.upiEnabled),
                badge: integrations.upiEnabled
                  ? 'Active'
                  : integrations.upiConfigured
                    ? 'Disabled'
                    : 'Pending UPI ID',
              },
              {
                label: 'UPI Verification Mode',
                ok: integrations.upiVerificationMode === 'provider_api',
                badge:
                  integrations.upiVerificationMode === 'provider_api'
                    ? 'Provider API'
                    : 'Manual Admin Verification',
              },
              { label: 'Shiprocket Dispatch', ok: integrations.shiprocketConfigured, badge: integrations.shiprocketConfigured ? 'Configured' : 'Pending Env Key' },
              { label: 'SMS OTP (MSG91)', ok: integrations.smsOtpConfigured, badge: integrations.smsOtpConfigured ? 'Configured' : 'Pending Env Key' },
              { label: 'Email OTP (Resend)', ok: integrations.emailOtpConfigured, badge: integrations.emailOtpConfigured ? 'Configured' : 'Pending Env Key' },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-lg border border-[#E6ECF5] dark:border-zinc-800 px-3 py-2.5"
              >
                <span className="font-medium text-[#101828] dark:text-zinc-200">{item.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.ok
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                  }`}
                >
                  {item.badge}
                </span>
              </div>
            ))}
          </div>

          <p className="rounded-lg border border-[#DCE7FB] bg-[#F5F8FC] dark:bg-zinc-800/60 dark:border-zinc-700 p-3 text-[11px] leading-relaxed text-[#475569] dark:text-zinc-300">
            <strong>Direct UPI QR Payments:</strong> Open <strong>UPI Payment Settings</strong> in the left sidebar to configure your Merchant UPI ID and preview live QR codes, and open <strong>Direct UPI Transactions</strong> to verify bank receipts before confirming orders.
          </p>
        </div>
      )}

      <div className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">Data Exports &amp; Sync</h2>
        <p className="text-xs leading-relaxed text-[#667085] dark:text-zinc-400">
          All products, categories, orders, customers, and settings are persisted in PostgreSQL.
          Download your latest orders CSV or reload live data from the database.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              onExportBackup();
              onNotify('Orders CSV export started.');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2 text-xs font-semibold text-[#101828] dark:text-zinc-100 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" /> Export Orders CSV
          </button>
          <button
            type="button"
            onClick={() => setConfirmRefresh(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6ECF5] dark:border-zinc-700 px-4 py-2 text-xs font-semibold text-[#101828] dark:text-zinc-100 hover:border-[#2563FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reload Live Data
          </button>
        </div>
      </div>

      {/* Full Admin Panel Reset / Clean Slate (Placed at bottom of Website Settings) */}
      <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/5 p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
            Admin Panel Full Reset &amp; Clean Slate
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-rose-800/80 dark:text-rose-300/80">
            Completely reset the Admin Panel to a fresh state — permanently deleting selected orders,{' '}
            <strong>products, inventory, categories, brands, reviews</strong>, banners, suppliers, coupons,
            tickets, imports, and logs from PostgreSQL. Your{' '}
            <strong>Super Admin login, customer accounts, Direct UPI ID, Brand settings, and Website settings</strong>{' '}
            are always preserved so you never lose access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() =>
              setResetScopes({
                orders: true,
                catalog: true,
                banners: true,
                suppliers: true,
                coupons: true,
                support: true,
                notificationsAndLogs: true,
                imports: true,
                auditLogs: true,
                resetDashboardFilters: true,
              })
            }
            className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-zinc-900 px-3 py-1 font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-50"
          >
            Select All (Full Reset)
          </button>
          <button
            type="button"
            onClick={() =>
              setResetScopes({
                orders: false,
                catalog: false,
                banners: false,
                suppliers: false,
                coupons: false,
                support: false,
                notificationsAndLogs: false,
                imports: false,
                auditLogs: false,
                resetDashboardFilters: true,
              })
            }
            className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1 font-semibold text-[#475467] dark:text-zinc-300 hover:bg-[#F5F8FC]"
          >
            Clear Selection
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-[#101828] dark:text-zinc-200">
          {[
            ['orders', 'Orders, Order Items, UPI & Reward Logs'],
            ['catalog', 'Products, Inventory, Categories, Brands & Reviews'],
            ['banners', 'Homepage Banners'],
            ['suppliers', 'Suppliers List'],
            ['coupons', 'Coupons & Promo Codes'],
            ['support', 'Support Tickets & Complaints'],
            ['notificationsAndLogs', 'Notifications, Search Logs & Stale Stats'],
            ['imports', 'Product Import History, Images & Errors'],
            ['auditLogs', 'Previous Admin Audit Logs'],
            ['resetDashboardFilters', 'Reset Dashboard Zero/Date Filters to Live'],
          ].map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-rose-200/70 dark:border-rose-500/20 bg-white dark:bg-zinc-900 px-3 py-2"
            >
              <input
                type="checkbox"
                checked={resetScopes[key as keyof typeof resetScopes]}
                onChange={(e) =>
                  setResetScopes((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                className="h-3.5 w-3.5 accent-rose-600"
              />
              <span className={key === 'catalog' || key === 'orders' ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}>
                {label}
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!Object.values(resetScopes).some(Boolean)}
            onClick={() => {
              setResetConfirmText('');
              setResetError(null);
              setResetCountdown(5);
              setResetOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" /> Reset Admin Panel &amp; Clear Data
          </button>
        </div>
      </div>

      {resetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => !resetBusy && setResetOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-300">
                Confirm Full Admin Panel Reset
              </h3>
              <p className="text-xs leading-relaxed text-[#667085] dark:text-zinc-400">
                This will permanently delete every selected section from PostgreSQL (including products,
                inventory, orders, and logs if checked). Super Admin login, customer accounts, Direct UPI ID,
                Brand settings, and Website settings will <strong>NOT</strong> be deleted.
              </p>

              <div className="rounded-xl border border-rose-200 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-500/10 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-rose-900 dark:text-rose-100">
                  <span>Safety countdown before confirming</span>
                  <span className="font-mono text-sm font-bold">
                    {resetCountdown > 0 ? `${resetCountdown}s` : 'Ready'}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-200/70 dark:bg-rose-900/40">
                  <div
                    className="h-full rounded-full bg-rose-600 transition-all duration-1000 ease-linear"
                    style={{ width: `${((5 - resetCountdown) / 5) * 100}%` }}
                  />
                </div>
              </div>

              {resetError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 dark:border-red-500/40 dark:bg-red-500/10 px-3 py-2 text-xs text-red-800 dark:text-red-200"
                >
                  {resetError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-panel-reset-input"
                  className="block text-xs font-semibold text-[#101828] dark:text-zinc-100"
                >
                  Type <strong className="font-mono text-rose-700 dark:text-rose-300">RESET</strong> to confirm:
                </label>
                <input
                  id="admin-panel-reset-input"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="Type RESET"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 px-3 font-mono text-sm text-[#101828] dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={resetBusy}
                  onClick={() => setResetOpen(false)}
                  className="rounded-lg border border-[#E6ECF5] dark:border-zinc-700 px-4 py-2 text-xs font-semibold text-[#101828] dark:text-zinc-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    resetBusy ||
                    resetCountdown > 0 ||
                    resetConfirmText.trim().toUpperCase() !== 'RESET'
                  }
                  onClick={async () => {
                    setResetBusy(true);
                    setResetError(null);
                    try {
                      await api.adminCleanSlate({ confirm: 'RESET', ...resetScopes });
                      setResetOpen(false);
                      setResetConfirmText('');
                      onRefresh?.();
                      onNotify('Admin Panel reset completed in PostgreSQL.', 'success');
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Admin Panel reset failed.';
                      setResetError(msg);
                      onNotify(msg, 'error');
                    } finally {
                      setResetBusy(false);
                    }
                  }}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {resetBusy
                    ? 'Resetting...'
                    : resetCountdown > 0
                      ? `Wait ${resetCountdown}s...`
                      : 'Confirm & Reset All'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={confirmRefresh}
        title="Reload live database data?"
        message="Refresh products, categories, orders, and storefront settings from PostgreSQL?"
        confirmLabel="Reload"
        onCancel={() => setConfirmRefresh(false)}
        onConfirm={() => {
          onResetDemoData();
          setConfirmRefresh(false);
          onNotify('Synced latest records from PostgreSQL.');
        }}
      />
    </div>
  );
}
