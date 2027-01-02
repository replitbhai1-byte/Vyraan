import {
  ArrowLeft,
  Bold,
  Box,
  Check,
  DollarSign,
  Eye,
  FileText,
  Globe,
  Heading2,
  Image as ImageIcon,
  Italic,
  Layers,
  List,
  Loader2,
  Package,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { calcDiscountPercent, formatINR } from '../../data/seed';
import { resolveColorHex } from '../../lib/productDisplayParser';
import {
  api,
  type AdminProductFullDTO,
  type AiOrganizedResponseDTO,
  type ProductImageItemDTO,
  type ProductMetaDTO,
  type ProductVariantItemDTO,
} from '../../services/api';
import { Brand, Category, Product, ProductGender } from '../../types';
import { ProductMediaGallery } from './ProductMediaGallery';
import { ProductVariantsEditor } from './ProductVariantsEditor';
import { SmartPasteOrganizer } from './SmartPasteOrganizer';

type EditorTab =
  | 'basic'
  | 'media'
  | 'pricing'
  | 'inventory'
  | 'variants'
  | 'shipping'
  | 'seo'
  | 'advanced';

const TABS: { id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'basic', label: 'Basic Info', icon: FileText },
  { id: 'media', label: 'Product Media', icon: ImageIcon },
  { id: 'pricing', label: 'Pricing', icon: DollarSign },
  { id: 'inventory', label: 'Inventory', icon: Box },
  { id: 'variants', label: 'Variants', icon: Layers },
  { id: 'shipping', label: 'Shipping', icon: Truck },
  { id: 'seo', label: 'SEO & Search', icon: Globe },
  { id: 'advanced', label: 'Advanced', icon: Settings2 },
];

const DEFAULT_META: ProductMetaDTO = {
  subtitle: '',
  productType: 'Physical',
  scheduledAt: null,
  compareAtPrice: null,
  scheduledDiscount: null,
  taxInclusive: true,
  trackInventory: true,
  allowBackorders: false,
  outOfStockLabel: 'Out of Stock',
  lowStockThreshold: 10,
  shippingLength: '',
  shippingWidth: '',
  shippingHeight: '',
  shippingClass: 'Standard',
  freeShipping: false,
  processingTime: '1-2 business days',
  seoTitle: '',
  seoDescription: '',
  canonicalUrl: '',
  socialImageUrl: '',
  relatedProductIds: [],
  upsellProductIds: [],
  crossSellProductIds: [],
  bundleProductIds: [],
  customBadges: [],
  rawPastedInfo: '',
  aiOrganizedAt: null,
  aiReviewNotes: [],
  designColors: [],
  sizeChart: null,
  formattedSections: null,
};

function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

export function ProductEditor({
  productId,
  categories,
  brands,
  allProducts,
  onCancel,
  onSaved,
  onOpenCategories,
  onNotify,
}: {
  productId: string | null;
  categories: Category[];
  brands: Brand[];
  allProducts: Product[];
  onCancel: () => void;
  onSaved: (saved: AdminProductFullDTO) => void;
  onOpenCategories?: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
}) {
  const isEdit = Boolean(productId);
  const [tab, setTab] = useState<EditorTab>('basic');
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Core product state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [sku, setSku] = useState(`VYR-${Date.now().toString().slice(-5)}`);
  const [barcode, setBarcode] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [subcategory, setSubcategory] = useState(categories[0]?.subcategories?.[0] || 'General');
  const [gender, setGender] = useState<ProductGender>('unisex');
  const [brandId, setBrandId] = useState<string>('');
  const [manufacturer, setManufacturer] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [status, setStatus] = useState<'Published' | 'Draft' | 'Scheduled' | 'Archived'>('Published');
  const [videoUrl, setVideoUrl] = useState('');

  // Flags
  const [featured, setFeatured] = useState(false);
  const [trending, setTrending] = useState(false);
  const [bestSeller, setBestSeller] = useState(false);
  const [newArrival, setNewArrival] = useState(true);
  const [priceDrop, setPriceDrop] = useState(false);
  const [clearance, setClearance] = useState(false);

  // Pricing & Inventory
  const [mrp, setMrp] = useState<number>(999);
  const [price, setPrice] = useState<number>(699);
  const [costPrice, setCostPrice] = useState<number>(0);
  const [taxPercent, setTaxPercent] = useState<number>(18);
  const [stock, setStock] = useState<number>(25);
  const [stockReason, setStockReason] = useState('');

  // Shipping & Specs
  const [weight, setWeight] = useState('');
  const [countryOfOrigin, setCountryOfOrigin] = useState('India');
  const [packageContents, setPackageContents] = useState('');
  const [careInstructions, setCareInstructions] = useState('');
  const [warrantyInfo, setWarrantyInfo] = useState('');
  const [material, setMaterial] = useState('');
  const [colorsText, setColorsText] = useState('');
  const [designColorsText, setDesignColorsText] = useState('');
  const [sizesText, setSizesText] = useState('');
  const [keyFeaturesText, setKeyFeaturesText] = useState('');
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Media, Variants, Meta, Real history/analytics
  const [images, setImages] = useState<ProductImageItemDTO[]>([]);
  const [variants, setVariants] = useState<ProductVariantItemDTO[]>([]);
  const [meta, setMeta] = useState<ProductMetaDTO>({ ...DEFAULT_META });
  const [badgeInput, setBadgeInput] = useState('');
  const [movements, setMovements] = useState<
    { id: number; delta: number; reason: string; adminUid: string; createdAt: string }[]
  >([]);
  const [analytics, setAnalytics] = useState<AdminProductFullDTO['analytics'] | undefined>(undefined);

  const descRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    api
      .adminCatalogProductFull(productId)
      .then((res) => {
        const p = res.product;
        setName(p.name);
        setSlug(p.slug || slugifyText(p.name));
        setSlugTouched(true);
        setSku(p.sku);
        setBarcode(p.barcode || '');
        setShortDescription(p.shortDescription || '');
        setDescription(p.description || '');
        setHighlightsText((p.highlights || []).join('\n'));
        setCategoryId(p.categoryId || categories[0]?.id || '');
        setSubcategory(p.subcategory || 'General');
        setGender((p.gender === 'men' || p.gender === 'women' || p.gender === 'unisex' ? p.gender : 'unisex'));
        setBrandId(p.brandId || '');
        setManufacturer(p.manufacturer || '');
        setTagsText((p.tags || []).join(', '));
        setKeywordsText((p.keywords || []).join(', '));
        setStatus(p.status || 'Published');
        setVideoUrl(p.videoUrl || '');
        setFeatured(Boolean(p.featured));
        setTrending(Boolean(p.trending));
        setBestSeller(Boolean(p.bestSeller));
        setNewArrival(Boolean(p.newArrival));
        setPriceDrop(Boolean(p.priceDrop));
        setClearance(Boolean(p.clearance));
        setMrp(p.mrp);
        setPrice(p.price);
        setCostPrice(p.costPrice || 0);
        setTaxPercent(p.taxPercent ?? 18);
        setStock(p.stock);
        setWeight(p.weight || '');
        setCountryOfOrigin(p.countryOfOrigin || 'India');
        setPackageContents(p.packageContents || '');
        setCareInstructions(p.careInstructions || '');
        setWarrantyInfo(p.warrantyInfo || '');
        setMaterial(p.material || '');
        setColorsText((p.colors || []).join(', '));
        setDesignColorsText((res.meta?.designColors || []).join(', '));
        setSizesText((p.sizes || []).join(', '));
        setKeyFeaturesText((p.keyFeatures || []).join('\n'));
        setSpecs(p.specs || []);
        setMeta({ ...DEFAULT_META, ...(res.meta || {}) });
        setMovements(res.stockMovements || []);
        setAnalytics(res.analytics);

        // Hydrate images from normalized product_images or fallback to legacy gallery
        if (res.images && res.images.length > 0) {
          setImages(res.images);
        } else if (p.gallery && p.gallery.length > 0) {
          setImages(
            p.gallery.map((url, idx) => ({
              publicUrl: url,
              thumbnailUrl: url,
              altText: p.name,
              imageType: idx === 0 ? 'main' : 'gallery',
              variantLabel: '',
              sortOrder: idx,
              isMain: idx === 0,
              filename: `image-${idx + 1}`,
            }))
          );
        } else if (p.image) {
          setImages([
            {
              publicUrl: p.image,
              thumbnailUrl: p.image,
              altText: p.name,
              imageType: 'main',
              variantLabel: '',
              sortOrder: 0,
              isMain: true,
              filename: 'main-image',
            },
          ]);
        }

        if (res.variantRecords && res.variantRecords.length > 0) {
          setVariants(res.variantRecords);
        }
      })
      .catch((err) => {
        onNotify(err instanceof Error ? err.message : 'Failed to load product details.', 'error');
      })
      .finally(() => setLoading(false));
  }, [productId]);

  const discountPercent = useMemo(() => {
    if (mrp <= 0 || price <= 0 || price >= mrp) return 0;
    return Math.round(((mrp - price) / mrp) * 100);
  }, [mrp, price]);

  const profitMargin = useMemo(() => {
    if (price <= 0 || costPrice <= 0) return null;
    const profit = price - costPrice;
    return {
      profit,
      marginPct: ((profit / price) * 100).toFixed(1),
    };
  }, [price, costPrice]);

  const currentCat = useMemo(
    () => categories.find((c) => c.id === categoryId),
    [categories, categoryId]
  );

  const insertFormat = (prefix: string, suffix = '') => {
    const el = descRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = description.slice(start, end);
    const replacement = `${prefix}${selected || 'text'}${suffix}`;
    const next = description.slice(0, start) + replacement + description.slice(end);
    setDescription(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + (selected || 'text').length);
    }, 0);
  };

  const handleAutoSeo = () => {
    const title = name.trim();
    if (!title) {
      onNotify('Enter a product name first.', 'info');
      return;
    }
    const cleanDesc = (shortDescription || description)
      .replace(/[#*_`-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 155);
    setMeta((prev) => ({
      ...prev,
      seoTitle: `${title} | Buy Online at VYRAAN`.slice(0, 70),
      seoDescription: cleanDesc || `Shop ${title} at VYRAAN with fast shipping across India.`,
      socialImageUrl: prev.socialImageUrl || images[0]?.publicUrl || '',
    }));
    if (!slugTouched) setSlug(slugifyText(title));
    onNotify('SEO fields auto-suggested. Review and edit before saving.');
  };

  const handleSubmit = async (overrideStatus?: 'Published' | 'Draft' | 'Scheduled' | 'Archived') => {
    setFormError(null);
    const finalStatus = overrideStatus || status;
    const fail = (msg: string, targetTab: EditorTab) => {
      setTab(targetTab);
      setFormError(msg);
      onNotify(msg, 'error');
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    if (name.trim().length < 2) {
      fail('Product Name is required (at least 2 characters).', 'basic');
      return;
    }
    if (sku.trim().length < 2) {
      fail('SKU is required (at least 2 characters).', 'basic');
      return;
    }
    if (!categoryId) {
      fail(
        categories.length === 0
          ? 'No categories exist yet. Create a category in Categories & Brands before publishing.'
          : 'Select a product category before publishing.',
        'basic'
      );
      return;
    }
    if (mrp <= 0 || price <= 0) {
      fail('MRP and Selling Price must be greater than ₹0.', 'pricing');
      return;
    }
    if (price > mrp) {
      fail('Selling Price cannot exceed MRP.', 'pricing');
      return;
    }
    if (stock < 0) {
      fail('Stock quantity cannot be negative.', 'inventory');
      return;
    }

    const orderedImages = images.map((im, i) => ({
      mediaAssetId: im.mediaAssetId || null,
      publicUrl: im.publicUrl,
      thumbnailUrl: im.thumbnailUrl || im.publicUrl,
      sourceUrl: im.sourceUrl || '',
      altText: im.altText || name.trim(),
      imageType: i === 0 ? 'main' : im.imageType || 'gallery',
      variantLabel: im.variantLabel || '',
      sortOrder: i,
      isMain: i === 0,
    }));

    const dims = [meta.shippingLength, meta.shippingWidth, meta.shippingHeight]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' × ');

    const parsedColors = colorsText.split(',').map((c) => c.trim()).filter(Boolean);
    const parsedDesignColors = designColorsText.split(',').map((c) => c.trim()).filter(Boolean);
    const parsedSizes = sizesText.split(',').map((s) => s.trim()).filter(Boolean);
    const parsedKeyFeatures = keyFeaturesText.split('\n').map((l) => l.trim()).filter(Boolean);

    const payload: Record<string, unknown> = {
      name: name.trim(),
      slug: slug.trim() || slugifyText(name),
      sku: sku.trim(),
      barcode: barcode.trim(),
      shortDescription: shortDescription.trim(),
      description,
      highlights: highlightsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      keyFeatures: parsedKeyFeatures,
      categoryId,
      brandId: brandId || null,
      subcategory: subcategory.trim() || 'General',
      gender,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      keywords: keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      mrp: Math.round(mrp),
      price: Math.round(price),
      costPrice: Math.max(0, Math.round(costPrice)),
      taxPercent: Math.max(0, Number(taxPercent || 0)),
      stock: Math.max(0, Math.floor(stock)),
      stockReason: stockReason.trim() || undefined,
      manufacturer: manufacturer.trim(),
      countryOfOrigin: countryOfOrigin.trim(),
      packageContents: packageContents.trim(),
      careInstructions: careInstructions.trim(),
      warrantyInfo: warrantyInfo.trim(),
      material: material.trim(),
      weight: weight.trim(),
      dimensions: dims ? `${dims} cm` : '',
      shippingInfo: meta.freeShipping ? 'Free Shipping Eligible' : `${meta.shippingClass} (${meta.processingTime})`,
      videoUrl: videoUrl.trim(),
      image: orderedImages[0]?.publicUrl || '',
      gallery: orderedImages.map((im) => im.publicUrl),
      images: orderedImages,
      variantRecords: variants,
      variants: variants.map((v) => v.label),
      colors: parsedColors,
      sizes: parsedSizes,
      specs: specs.filter((s) => s.label.trim() && s.value.trim()),
      featured,
      trending,
      bestSeller,
      newArrival,
      priceDrop,
      clearance,
      status: finalStatus,
      meta: {
        ...meta,
        designColors: parsedDesignColors,
        seoTitle: meta.seoTitle.trim(),
        seoDescription: meta.seoDescription.trim(),
      },
    };

    setSaving(true);
    try {
      const saved = await api.adminCatalogSaveProduct(payload, isEdit, productId || undefined);
      setStatus(saved.product.status);
      setFormError(null);
      onNotify(
        isEdit
          ? `Saved "${saved.product.name}" (${saved.product.status}) — ${saved.images.length} images, ${saved.variantRecords.length} variants.`
          : `Created "${saved.product.name}" as ${saved.product.status}!`,
        'success'
      );
      onSaved(saved);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save product.';
      setFormError(message);
      onNotify(message, 'error');
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-3xl border border-[#E6ECF5] bg-white">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-[#667085]">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563FF]" /> Loading product editor...
        </div>
      </div>
    );
  }

  const otherProducts = allProducts.filter((p) => p.id !== productId);
  const toggleLinkedId = (
    key: 'relatedProductIds' | 'upsellProductIds' | 'crossSellProductIds' | 'bundleProductIds',
    pid: string
  ) => {
    setMeta((prev) => {
      const curr = prev[key] || [];
      const next = curr.includes(pid) ? curr.filter((x) => x !== pid) : [...curr, pid].slice(0, 20);
      return { ...prev, [key]: next };
    });
  };

  const applyAiOrganized = (org: AiOrganizedResponseDTO, rawText: string) => {
    if (org.name) {
      setName(org.name);
      if (!slugTouched) setSlug(slugifyText(org.name));
    }
    if (org.gender) setGender(org.gender);
    if (org.suggestedCategoryId && categories.some((c) => c.id === org.suggestedCategoryId)) {
      setCategoryId(org.suggestedCategoryId);
    }
    if (org.suggestedSubcategory) setSubcategory(org.suggestedSubcategory);
    if (org.brand) {
      const matchedBrand = brands.find((b) => b.name.toLowerCase() === org.brand.toLowerCase());
      if (matchedBrand) setBrandId(matchedBrand.id);
    }
    if (org.mrp && org.mrp > 0) setMrp(org.mrp);
    if (org.price && org.price > 0) setPrice(org.price);
    if (org.shortDescription || org.formattedSections?.overview) {
      setShortDescription(org.formattedSections?.overview || org.shortDescription);
    }
    if (org.formattedSections?.detailedDescription) {
      setDescription(org.formattedSections.detailedDescription);
    }
    if (org.highlights && org.highlights.length > 0) {
      setHighlightsText(org.highlights.join('\n'));
    } else if (org.formattedSections?.highlights?.length) {
      setHighlightsText(org.formattedSections.highlights.join('\n'));
    }
    if (org.keyFeatures && org.keyFeatures.length > 0) {
      setKeyFeaturesText(org.keyFeatures.join('\n'));
    }
    if (org.purchasableColors.length > 0) setColorsText(org.purchasableColors.join(', '));
    setDesignColorsText(org.designColors.join(', '));
    if (org.sizes.length > 0) setSizesText(org.sizes.join(', '));
    if (org.material || org.fabric) setMaterial(org.material || org.fabric);
    if (org.packageContents) setPackageContents(org.packageContents);
    if (org.washCare) setCareInstructions(org.washCare);
    if (org.countryOfOrigin) setCountryOfOrigin(org.countryOfOrigin);
    if (org.manufacturer) {
      setManufacturer(
        org.manufacturerAddress
          ? `${org.manufacturer} — ${org.manufacturerAddress}`
          : org.manufacturer
      );
    }
    if (org.weight) setWeight(org.weight);
    if (org.tags.length > 0) setTagsText(org.tags.join(', '));
    if (org.keywords.length > 0) setKeywordsText(org.keywords.join(', '));
    if (org.specs.length > 0) {
      setSpecs(org.specs);
    }
    setMeta((prev) => ({
      ...prev,
      productType: org.productType || prev.productType,
      rawPastedInfo: rawText,
      aiOrganizedAt: org.organizedAt,
      aiReviewNotes: org.reviewNotes,
      designColors: org.designColors,
      sizeChart: org.sizeChart,
      formattedSections: org.formattedSections,
    }));
  };

  return (
    <div className="pb-44 lg:pb-28 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E6ECF5] bg-white text-[#101828] hover:bg-[#F8FAFC]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#101828]">
              {isEdit ? `Edit Product` : 'Add New Product'}
            </h1>
            <p className="text-xs text-[#667085]">
              {name ? name : 'Complete details across tabs — changes save directly to PostgreSQL.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold ${
              status === 'Published'
                ? 'bg-emerald-50 text-emerald-700'
                : status === 'Scheduled'
                  ? 'bg-blue-50 text-blue-700'
                  : status === 'Archived'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-amber-50 text-amber-700'
            }`}
          >
            {status}
          </span>
          <span className="rounded-full border border-[#E6ECF5] bg-white px-3 py-1 text-[11px] font-semibold text-[#475569]">
            {images.length} images • {variants.length} variants
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit('Published')}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {isEdit && status === 'Published' ? 'Update Live' : 'Publish Product'}
          </button>
        </div>
      </div>

      {/* Inline error & missing-category banners */}
      {categories.length === 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <span>
            <strong>Category Required:</strong> Create at least one category before publishing a product.
          </span>
          {onOpenCategories && (
            <button
              type="button"
              onClick={onOpenCategories}
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-950"
            >
              Open Categories &amp; Brands
            </button>
          )}
        </div>
      )}
      {formError && (
        <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {formError}
        </div>
      )}

      {/* Horizontal Tab Bar */}
      <div className="overflow-x-auto rounded-2xl border border-[#E6ECF5] bg-white p-1.5">
        <div className="flex min-w-max items-center gap-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-[#101828] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-[#F2F4F7] hover:text-[#101828]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {t.id === 'media' && images.length > 0 && (
                  <span className={`ml-0.5 rounded px-1.5 py-0.2 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#EFF6FF] text-[#2563FF]'}`}>
                    {images.length}
                  </span>
                )}
                {t.id === 'variants' && variants.length > 0 && (
                  <span className={`ml-0.5 rounded px-1.5 py-0.2 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-[#EFF6FF] text-[#2563FF]'}`}>
                    {variants.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editor Body */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Content Column */}
        <div className={tab === 'basic' ? 'xl:col-span-8 space-y-5' : 'xl:col-span-12 space-y-5'}>
          {tab === 'basic' && (
            <div className="space-y-5">
              <SmartPasteOrganizer
                currentTitle={name}
                initialRawText={meta.rawPastedInfo || ''}
                onRawTextChange={(txt) => setMeta((p) => ({ ...p, rawPastedInfo: txt }))}
                onApplyOrganized={applyAiOrganized}
                onOpenCustomerPreview={() => setPreviewOpen(true)}
                onNotify={onNotify}
              />

              {/* Organized Colours, Sizes & Size Chart Manual Controls */}
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#101828]">
                      Colours, Sizes &amp; Measurement Guide
                    </h2>
                    <p className="text-[11px] text-[#667085]">
                      Actual selectable options shown on the customer product page. Separate from print/design colours.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6ECF5] px-3 py-1.5 text-[11px] font-bold text-[#101828] hover:border-[#2563FF] hover:text-[#2563FF]"
                  >
                    <Eye className="h-3.5 w-3.5" /> Customer Preview
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Purchasable Colours (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={colorsText}
                      onChange={(e) => setColorsText(e.target.value)}
                      placeholder="e.g., Black, White, Navy Blue"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs outline-none focus:border-[#2563FF]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Print / Design Colours (info only)
                    </label>
                    <input
                      type="text"
                      value={designColorsText}
                      onChange={(e) => setDesignColorsText(e.target.value)}
                      placeholder="e.g., Dusty Rose, Sage Green"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs outline-none focus:border-[#2563FF]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#2563FF]">
                      Available Sizes (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={sizesText}
                      onChange={(e) => setSizesText(e.target.value)}
                      placeholder="e.g., S, M, L, XL, XXL"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs outline-none focus:border-[#2563FF]"
                    />
                  </div>
                </div>
                {meta.sizeChart && meta.sizeChart.rows.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Size Chart ({meta.sizeChart.unit || 'in'})
                      </span>
                      <button
                        type="button"
                        onClick={() => setMeta((p) => ({ ...p, sizeChart: null }))}
                        className="text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Remove Chart
                      </button>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-[#E6ECF5]">
                      <table className="w-full min-w-[420px] text-left text-[11px]">
                        <thead className="bg-[#F8FAFC] text-[#475467]">
                          <tr>
                            <th className="px-3 py-2 font-bold">Size</th>
                            {meta.sizeChart.columns.map((col) => (
                              <th key={col} className="px-3 py-2 font-bold">
                                {col} ({meta.sizeChart?.unit || 'in'})
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF3FA]">
                          {meta.sizeChart.rows.map((row) => (
                            <tr key={row.size}>
                              <td className="px-3 py-2 font-bold text-[#101828]">{row.size}</td>
                              {meta.sizeChart?.columns.map((col) => (
                                <td key={col} className="px-3 py-2 font-mono-tabular text-[#475467]">
                                  {row.values[col] || '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <h2 className="text-sm font-bold text-[#101828]">Core Product Details</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Product Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (!slugTouched) setSlug(slugifyText(e.target.value));
                      }}
                      placeholder="e.g., Merino Wool Structured Overshirt"
                      className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm font-medium outline-none focus:border-[#2563FF]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Subtitle / Tagline
                    </label>
                    <input
                      type="text"
                      value={meta.subtitle}
                      onChange={(e) => setMeta((p) => ({ ...p, subtitle: e.target.value }))}
                      placeholder="Short hook shown beneath the title"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-xs outline-none focus:border-[#2563FF]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Short Description
                    </label>
                    <textarea
                      rows={2}
                      value={shortDescription}
                      onChange={(e) => setShortDescription(e.target.value)}
                      placeholder="Concise summary for cards, previews, and search snippets..."
                      className="mt-1 w-full rounded-xl border border-[#D0D5DD] p-3 text-xs outline-none focus:border-[#2563FF]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Full Product Description
                      </label>
                      <div className="flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-[#F8FAFC] p-0.5">
                        <button type="button" onClick={() => insertFormat('\n## ')} title="Heading" className="rounded p-1.5 text-[#475569] hover:bg-white">
                          <Heading2 className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => insertFormat('**', '**')} title="Bold" className="rounded p-1.5 text-[#475569] hover:bg-white">
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => insertFormat('*', '*')} title="Italic" className="rounded p-1.5 text-[#475569] hover:bg-white">
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => insertFormat('\n- ')} title="Bullet item" className="rounded p-1.5 text-[#475569] hover:bg-white">
                          <List className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      ref={descRef}
                      rows={6}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe craft, materials, use cases, and sizing details..."
                      className="mt-1.5 w-full rounded-xl border border-[#D0D5DD] p-3 text-xs leading-relaxed outline-none focus:border-[#2563FF]"
                    />
                  </div>
                </div>
              </div>

              {/* Taxonomy & Identifiers */}
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
                <h2 className="text-sm font-bold text-[#101828]">Organization & Identifiers</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Category *</label>
                    <select
                      value={categoryId}
                      onChange={(e) => {
                        setCategoryId(e.target.value);
                        const cat = categories.find((c) => c.id === e.target.value);
                        if (cat?.subcategories?.[0]) setSubcategory(cat.subcategories[0]);
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs font-medium"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Subcategory</label>
                    <input
                      type="text"
                      list="vyraan-subcat-list"
                      value={subcategory}
                      onChange={(e) => setSubcategory(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                    <datalist id="vyraan-subcat-list">
                      {(currentCat?.subcategories || []).map((sc) => (
                        <option key={sc} value={sc} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Gender Assignment *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as ProductGender)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs font-semibold"
                    >
                      <option value="men">Men</option>
                      <option value="women">Women</option>
                      <option value="unisex">Unisex</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Brand</label>
                    <select
                      value={brandId}
                      onChange={(e) => setBrandId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                    >
                      <option value="">No brand</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Product Type</label>
                    <select
                      value={meta.productType}
                      onChange={(e) => setMeta((p) => ({ ...p, productType: e.target.value }))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                    >
                      <option value="Physical">Physical Product</option>
                      <option value="Bundle">Bundle / Kit</option>
                      <option value="Digital">Digital Item</option>
                      <option value="Made-to-Order">Made to Order</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Manufacturer</label>
                    <input
                      type="text"
                      value={manufacturer}
                      onChange={(e) => setManufacturer(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Barcode / GTIN</label>
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      placeholder="EAN / UPC / ISBN"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">SKU *</label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Status</label>
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as 'Published' | 'Draft' | 'Scheduled' | 'Archived')
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs font-bold"
                    >
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Archived">Archived</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Material</label>
                    <input
                      type="text"
                      value={material}
                      onChange={(e) => setMaterial(e.target.value)}
                      placeholder="e.g., 100% Cotton"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Tags (comma separated)
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="minimal, premium, festive, gift-ready"
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Key Highlights (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={highlightsText}
                      onChange={(e) => setHighlightsText(e.target.value)}
                      placeholder="Breathable fabric\nMachine washable\n1-year brand warranty"
                      className="mt-1 w-full rounded-xl border border-[#D0D5DD] p-3 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Product Video URL (optional)
                    </label>
                    <input
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                  </div>
                </div>

                {/* Merchandising Flags */}
                <div className="pt-2 border-t border-[#F2F4F7]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085] mb-2.5">
                    Storefront Placements
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Featured', val: featured, set: setFeatured },
                      { label: 'Trending', val: trending, set: setTrending },
                      { label: 'Best Seller', val: bestSeller, set: setBestSeller },
                      { label: 'New Arrival', val: newArrival, set: setNewArrival },
                      { label: 'Price Drop', val: priceDrop, set: setPriceDrop },
                      { label: 'Clearance', val: clearance, set: setClearance },
                    ].map((f) => (
                      <button
                        key={f.label}
                        type="button"
                        onClick={() => f.set(!f.val)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                          f.val
                            ? 'border-[#2563FF] bg-[#EFF6FF] text-[#2563FF]'
                            : 'border-[#E6ECF5] bg-white text-[#667085]'
                        }`}
                      >
                        {f.val && <Check className="h-3 w-3" />}
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Specifications Table */}
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#101828]">Technical Specifications</h2>
                  <button
                    type="button"
                    onClick={() => setSpecs((p) => [...p, { label: '', value: '' }])}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D0D5DD] px-3 py-1 text-xs font-semibold hover:bg-[#F8FAFC]"
                  >
                    <Plus className="h-3 w-3" /> Add Spec
                  </button>
                </div>
                {specs.length === 0 ? (
                  <p className="text-xs text-[#667085]">No specifications added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {specs.map((sp, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sp.label}
                          onChange={(e) => {
                            const next = [...specs];
                            next[i] = { ...next[i], label: e.target.value };
                            setSpecs(next);
                          }}
                          placeholder="Label (e.g., Fit)"
                          className="h-9 w-1/3 rounded-xl border border-[#D0D5DD] px-3 text-xs"
                        />
                        <input
                          type="text"
                          value={sp.value}
                          onChange={(e) => {
                            const next = [...specs];
                            next[i] = { ...next[i], value: e.target.value };
                            setSpecs(next);
                          }}
                          placeholder="Value (e.g., Regular)"
                          className="h-9 flex-1 rounded-xl border border-[#D0D5DD] px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setSpecs((p) => p.filter((_, idx) => idx !== i))}
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6">
              <ProductMediaGallery
                images={images}
                onChange={setImages}
                onNotify={onNotify}
                defaultAltText={name}
              />
            </div>
          )}

          {tab === 'pricing' && (
            <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">MRP (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    value={mrp}
                    onChange={(e) => setMrp(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Selling Price (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    value={price}
                    onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm font-bold text-[#2563FF]"
                  />
                  {price > mrp && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      Selling price cannot exceed MRP.
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Cost Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={costPrice}
                    onChange={(e) => setCostPrice(Math.max(0, Number(e.target.value)))}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Compare-at Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={meta.compareAtPrice ?? ''}
                    onChange={(e) =>
                      setMeta((p) => ({
                        ...p,
                        compareAtPrice: e.target.value === '' ? null : Math.round(Number(e.target.value)),
                      }))
                    }
                    placeholder="Optional strikethrough"
                    className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Tax / GST (%)</label>
                  <select
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(Number(e.target.value))}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-sm"
                  >
                    <option value={0}>0% (Exempt)</option>
                    <option value={5}>5% GST</option>
                    <option value={12}>12% GST</option>
                    <option value={18}>18% GST</option>
                    <option value={28}>28% GST</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#101828]">
                    <input
                      type="checkbox"
                      checked={meta.taxInclusive}
                      onChange={(e) => setMeta((p) => ({ ...p, taxInclusive: e.target.checked }))}
                      className="h-4 w-4 rounded border-[#D0D5DD] text-[#2563FF]"
                    />
                    Prices are inclusive of GST
                  </label>
                </div>
              </div>

              {/* Calculated Pricing Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Auto Discount</p>
                  <p className="mt-1 font-display text-2xl font-bold text-emerald-600">{discountPercent}% OFF</p>
                  <p className="text-[11px] text-[#667085]">Customer saves {formatINR(Math.max(0, mrp - price))}</p>
                </div>
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Gross Margin</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#101828]">
                    {profitMargin ? `${profitMargin.marginPct}%` : '—'}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    {profitMargin ? `${formatINR(profitMargin.profit)} per unit` : 'Add Cost Price to calculate'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">Tax Classification</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#101828]">{taxPercent}% GST</p>
                  <p className="text-[11px] text-[#667085]">{meta.taxInclusive ? 'Tax Inclusive' : 'Tax Exclusive'}</p>
                </div>
              </div>

              {/* Scheduled Discount */}
              <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-5 space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#101828]">
                  <input
                    type="checkbox"
                    checked={Boolean(meta.scheduledDiscount?.active)}
                    onChange={(e) =>
                      setMeta((p) => ({
                        ...p,
                        scheduledDiscount: {
                          percent: p.scheduledDiscount?.percent ?? 10,
                          startsAt: p.scheduledDiscount?.startsAt ?? null,
                          endsAt: p.scheduledDiscount?.endsAt ?? null,
                          active: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 rounded"
                  />
                  Enable Scheduled Promotional Discount
                </label>
                {meta.scheduledDiscount?.active && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-[#667085]">Extra Discount %</label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={meta.scheduledDiscount.percent}
                        onChange={(e) =>
                          setMeta((p) => ({
                            ...p,
                            scheduledDiscount: { ...p.scheduledDiscount!, percent: Number(e.target.value) },
                          }))
                        }
                        className="mt-1 h-9 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-[#667085]">Starts At</label>
                      <input
                        type="datetime-local"
                        value={meta.scheduledDiscount.startsAt || ''}
                        onChange={(e) =>
                          setMeta((p) => ({
                            ...p,
                            scheduledDiscount: { ...p.scheduledDiscount!, startsAt: e.target.value || null },
                          }))
                        }
                        className="mt-1 h-9 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-[#667085]">Ends At</label>
                      <input
                        type="datetime-local"
                        value={meta.scheduledDiscount.endsAt || ''}
                        onChange={(e) =>
                          setMeta((p) => ({
                            ...p,
                            scheduledDiscount: { ...p.scheduledDiscount!, endsAt: e.target.value || null },
                          }))
                        }
                        className="mt-1 h-9 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-5">
              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Stock Quantity *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={stock}
                      onChange={(e) => setStock(Math.max(0, Math.floor(Number(e.target.value || 0))))}
                      className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Low Stock Threshold
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={meta.lowStockThreshold}
                      onChange={(e) =>
                        setMeta((p) => ({ ...p, lowStockThreshold: Math.max(0, Math.floor(Number(e.target.value || 0))) }))
                      }
                      className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Out-of-Stock Label
                    </label>
                    <input
                      type="text"
                      value={meta.outOfStockLabel}
                      onChange={(e) => setMeta((p) => ({ ...p, outOfStockLabel: e.target.value }))}
                      className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Adjustment Reason
                    </label>
                    <input
                      type="text"
                      value={stockReason}
                      onChange={(e) => setStockReason(e.target.value)}
                      placeholder="e.g., New warehouse batch"
                      className="mt-1 h-11 w-full rounded-xl border border-[#D0D5DD] px-3.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-6 pt-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#101828]">
                    <input
                      type="checkbox"
                      checked={meta.trackInventory}
                      onChange={(e) => setMeta((p) => ({ ...p, trackInventory: e.target.checked }))}
                      className="h-4 w-4 rounded"
                    />
                    Track inventory quantity
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#101828]">
                    <input
                      type="checkbox"
                      checked={meta.allowBackorders}
                      onChange={(e) => setMeta((p) => ({ ...p, allowBackorders: e.target.checked }))}
                      className="h-4 w-4 rounded"
                    />
                    Allow backorders when stock reaches 0
                  </label>
                </div>
              </div>

              {isEdit && (
                <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-3">
                  <h3 className="text-sm font-bold text-[#101828]">Stock Movement History</h3>
                  {movements.length === 0 ? (
                    <p className="text-xs text-[#667085]">No stock adjustments logged yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E6ECF5] text-[10px] font-bold uppercase text-[#667085]">
                          <tr>
                            <th className="py-2 pr-3">Date</th>
                            <th className="py-2 pr-3">Change</th>
                            <th className="py-2">Reason</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2F4F7]">
                          {movements.map((m) => (
                            <tr key={m.id}>
                              <td className="py-2 pr-3 text-[#667085] whitespace-nowrap">
                                {new Date(m.createdAt).toLocaleString()}
                              </td>
                              <td className={`py-2 pr-3 font-bold ${m.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {m.delta >= 0 ? `+${m.delta}` : m.delta}
                              </td>
                              <td className="py-2 text-[#101828]">{m.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'variants' && (
            <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6">
              <ProductVariantsEditor
                baseSku={sku}
                basePrice={price}
                baseMrp={mrp}
                images={images}
                variants={variants}
                onChange={setVariants}
                onNotify={onNotify}
              />
            </div>
          )}

          {tab === 'shipping' && (
            <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-4">
              <h2 className="text-sm font-bold text-[#101828]">Dimensions, Fulfillment & Care</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Weight</label>
                  <input
                    type="text"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder="e.g., 450 g"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Length (cm)</label>
                  <input
                    type="text"
                    value={meta.shippingLength}
                    onChange={(e) => setMeta((p) => ({ ...p, shippingLength: e.target.value }))}
                    placeholder="25"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Width (cm)</label>
                  <input
                    type="text"
                    value={meta.shippingWidth}
                    onChange={(e) => setMeta((p) => ({ ...p, shippingWidth: e.target.value }))}
                    placeholder="20"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Height (cm)</label>
                  <input
                    type="text"
                    value={meta.shippingHeight}
                    onChange={(e) => setMeta((p) => ({ ...p, shippingHeight: e.target.value }))}
                    placeholder="6"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Shipping Class</label>
                  <select
                    value={meta.shippingClass}
                    onChange={(e) => setMeta((p) => ({ ...p, shippingClass: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                  >
                    <option value="Standard">Standard Delivery</option>
                    <option value="Express">Express Eligible</option>
                    <option value="Heavy">Heavy / Oversized</option>
                    <option value="Fragile">Fragile Care</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Processing Time</label>
                  <input
                    type="text"
                    value={meta.processingTime}
                    onChange={(e) => setMeta((p) => ({ ...p, processingTime: e.target.value }))}
                    placeholder="1-2 business days"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Country of Origin</label>
                  <input
                    type="text"
                    value={countryOfOrigin}
                    onChange={(e) => setCountryOfOrigin(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#101828]">
                    <input
                      type="checkbox"
                      checked={meta.freeShipping}
                      onChange={(e) => setMeta((p) => ({ ...p, freeShipping: e.target.checked }))}
                      className="h-4 w-4 rounded"
                    />
                    Free Shipping Eligible
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Package Contents</label>
                  <input
                    type="text"
                    value={packageContents}
                    onChange={(e) => setPackageContents(e.target.value)}
                    placeholder="e.g., 1 x Overshirt, 1 x Care Card"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Warranty Info</label>
                  <input
                    type="text"
                    value={warrantyInfo}
                    onChange={(e) => setWarrantyInfo(e.target.value)}
                    placeholder="e.g., 6 months manufacturing warranty"
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Care Instructions</label>
                  <textarea
                    rows={2}
                    value={careInstructions}
                    onChange={(e) => setCareInstructions(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D0D5DD] p-3 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'seo' && (
            <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#101828]">Search Engine Optimization</h2>
                  <p className="text-xs text-[#667085]">Control how this product appears on Google and social previews.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoSeo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-4 py-2 text-xs font-bold text-[#2563FF] hover:bg-[#DBEAFE]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Auto-Suggest SEO
                </button>
              </div>

              {/* Live Google Search Preview */}
              <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-4 max-w-2xl">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085] mb-2">
                  Live Search Preview
                </p>
                <p className="text-xs text-emerald-700 truncate">
                  https://vyraan.in/product/{slug || slugifyText(name) || 'product-slug'}
                </p>
                <p className="mt-0.5 text-base font-medium text-[#1A0DAB] truncate">
                  {meta.seoTitle || `${name || 'Product Name'} | VYRAAN`}
                </p>
                <p className="mt-0.5 text-xs text-[#475569] line-clamp-2">
                  {meta.seoDescription ||
                    shortDescription ||
                    'Shop curated essentials on VYRAAN with verified quality and fast nationwide delivery.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    SEO Title ({meta.seoTitle.length}/70)
                  </label>
                  <input
                    type="text"
                    value={meta.seoTitle}
                    onChange={(e) => setMeta((p) => ({ ...p, seoTitle: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">URL Slug</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugifyText(e.target.value));
                    }}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    SEO Meta Description ({meta.seoDescription.length}/160)
                  </label>
                  <textarea
                    rows={3}
                    value={meta.seoDescription}
                    onChange={(e) => setMeta((p) => ({ ...p, seoDescription: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#D0D5DD] p-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Canonical URL</label>
                  <input
                    type="url"
                    value={meta.canonicalUrl}
                    onChange={(e) => setMeta((p) => ({ ...p, canonicalUrl: e.target.value }))}
                    placeholder="Optional https://..."
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Social Sharing Image</label>
                  <select
                    value={meta.socialImageUrl}
                    onChange={(e) => setMeta((p) => ({ ...p, socialImageUrl: e.target.value }))}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] bg-white px-3 text-xs"
                  >
                    <option value="">Use Main Product Image</option>
                    {images.map((im, i) => (
                      <option key={im.publicUrl} value={im.publicUrl}>
                        Gallery Image #{i + 1} {im.filename ? `(${im.filename})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Search Keywords (comma separated)
                  </label>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'advanced' && (
            <div className="space-y-5">
              {isEdit && analytics && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-[#E6ECF5] bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-[#667085]">Units Sold</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#101828]">{analytics.unitsSold}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E6ECF5] bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-[#667085]">Revenue</p>
                    <p className="mt-1 font-display text-2xl font-bold text-emerald-600">
                      {formatINR(analytics.revenue)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6ECF5] bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-[#667085]">Product Views</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#101828]">{analytics.views}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E6ECF5] bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-[#667085]">Conversion Rate</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#2563FF]">
                      {analytics.conversionRate !== null ? `${analytics.conversionRate}%` : '—'}
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-3xl border border-[#E6ECF5] bg-white p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                      Scheduled Publish Date
                    </label>
                    <input
                      type="datetime-local"
                      value={meta.scheduledAt || ''}
                      onChange={(e) => {
                        setMeta((p) => ({ ...p, scheduledAt: e.target.value || null }));
                        if (e.target.value) setStatus('Scheduled');
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-[#D0D5DD] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">Custom Badges</label>
                    <div className="mt-1 flex gap-2">
                      <input
                        type="text"
                        value={badgeInput}
                        onChange={(e) => setBadgeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && badgeInput.trim()) {
                            e.preventDefault();
                            setMeta((p) => ({
                              ...p,
                              customBadges: Array.from(new Set([...p.customBadges, badgeInput.trim()])).slice(0, 8),
                            }));
                            setBadgeInput('');
                          }
                        }}
                        placeholder="e.g., Limited Edition"
                        className="h-10 flex-1 rounded-xl border border-[#D0D5DD] px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!badgeInput.trim()) return;
                          setMeta((p) => ({
                            ...p,
                            customBadges: Array.from(new Set([...p.customBadges, badgeInput.trim()])).slice(0, 8),
                          }));
                          setBadgeInput('');
                        }}
                        className="h-10 rounded-xl bg-[#101828] px-3 text-xs font-semibold text-white"
                      >
                        Add
                      </button>
                    </div>
                    {meta.customBadges.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {meta.customBadges.map((b) => (
                          <span
                            key={b}
                            className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#2563FF]"
                          >
                            {b}
                            <button
                              type="button"
                              onClick={() =>
                                setMeta((p) => ({ ...p, customBadges: p.customBadges.filter((x) => x !== b) }))
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Product Linking: Related / Upsell / Cross-sell / Bundle */}
                {(
                  [
                    { key: 'relatedProductIds', label: 'Related Products' },
                    { key: 'upsellProductIds', label: 'Upsell Products' },
                    { key: 'crossSellProductIds', label: 'Cross-sell Products' },
                    { key: 'bundleProductIds', label: 'Bundle Products' },
                  ] as const
                ).map(({ key, label }) => (
                  <div key={key} className="space-y-2 border-t border-[#F2F4F7] pt-4">
                    <p className="text-xs font-bold text-[#101828]">
                      {label} ({meta[key].length} selected)
                    </p>
                    <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 rounded-xl border border-[#E6ECF5] bg-[#F8FAFC] p-2.5">
                      {otherProducts.slice(0, 48).map((op) => {
                        const checked = meta[key].includes(op.id);
                        return (
                          <label
                            key={op.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                              checked ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold' : 'hover:bg-white text-[#344054]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleLinkedId(key, op.id)}
                              className="h-3.5 w-3.5 rounded"
                            />
                            <span className="truncate">{op.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Product Preview Sidebar (on Basic Info tab) */}
        {tab === 'basic' && (
          <div className="xl:col-span-4 space-y-4">
            <div className="sticky top-6 rounded-3xl border border-[#E6ECF5] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                  <Eye className="h-3.5 w-3.5" /> Live Storefront Preview
                </span>
                <span className="text-[10px] font-bold text-[#2563FF]">{status}</span>
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#F2F4F7] bg-[#F8FAFC]">
                <div className="aspect-square bg-slate-100 flex items-center justify-center overflow-hidden">
                  {images[0]?.publicUrl ? (
                    <img
                      src={images[0].thumbnailUrl || images[0].publicUrl}
                      alt={name || 'Preview'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-slate-400 p-4">
                      <Package className="mx-auto h-10 w-10" />
                      <p className="mt-2 text-[11px]">Add photos in Product Media tab</p>
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-1.5 bg-white">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                    {currentCat?.name || 'Category'} {subcategory ? `• ${subcategory}` : ''}
                  </p>
                  <p className="text-sm font-bold text-[#101828] line-clamp-2">
                    {name || 'Product Name Preview'}
                  </p>
                  {meta.subtitle && <p className="text-xs text-[#667085] line-clamp-1">{meta.subtitle}</p>}
                  <div className="flex items-baseline gap-2 pt-1">
                    <span className="font-display text-lg font-bold text-[#101828]">
                      {formatINR(price || 0)}
                    </span>
                    {mrp > price && (
                      <>
                        <span className="text-xs text-[#98A2B3] line-through">{formatINR(mrp)}</span>
                        <span className="text-[11px] font-bold text-emerald-600">{discountPercent}% off</span>
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-[#667085]">
                    {stock > 0 ? `${stock} in stock` : meta.outOfStockLabel}
                    {variants.length > 0 ? ` • ${variants.length} variant(s)` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('media')}
                className="w-full rounded-xl border border-[#E6ECF5] bg-[#F8FAFC] py-2 text-xs font-bold text-[#344054] hover:border-[#2563FF] hover:text-[#2563FF]"
              >
                Manage Gallery ({images.length} photos)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Customer Page Preview Modal */}
      {previewOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-3 sm:p-6 backdrop-blur-sm"
            onClick={() => setPreviewOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E6ECF5] bg-white shadow-2xl"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E6ECF5] bg-white/95 px-6 py-4 backdrop-blur">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#101828]">
                    Customer Page Preview
                  </h3>
                  <p className="text-[11px] text-[#667085]">
                    Exactly how VYRAAN shoppers will see this organized product page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-full border border-[#E6ECF5] p-2 text-[#475467] hover:bg-[#F5F8FC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-5 sm:p-8 space-y-6">
                <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                  <div className="md:col-span-5">
                    {images[0]?.publicUrl ? (
                      <img
                        src={images[0].publicUrl}
                        alt={name || 'Product preview'}
                        className="aspect-[4/5] w-full rounded-2xl border border-[#E6ECF5] object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[4/5] w-full items-center justify-center rounded-2xl border border-dashed border-[#D0D5DD] bg-[#F8FAFC] text-xs text-[#667085]">
                        No product image uploaded yet
                      </div>
                    )}
                  </div>
                  <div className="md:col-span-7 space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#2563FF]">
                        {categories.find((c) => c.id === categoryId)?.name || 'Category'} · {subcategory || 'General'}
                      </p>
                      <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#101828]">
                        {name || 'Untitled Product'}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-2.5 border-y border-[#E6ECF5] py-3 tabular-nums">
                      <span className="text-2xl font-bold text-[#101828]">{formatINR(price)}</span>
                      {mrp > price && (
                        <>
                          <span className="text-xs text-[#667085] line-through">MRP {formatINR(mrp)}</span>
                          <span className="text-xs font-bold text-[#2563FF]">
                            Save {calcDiscountPercent(mrp, price)}%
                          </span>
                        </>
                      )}
                    </div>
                    {(shortDescription || meta.formattedSections?.overview) && (
                      <p className="text-sm leading-relaxed text-[#475467]">
                        {meta.formattedSections?.overview || shortDescription}
                      </p>
                    )}
                    {colorsText.trim() && (
                      <div>
                        <p className="text-xs font-semibold text-[#101828]">Select Colour</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {colorsText.split(',').map((c) => c.trim()).filter(Boolean).map((c) => {
                            const hex = resolveColorHex(c);
                            return (
                              <span key={c} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6ECF5] px-3 py-1.5 text-xs font-medium text-[#101828]">
                                {hex && <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: hex }} />}
                                {c}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {sizesText.trim() && (
                      <div>
                        <p className="text-xs font-semibold text-[#101828]">Select Size</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {sizesText.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (
                            <span key={s} className="rounded-xl border border-[#101828]/20 px-3.5 py-1.5 text-xs font-bold text-[#101828]">
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {highlightsText.trim() && (
                  <div className="rounded-2xl border border-[#E6ECF5] p-5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#667085]">Product Highlights</h4>
                    <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-[#101828]">
                      {highlightsText.split('\n').map((h) => h.trim()).filter(Boolean).map((h, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563FF]" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {meta.sizeChart && meta.sizeChart.rows.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                      Size &amp; Measurement Guide ({meta.sizeChart.unit || 'in'})
                    </h4>
                    <div className="overflow-x-auto rounded-2xl border border-[#E6ECF5]">
                      <table className="w-full min-w-[420px] text-left text-xs">
                        <thead className="bg-[#F8FAFC] text-[#475467]">
                          <tr>
                            <th className="px-4 py-2.5 font-bold">Size</th>
                            {meta.sizeChart.columns.map((col) => (
                              <th key={col} className="px-4 py-2.5 font-bold">{col} ({meta.sizeChart?.unit || 'in'})</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF3FA]">
                          {meta.sizeChart.rows.map((r) => (
                            <tr key={r.size}>
                              <td className="px-4 py-2.5 font-bold text-[#101828]">{r.size}</td>
                              {meta.sizeChart?.columns.map((col) => (
                                <td key={col} className="px-4 py-2.5 font-mono-tabular text-[#475467]">{r.values[col] || '—'}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {description.trim() && (
                  <div className="rounded-2xl border border-[#E6ECF5] p-5 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#667085]">Product Description</h4>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#475467]">{description}</p>
                  </div>
                )}

                {specs.filter((s) => s.label.trim() && s.value.trim()).length > 0 && (
                  <div className="rounded-2xl border border-[#E6ECF5] overflow-hidden">
                    <h4 className="border-b border-[#E6ECF5] bg-[#F8FAFC] px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#667085]">
                      Specifications &amp; Additional Details
                    </h4>
                    <dl className="divide-y divide-[#EEF3FA] text-xs">
                      {specs.filter((s) => s.label.trim() && s.value.trim()).map((s, i) => (
                        <div key={i} className="grid grid-cols-3 gap-3 px-5 py-2.5">
                          <dt className="font-medium text-[#667085]">{s.label}</dt>
                          <dd className="col-span-2 font-semibold text-[#101828]">{s.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Sticky Bottom Save Footer (portaled to document.body so ancestor transforms never trap fixed positioning) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-[calc(4.1rem+env(safe-area-inset-bottom))] lg:bottom-0 left-0 right-0 z-50 border-t border-[#E6ECF5] bg-white/95 backdrop-blur px-3 sm:px-8 py-3 shadow-[0_-8px_30px_rgba(16,24,40,0.10)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onCancel}
                className="rounded-full border border-[#D0D5DD] bg-white px-4 py-2 text-xs font-bold text-[#344054] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSubmit('Draft')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D5DD] bg-[#F8FAFC] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-slate-200/70 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" /> Save Draft
                </button>
                {isEdit && status !== 'Published' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSubmit(status)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2563FF]/40 bg-[#EFF6FF] px-4 py-2 text-xs font-bold text-[#2563FF] hover:bg-[#DBEAFE] disabled:opacity-60"
                  >
                    Save Changes
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSubmit('Published')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Publishing...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      {isEdit && status === 'Published' ? 'Save & Keep Live' : 'Publish Product'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
