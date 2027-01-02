import {
  ArrowLeft,
  BadgeCheck,
  Check,
  GitCompareArrows,
  Heart,
  Info,
  Maximize2,
  MessageCircleQuestion,
  Minus,
  Package,
  Palette,
  Plus,
  Ruler,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  ThumbsUp,
  Truck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { LUXURY_EASE } from '../ui/LuxuryMotion';
import { ASSETS, calcDiscountPercent, formatINR } from '../../data/seed';
import {
  parseLegacyMeeshoDescription,
  resolveColorHex,
  sortSizes,
} from '../../lib/productDisplayParser';
import {
  api,
  type ProductImageItemDTO,
  type ProductMetaDTO,
  type ProductVariantItemDTO,
  type QuestionDTO,
  type ReviewDTO,
} from '../../services/api';
import { Category, Product, ProductQuestion, Review, StorefrontRoute, WebsiteSettings } from '../../types';
import { ProductArtwork } from '../ui/ProductArtwork';
import { ProductCard } from './ProductCard';

interface ProductDetailViewProps {
  product: Product;
  categories: Category[];
  allProducts: Product[];
  reviews: Review[];
  questions?: ProductQuestion[];
  website?: WebsiteSettings;
  wishlist: string[];
  recentlyViewedIds?: string[];
  compared?: boolean;
  isSignedIn?: boolean;
  customerName?: string;
  onNavigate: (route: StorefrontRoute) => void;
  onAddToCart: (productId: string, qty: number, variant?: string) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare?: (productId: string) => void;
  onAddReview: (review: { productId: string; customerName: string; rating: number; comment: string }) => void;
  onAddQuestion?: (payload: { productId: string; customerName: string; question: string }) => void;
  onNotify: (msg: string) => void;
}

export function ProductDetailView({
  product,
  categories,
  allProducts,
  reviews,
  questions = [],
  website,
  wishlist,
  recentlyViewedIds = [],
  compared = false,
  isSignedIn = false,
  customerName = '',
  onNavigate,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onAddReview,
  onAddQuestion,
  onNotify,
}: ProductDetailViewProps) {
  const [liveProduct, setLiveProduct] = useState<Product>(product);
  const [liveImages, setLiveImages] = useState<ProductImageItemDTO[]>([]);
  const [liveVariants, setLiveVariants] = useState<ProductVariantItemDTO[]>([]);
  const [liveMeta, setLiveMeta] = useState<ProductMetaDTO | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedVariant, setSelectedVariant] = useState<string | undefined>(
    product.variants?.[0]
  );
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'details' | 'reviews' | 'qa'>('details');
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [addedAnim, setAddedAnim] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [pincode, setPincode] = useState('');
  const [checkingPin, setCheckingPin] = useState(false);
  const [deliveryMsg, setDeliveryMsg] = useState<string | null>(null);
  const [deliveryOk, setDeliveryOk] = useState<boolean | null>(null);

  const [dbReviews, setDbReviews] = useState<ReviewDTO[] | null>(null);
  const [dbQuestions, setDbQuestions] = useState<QuestionDTO[] | null>(null);
  const [fbtIds, setFbtIds] = useState<string[]>([]);
  const [fbtSelected, setFbtSelected] = useState<Record<string, boolean>>({});

  const [revTitle, setRevTitle] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);

  const [qName, setQName] = useState(customerName);
  const [qText, setQText] = useState('');
  const [submittingQ, setSubmittingQ] = useState(false);

  useEffect(() => {
    setLiveProduct(product);
    setLiveImages([]);
    setLiveVariants([]);
    setLiveMeta(null);
    setSelectedVariant(product.variants?.[0]);
    setSelectedColor('');
    setSelectedSize('');
    setActiveGalleryIdx(0);
    setQty(1);
    let active = true;
    api
      .productDetail(product.id)
      .then((detail) => {
        if (!active) return;
        if (detail.product) {
          setLiveProduct({
            ...product,
            ...(detail.product as unknown as Product),
          });
        }
        setLiveImages(detail.images || []);
        setLiveVariants(detail.variantRecords || []);
        setLiveMeta(detail.meta || null);
        setDbReviews(detail.reviews || []);
        setDbQuestions(detail.questions || []);
        const fbt = (detail.frequentlyBoughtTogether || []).map((p) => p.id);
        setFbtIds(fbt);
        const sel: Record<string, boolean> = {};
        fbt.forEach((id) => {
          sel[id] = true;
        });
        setFbtSelected(sel);
      })
      .catch(() => {
        if (!active) return;
        setDbReviews(null);
        setDbQuestions(null);
      });
    return () => {
      active = false;
    };
  }, [product.id]);

  const activeProduct = liveProduct || product;

  // Backward-compatible legacy parser (only formats raw Meesho dumps when AI sections aren't saved yet)
  const legacyParsed = useMemo(
    () => parseLegacyMeeshoDescription(activeProduct.description || ''),
    [activeProduct.description]
  );

  const formattedSections = liveMeta?.formattedSections || activeProduct.formattedSections || null;

  const displayOverview = useMemo(() => {
    if (formattedSections?.overview?.trim()) return formattedSections.overview.trim();
    if (activeProduct.shortDescription?.trim()) return activeProduct.shortDescription.trim();
    if (legacyParsed.overview) return legacyParsed.overview;
    const raw = (activeProduct.description || '').trim();
    return raw.length > 220 ? `${raw.slice(0, 215).trim()}…` : raw;
  }, [formattedSections?.overview, activeProduct.shortDescription, activeProduct.description, legacyParsed.overview]);

  const displayDescription = useMemo(() => {
    if (formattedSections?.detailedDescription?.trim()) return formattedSections.detailedDescription.trim();
    if (legacyParsed.isLegacyStructuredDump && legacyParsed.detailedDescription) {
      return legacyParsed.detailedDescription;
    }
    const raw = (activeProduct.description || '').trim();
    if (!raw || raw === displayOverview) return '';
    return raw;
  }, [formattedSections?.detailedDescription, legacyParsed.isLegacyStructuredDump, legacyParsed.detailedDescription, activeProduct.description, displayOverview]);

  const displaySizeChart = useMemo(() => {
    if (liveMeta?.sizeChart && liveMeta.sizeChart.rows?.length > 0) return liveMeta.sizeChart;
    if (activeProduct.sizeChart && activeProduct.sizeChart.rows?.length > 0) return activeProduct.sizeChart;
    if (legacyParsed.sizeChart && legacyParsed.sizeChart.rows.length > 0) return legacyParsed.sizeChart;
    return null;
  }, [liveMeta?.sizeChart, activeProduct.sizeChart, legacyParsed.sizeChart]);

  const purchasableColors = useMemo(() => {
    const fromVariants = liveVariants.map((v) => v.color?.trim()).filter(Boolean) as string[];
    const fromProduct = (activeProduct.colors || []).map((c) => c.trim()).filter(Boolean);
    const merged = Array.from(new Set([...fromProduct, ...fromVariants]));
    return merged;
  }, [activeProduct.colors, liveVariants]);

  const designOnlyColors = useMemo(() => {
    return Array.from(
      new Set([...(liveMeta?.designColors || []), ...(activeProduct.designColors || [])].map((c) => c.trim()).filter(Boolean))
    );
  }, [liveMeta?.designColors, activeProduct.designColors]);

  const purchasableSizes = useMemo(() => {
    const fromVariants = liveVariants.map((v) => v.size?.trim()).filter(Boolean) as string[];
    const fromProduct = (activeProduct.sizes || []).map((s) => s.trim()).filter(Boolean);
    const fromChart = displaySizeChart ? displaySizeChart.rows.map((r) => r.size) : [];
    const fromLegacy = legacyParsed.sizes || [];
    const merged =
      fromProduct.length > 0
        ? fromProduct
        : fromVariants.length > 0
          ? fromVariants
          : fromChart.length > 0
            ? fromChart
            : fromLegacy;
    return sortSizes(merged);
  }, [activeProduct.sizes, liveVariants, displaySizeChart, legacyParsed.sizes]);

  useEffect(() => {
    if (purchasableColors.length > 0 && !purchasableColors.includes(selectedColor)) {
      setSelectedColor(purchasableColors[0]);
    }
  }, [purchasableColors, selectedColor]);

  useEffect(() => {
    if (purchasableSizes.length > 0 && !purchasableSizes.includes(selectedSize)) {
      setSelectedSize(purchasableSizes[0]);
    }
  }, [purchasableSizes, selectedSize]);

  // Combined specs (saved specs + legacy parsed + product columns, deduplicated)
  const combinedSpecs = useMemo(() => {
    const map = new Map<string, { label: string; value: string }>();
    const add = (label: string, value?: string | null) => {
      const l = (label || '').trim();
      const v = (value || '').trim();
      if (!l || !v) return;
      const key = l.toLowerCase();
      if (!map.has(key)) map.set(key, { label: l, value: v });
    };
    (activeProduct.specs || []).forEach((s) => add(s.label, s.value));
    legacyParsed.specs.forEach((s) => add(s.label, s.value));
    add('Brand', activeProduct.brandName);
    add('Material / Fabric', activeProduct.material);
    add('Model', activeProduct.model);
    add('Country of Origin', activeProduct.countryOfOrigin || legacyParsed.countryOfOrigin);
    add('Package Contents', activeProduct.packageContents || legacyParsed.packageContents);
    add('Wash Care', activeProduct.careInstructions || legacyParsed.washCare);
    add('Dimensions', activeProduct.dimensions);
    add('Weight', activeProduct.weight);
    add('Warranty', activeProduct.warrantyInfo);
    add('Manufacturer', activeProduct.manufacturer);
    add('Shipping Info', activeProduct.shippingInfo);
    return Array.from(map.values());
  }, [activeProduct, legacyParsed]);

  // Top 4 highlights grid (Meesho-style 2-col quick facts)
  const highlightGrid = useMemo(() => {
    const wanted = ['color', 'colour', 'kurta color', 'fabric', 'kurta fabric', 'material', 'material / fabric', 'fit/ shape', 'fit/shape', 'fit type', 'fit', 'length', 'sleeve length', 'pattern', 'occasion'];
    const picked: { label: string; value: string }[] = [];
    const used = new Set<string>();
    for (const row of combinedSpecs) {
      const key = row.label.toLowerCase();
      if (wanted.includes(key) && !used.has(key)) {
        used.add(key);
        picked.push(row);
      }
      if (picked.length >= 6) break;
    }
    return picked;
  }, [combinedSpecs]);

  const highlightBullets = useMemo(() => {
    const raw = [
      ...(formattedSections?.highlights || []),
      ...(activeProduct.highlights || []),
      ...(activeProduct.keyFeatures || []),
    ];
    return Array.from(new Set(raw.map((x) => x.trim()).filter(Boolean)));
  }, [formattedSections?.highlights, activeProduct.highlights, activeProduct.keyFeatures]);

  const effectiveVariantLabel = useMemo(() => {
    const parts: string[] = [];
    if (selectedColor) parts.push(selectedColor);
    if (selectedSize) parts.push(selectedSize);
    if (parts.length > 0) return parts.join(' / ');
    return selectedVariant;
  }, [selectedColor, selectedSize, selectedVariant]);

  const reloadDetail = async () => {
    try {
      const detail = await api.productDetail(product.id);
      if (detail.product) {
        setLiveProduct({ ...product, ...(detail.product as unknown as Product) });
      }
      setLiveImages(detail.images || []);
      setLiveVariants(detail.variantRecords || []);
      setLiveMeta(detail.meta || null);
      setDbReviews(detail.reviews || []);
      setDbQuestions(detail.questions || []);
    } catch {
      // keep existing state
    }
  };

  const category = categories.find((c) => c.id === activeProduct.categoryId);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const discount = calcDiscountPercent(activeProduct.mrp, activeProduct.price);
  const isWishlisted = wishlist.includes(activeProduct.id);
  const outOfStock = activeProduct.stock <= 0;

  // Use real imported/saved product gallery images when present; fall back gracefully otherwise
  const gallery = useMemo(() => {
    const normalized = liveImages.map((im) => im.publicUrl).filter(Boolean);
    const savedGallery = Array.from(
      new Set([...normalized, ...(Array.isArray(activeProduct.gallery) ? activeProduct.gallery : [])].filter(Boolean))
    );
    if (savedGallery.length > 0) {
      return savedGallery.map((src, idx) => ({
        label: idx === 0 ? 'Main View' : `View ${idx + 1}`,
        src,
        zoom: false,
      }));
    }
    const items: { label: string; src: string; zoom?: boolean }[] = [
      { label: 'Studio View', src: activeProduct.image },
    ];
    if (category?.image && category.image !== activeProduct.image) {
      items.push({ label: 'In Context', src: category.image });
    }
    if (ASSETS.hero !== activeProduct.image && ASSETS.hero !== category?.image) {
      items.push({ label: 'Editorial', src: ASSETS.hero });
    }
    items.push({ label: 'Detail Crop', src: activeProduct.image, zoom: true });
    return items;
  }, [liveImages, activeProduct.gallery, activeProduct.image, category?.image]);

  const activeMedia = gallery[activeGalleryIdx] ?? gallery[0];

  const productReviews: Review[] = useMemo(() => {
    if (dbReviews !== null) {
      return dbReviews.map((r) => ({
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
      }));
    }
    return reviews.filter((r) => r.productId === product.id && r.status === 'Approved');
  }, [dbReviews, reviews, product.id]);

  const productQuestions: ProductQuestion[] = useMemo(() => {
    if (dbQuestions !== null) {
      return dbQuestions.map((q) => ({
        id: String(q.id),
        productId: q.productId,
        customerName: q.customerName,
        question: q.question,
        answer: q.answer || '',
        answeredBy: q.answeredBy || '',
        date: String(q.createdAt).slice(0, 10),
      }));
    }
    return questions.filter((q) => q.productId === product.id);
  }, [dbQuestions, questions, product.id]);

  const related = useMemo(
    () =>
      allProducts
        .filter(
          (p) =>
            p.status === 'Published' && p.id !== product.id && p.categoryId === product.categoryId
        )
        .slice(0, 4),
    [allProducts, product]
  );

  const fbtProducts = useMemo(
    () =>
      fbtIds
        .map((id) => allProducts.find((p) => p.id === id && p.status === 'Published' && p.stock > 0))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 3),
    [fbtIds, allProducts]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .filter((id) => id !== product.id)
        .map((id) => allProducts.find((p) => p.id === id && p.status === 'Published'))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, allProducts, product.id]
  );

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(activeProduct.id, qty, effectiveVariantLabel);
    setAddedAnim(true);
    window.setTimeout(() => setAddedAnim(false), 1100);
  };

  const handleCheckPincode = async (e: FormEvent) => {
    e.preventDefault();
    const pin = pincode.trim();
    if (!/^\d{6}$/.test(pin)) {
      setDeliveryOk(false);
      setDeliveryMsg('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    setCheckingPin(true);
    try {
      const res = await api.checkPincode(pin);
      setDeliveryOk(res.serviceable);
      setDeliveryMsg(
        res.message + (res.codAvailable ? ' · Cash on Delivery available.' : '')
      );
    } catch (err) {
      setDeliveryOk(false);
      setDeliveryMsg(err instanceof Error ? err.message : 'Could not check delivery right now.');
    } finally {
      setCheckingPin(false);
    }
  };

  const handleHelpful = async (reviewId: string) => {
    if (!isSignedIn) {
      onNotify('Please sign in with Google to mark a review helpful.');
      return;
    }
    try {
      await api.markReviewHelpful(Number(reviewId));
      await reloadDetail();
      onNotify('Thanks for your feedback!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to record vote.');
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onNotify('Please sign in with Google to submit a review.');
      return;
    }
    if (revComment.trim().length < 5) {
      onNotify('Please write at least 5 characters in your review.');
      return;
    }
    setSubmittingRev(true);
    try {
      await api.submitReview({
        productId: product.id,
        rating: revRating,
        title: revTitle.trim() || undefined,
        comment: revComment.trim(),
      });
      setRevTitle('');
      setRevRating(5);
      setRevComment('');
      await reloadDetail();
      onNotify('Thank you! Your review has been published.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingRev(false);
    }
    void onAddReview;
  };

  const handleSubmitQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (qText.trim().length < 5) {
      onNotify('Please enter a question (at least 5 characters).');
      return;
    }
    setSubmittingQ(true);
    try {
      await api.submitQuestion({
        productId: product.id,
        customerName: (qName || customerName).trim() || undefined,
        question: qText.trim(),
      });
      setQText('');
      await reloadDetail();
      onNotify('Question posted! Our team will answer it shortly.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post question.');
    } finally {
      setSubmittingQ(false);
    }
    void onAddQuestion;
  };

  const handleAddBundle = () => {
    if (!outOfStock) onAddToCart(activeProduct.id, 1, effectiveVariantLabel);
    fbtProducts.forEach((p) => {
      if (fbtSelected[p.id]) onAddToCart(p.id, 1);
    });
    onNotify('Selected bundle items added to your bag.');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:py-12 animate-vyraan-in">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#667085]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="hover:text-[#101828] transition-colors"
          >
            Home
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'shop', category: category?.slug })}
            className="hover:text-[#101828] transition-colors"
          >
            {category?.name ?? 'Shop'}
          </button>
          <span>/</span>
          <span className="truncate text-[#101828] max-w-[200px] sm:max-w-none">
            {activeProduct.name}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'shop', category: category?.slug })}
          className="group inline-flex items-center gap-1.5 font-medium text-[#101828] hover:text-[#2563FF]"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" /> Back to Shop
        </button>
      </div>

      {/* Main Split Gallery + Purchase Module */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Interactive Gallery */}
        <div className="lg:col-span-7">
          <div className="sticky top-28 space-y-4">
            <div className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[#E6ECF5] bg-[#F5F8FC]">
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom image"
                className="block h-full w-full cursor-zoom-in focus:outline-none"
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeGalleryIdx}
                    initial={{ opacity: 0.25, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.25, scale: 0.99 }}
                    transition={{ duration: 0.28, ease: LUXURY_EASE }}
                    className="h-full w-full"
                  >
                    <ProductArtwork
                      src={activeMedia.src}
                      alt={`${activeProduct.name} — ${activeMedia.label}`}
                      artworkKey={activeProduct.artworkKey}
                      className="h-full w-full"
                      imgClassName={`h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        activeMedia.zoom
                          ? 'scale-125 group-hover:scale-150'
                          : 'group-hover:scale-[1.04]'
                      }`}
                    />
                  </motion.div>
                </AnimatePresence>
              </button>
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Open full-screen image zoom"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#101828] shadow-sm backdrop-blur-sm hover:bg-white"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
              {discount > 0 && !outOfStock && (
                <span className="pointer-events-none absolute left-5 top-5 rounded-md bg-[#101828]/90 px-2.5 py-1 text-xs font-semibold text-[#F5F8FC] backdrop-blur-sm tabular-nums">
                  −{discount}%
                </span>
              )}
            </div>

            {/* Thumbnail Strip */}
            <div className="grid grid-cols-4 gap-3">
              {gallery.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setActiveGalleryIdx(idx)}
                  aria-label={`View ${item.label}`}
                  className={`group relative aspect-[4/3] overflow-hidden rounded-xl border transition-all duration-300 ${
                    idx === activeGalleryIdx
                      ? 'border-[#101828] ring-2 ring-[#101828]/15 scale-[0.98]'
                      : 'border-[#E6ECF5] opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductArtwork
                    src={item.src}
                    alt={item.label}
                    artworkKey={activeProduct.artworkKey}
                    className="h-full w-full"
                    imgClassName={`h-full w-full object-cover ${item.zoom ? 'scale-150' : ''}`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Contiguous Sticky Purchase Module */}
        <div className="lg:col-span-5">
          <div className="sticky top-28">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085]">
              <span className="font-medium text-[#2563FF]">{category?.name ?? 'Collection'}</span>
              <span aria-hidden="true">·</span>
              <span>{activeProduct.subcategory}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{activeProduct.sku}</span>
            </div>

            <h1 className="mt-2.5 font-display text-4xl font-medium leading-[1.08] text-[#101828] sm:text-5xl">
              {activeProduct.name}
            </h1>

            <div className="mt-4 flex items-center gap-2.5 text-xs text-[#667085] tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-[#101828]">
                <Star className="h-3.5 w-3.5 text-[#2563FF]" fill="#2563FF" />
                {activeProduct.rating.toFixed(1)}
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setActiveTab('reviews')}
                className="underline-offset-4 hover:text-[#101828] hover:underline"
              >
                {activeProduct.reviewCount} reviews
              </button>
              <span>·</span>
              <span
                className={
                  outOfStock
                    ? 'font-medium text-[#B42318]'
                    : 'font-medium text-[#15803D]'
                }
              >
                {outOfStock
                  ? 'Out of stock'
                  : activeProduct.stock <= 10
                  ? `Only ${activeProduct.stock} left`
                  : `In stock (${activeProduct.stock})`}
              </span>
            </div>

            {/* Price block */}
            <div className="mt-6 flex flex-wrap items-baseline gap-3 border-y border-[#E6ECF5] py-5 tabular-nums">
              <span className="text-3xl font-bold tracking-tight text-[#101828]">
                {formatINR(activeProduct.price)}
              </span>
              {activeProduct.mrp > activeProduct.price && (
                <>
                  <span className="text-sm text-[#667085] line-through">
                    MRP {formatINR(activeProduct.mrp)}
                  </span>
                  <span className="text-sm font-semibold text-[#2563FF]">
                    Save {discount}%
                  </span>
                </>
              )}
              <p className="w-full text-[11.5px] text-[#667085]">Inclusive of all applicable GST</p>
            </div>

            {displayOverview && (
              <p className="mt-5 text-[15px] leading-relaxed text-[#475467]">
                {displayOverview}
              </p>
            )}

            {/* Purchasable Colour Options (separate from design/print colours) */}
            {purchasableColors.length > 0 && (
              <div className="mt-6">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#101828]">
                  <Palette className="h-3.5 w-3.5 text-[#667085]" />
                  Colour:{' '}
                  <span className="font-normal text-[#475467]">{selectedColor || purchasableColors[0]}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {purchasableColors.map((col) => {
                    const hex = resolveColorHex(col);
                    const active = selectedColor === col;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setSelectedColor(col)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all duration-200 ${
                          active
                            ? 'border-[#101828] bg-[#101828] text-white shadow-sm'
                            : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#101828]'
                        }`}
                      >
                        {hex && (
                          <span
                            className={`h-3.5 w-3.5 rounded-full border ${active ? 'border-white/40' : 'border-black/15'}`}
                            style={{ backgroundColor: hex }}
                          />
                        )}
                        {col}
                      </button>
                    );
                  })}
                </div>
                {designOnlyColors.length > 0 && (
                  <p className="mt-2 text-[11px] text-[#667085]">
                    Print / motif colours: {designOnlyColors.join(', ')}
                  </p>
                )}
              </div>
            )}

            {/* Selectable Size Pills */}
            {purchasableSizes.length > 0 && (
              <div className="mt-6">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#101828]">
                    <Ruler className="h-3.5 w-3.5 text-[#667085]" />
                    Select Size:{' '}
                    <span className="font-normal text-[#475467]">{selectedSize || purchasableSizes[0]}</span>
                  </p>
                  {displaySizeChart && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('details');
                        document.getElementById('pdp-size-chart')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="text-[11px] font-semibold text-[#2563FF] underline underline-offset-2 hover:text-[#1D4ED8]"
                    >
                      Size Guide
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {purchasableSizes.map((sz) => {
                    const active = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`min-w-[48px] rounded-xl border px-3.5 py-2 text-xs font-bold transition-all duration-200 ${
                          active
                            ? 'border-[#101828] bg-[#101828] text-white shadow-sm'
                            : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#101828]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Legacy single-dimension variants (shown only when separate Color/Size arrays aren't present) */}
            {purchasableColors.length === 0 &&
              purchasableSizes.length === 0 &&
              activeProduct.variants &&
              activeProduct.variants.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold text-[#101828]">
                    Select option:{' '}
                    <span className="font-normal text-[#667085]">{selectedVariant}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {activeProduct.variants.map((variant) => (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`rounded-xl border px-4 py-2 text-xs font-medium transition-all duration-200 ${
                          selectedVariant === variant
                            ? 'border-[#101828] bg-[#101828] text-white shadow-sm'
                            : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#101828]'
                        }`}
                      >
                        {variant}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Qty + Actions */}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <div className="inline-flex h-12 items-center justify-between rounded-xl border border-[#E6ECF5] bg-white px-2 sm:w-32 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#101828] transition-colors hover:bg-[#EEF3FA]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((q) => Math.min(Math.max(1, activeProduct.stock), q + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#101828] transition-colors hover:bg-[#EEF3FA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className={`btn-luxury-sweep flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all duration-300 ${
                  outOfStock
                    ? 'cursor-not-allowed bg-[#EEF3FA] text-[#667085]'
                    : addedAnim
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#101828] text-white shadow-md hover:bg-[#2563FF]'
                }`}
              >
                {addedAnim ? (
                  <>
                    <Check className="h-4 w-4" /> Added to Bag
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" />
                    {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setHeartPop(true);
                  onToggleWishlist(product.id);
                  window.setTimeout(() => setHeartPop(false), 380);
                }}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-all duration-200 hover:scale-105 ${
                  heartPop ? 'animate-heart-pop' : ''
                } ${
                  isWishlisted
                    ? 'border-[#2563FF]/40 bg-[#EFF6FF] text-[#2563FF]'
                    : 'border-[#E6ECF5] bg-white text-[#101828] hover:border-[#2563FF]'
                }`}
              >
                <Heart className="h-5 w-5" fill={isWishlisted ? 'currentColor' : 'none'} />
              </button>
              {onToggleCompare && (
                <button
                  type="button"
                  onClick={() => onToggleCompare(product.id)}
                  aria-label={compared ? 'Remove from compare' : 'Add to compare'}
                  title={compared ? 'Remove from compare' : 'Compare'}
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-all ${
                    compared
                      ? 'border-[#2563FF] bg-[#2563FF] text-white'
                      : 'border-[#E6ECF5] bg-white text-[#667085] hover:border-[#2563FF] hover:text-[#2563FF]'
                  }`}
                >
                  <GitCompareArrows className="h-4 w-4" />
                </button>
              )}
            </div>

            {!outOfStock && (
              <button
                type="button"
                onClick={() => {
                  onAddToCart(activeProduct.id, qty, effectiveVariantLabel);
                  onNavigate({ view: 'checkout' });
                }}
                className="btn-luxury-sweep mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563FF] text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(37,99,255,0.55)] transition-colors hover:bg-[#1D4ED8]"
              >
                Buy Now · {formatINR(activeProduct.price * qty)}
              </button>
            )}

            {/* Delivery Check */}
            <form
              onSubmit={handleCheckPincode}
              className="mt-7 rounded-2xl border border-[#E6ECF5] bg-white p-5"
            >
              <label className="text-xs font-semibold text-[#101828]">
                Check Delivery Availability
              </label>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit PIN code"
                  className="h-10 flex-1 rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-xs text-[#101828] tabular-nums focus:border-[#101828] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={checkingPin}
                  className="h-10 rounded-xl bg-[#EEF3FA] px-5 text-xs font-semibold text-[#101828] transition-colors hover:bg-[#E6ECF5] disabled:opacity-60"
                >
                  {checkingPin ? 'Checking...' : 'Check'}
                </button>
              </div>
              {deliveryMsg && (
                <p
                  className={`mt-2.5 text-xs animate-vyraan-in ${
                    deliveryOk === false ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {deliveryMsg}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#E6ECF5] pt-3.5 text-xs text-[#667085]">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5" /> Free shipping ₹999+
                </span>
                {website?.platformFeeEnabled !== false && (
                  <span className="font-medium text-[#101828]">
                    +{formatINR(website?.platformFeeAmount ?? 10)} platform fee at checkout
                  </span>
                )}
              </div>
            </form>

            {/* Honest Return Policy Notice */}
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {website?.returnPolicyHeadline ??
                      'No Return / Exchange for Change of Mind'}
                  </p>
                  <p className="leading-relaxed text-amber-900/90">
                    No returns or exchanges for personal preference or wrong size/color selection.
                    Defective, damaged, wrong, counterfeit, or materially misrepresented products
                    remain covered under Indian consumer protection rules.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'return-policy' })}
                    className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900"
                  >
                    Read Full Return &amp; Refund Policy
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Specs & Reviews Tabs */}
      <section className="mt-16 border-t border-[#E6ECF5] pt-10">
        <div className="flex gap-8 border-b border-[#E6ECF5]">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`relative pb-3.5 text-sm font-semibold transition-colors ${
              activeTab === 'details' ? 'text-[#101828]' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            Specifications
            {activeTab === 'details' && (
              <motion.span
                layoutId="pdp-tab-indicator"
                transition={{ duration: 0.26, ease: LUXURY_EASE }}
                className="absolute bottom-0 inset-x-0 h-[2px] bg-[#101828]"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`relative pb-3.5 text-sm font-semibold transition-colors tabular-nums ${
              activeTab === 'reviews' ? 'text-[#101828]' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            Customer Reviews ({productReviews.length})
            {activeTab === 'reviews' && (
              <motion.span
                layoutId="pdp-tab-indicator"
                transition={{ duration: 0.26, ease: LUXURY_EASE }}
                className="absolute bottom-0 inset-x-0 h-[2px] bg-[#101828]"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qa')}
            className={`relative inline-flex items-center gap-1.5 pb-3.5 text-sm font-semibold transition-colors tabular-nums ${
              activeTab === 'qa' ? 'text-[#101828]' : 'text-[#667085] hover:text-[#101828]'
            }`}
          >
            <MessageCircleQuestion className="h-4 w-4" /> Q&amp;A ({productQuestions.length})
            {activeTab === 'qa' && (
              <motion.span
                layoutId="pdp-tab-indicator"
                transition={{ duration: 0.26, ease: LUXURY_EASE }}
                className="absolute bottom-0 inset-x-0 h-[2px] bg-[#101828]"
              />
            )}
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            className="mt-8"
          >
          {activeTab === 'details' ? (
            <div className="max-w-4xl space-y-6">
              {/* 1. Quick Highlights Grid + Bullet Points */}
              {(highlightGrid.length > 0 || highlightBullets.length > 0) && (
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 sm:p-6 space-y-5">
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#101828]">
                    <Sparkles className="h-3.5 w-3.5 text-[#2563FF]" /> Product Highlights
                  </h3>
                  {highlightGrid.length > 0 && (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 border-b border-[#EEF3FA] pb-5">
                      {highlightGrid.map((item, idx) => (
                        <div key={`${item.label}-${idx}`}>
                          <p className="text-[11px] font-medium text-[#667085]">{item.label}</p>
                          <p className="mt-0.5 text-sm font-semibold text-[#101828]">{item.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {highlightBullets.length > 0 && (
                    <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {highlightBullets.map((item, idx) => (
                        <li key={`${item}-${idx}`} className="flex items-start gap-2 text-sm text-[#344054]">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2563FF]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* 2. Size & Measurement Guide Table */}
              {displaySizeChart && displaySizeChart.rows.length > 0 && (
                <div
                  id="pdp-size-chart"
                  className="overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF5] bg-[#F8FAFC] px-5 sm:px-6 py-4">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#101828]">
                      <Ruler className="h-3.5 w-3.5 text-[#2563FF]" /> Size &amp; Measurement Guide
                    </h3>
                    <span className="text-[11px] font-medium text-[#667085]">
                      All measurements in {displaySizeChart.unit === 'cm' ? 'CM' : 'INCHES'}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                      <thead className="bg-white border-b border-[#EEF3FA] text-[#475467]">
                        <tr>
                          <th className="px-5 py-3 font-bold">Size</th>
                          {displaySizeChart.columns.map((col) => (
                            <th key={col} className="px-4 py-3 font-bold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF3FA]">
                        {displaySizeChart.rows.map((row) => {
                          const isSelected = selectedSize === row.size;
                          return (
                            <tr
                              key={row.size}
                              className={isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F8FAFC]'}
                            >
                              <td className="px-5 py-3 font-bold text-[#101828] whitespace-nowrap">
                                {row.size}
                              </td>
                              {displaySizeChart.columns.map((col) => (
                                <td
                                  key={col}
                                  className="px-4 py-3 font-mono-tabular text-[#344054] whitespace-nowrap"
                                >
                                  {row.values[col] || '—'}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. Formatted Product Description */}
              {displayDescription && (
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 sm:p-6 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#101828]">
                    Product Description
                  </h3>
                  <div className="space-y-3 text-sm leading-relaxed text-[#475467] whitespace-pre-line">
                    {displayDescription}
                  </div>
                </div>
              )}

              {/* 4. Fabric & Material / Colour Info / Package Contents / Wash Care */}
              {(formattedSections?.fabricAndMaterial ||
                activeProduct.material ||
                legacyParsed.fabricAndMaterial ||
                formattedSections?.colorInfo ||
                formattedSections?.packageContents ||
                activeProduct.packageContents ||
                formattedSections?.washCare ||
                activeProduct.careInstructions) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {(formattedSections?.fabricAndMaterial || activeProduct.material || legacyParsed.fabricAndMaterial) && (
                    <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Fabric &amp; Material
                      </h4>
                      <p className="text-sm leading-relaxed text-[#101828]">
                        {formattedSections?.fabricAndMaterial || activeProduct.material || legacyParsed.fabricAndMaterial}
                      </p>
                    </div>
                  )}
                  {(formattedSections?.colorInfo || designOnlyColors.length > 0) && (
                    <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Colour Information
                      </h4>
                      <p className="text-sm leading-relaxed text-[#101828]">
                        {formattedSections?.colorInfo ||
                          [
                            purchasableColors.length > 0 ? `Primary / selectable: ${purchasableColors.join(', ')}.` : '',
                            designOnlyColors.length > 0 ? `Print / design motifs: ${designOnlyColors.join(', ')}.` : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                      </p>
                    </div>
                  )}
                  {(formattedSections?.packageContents || activeProduct.packageContents || legacyParsed.packageContents) && (
                    <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-1.5">
                      <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        <Package className="h-3.5 w-3.5" /> Package Contents
                      </h4>
                      <p className="text-sm leading-relaxed text-[#101828]">
                        {formattedSections?.packageContents || activeProduct.packageContents || legacyParsed.packageContents}
                      </p>
                    </div>
                  )}
                  {(formattedSections?.washCare || activeProduct.careInstructions || legacyParsed.washCare) && (
                    <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Wash &amp; Care Instructions
                      </h4>
                      <p className="text-sm leading-relaxed text-[#101828]">
                        {formattedSections?.washCare || activeProduct.careInstructions || legacyParsed.washCare}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 5. Complete Specifications & Additional Details Table */}
              {combinedSpecs.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white">
                  <div className="border-b border-[#E6ECF5] bg-[#F8FAFC] px-5 sm:px-6 py-4">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#101828]">
                      <Info className="h-3.5 w-3.5 text-[#2563FF]" /> Specifications &amp; Additional Details
                    </h3>
                  </div>
                  <dl className="divide-y divide-[#EEF3FA]">
                    {combinedSpecs.map((spec, idx) => (
                      <div
                        key={`${spec.label}-${idx}`}
                        className="grid grid-cols-1 gap-1 px-5 sm:px-6 py-3.5 sm:grid-cols-3 sm:gap-4"
                      >
                        <dt className="text-xs font-medium text-[#667085]">{spec.label}</dt>
                        <dd className="text-sm font-medium text-[#101828] sm:col-span-2 break-words">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {/* 6. Additional Compliance / Info note (if provided) */}
              {formattedSections?.additionalInfo && (
                <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-5 space-y-1.5">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Additional Information
                  </h4>
                  <p className="text-xs leading-relaxed text-[#475467] whitespace-pre-line">
                    {formattedSections.additionalInfo}
                  </p>
                </div>
              )}

              {activeProduct.videoUrl && /^https?:\/\//i.test(activeProduct.videoUrl) && (
                <div className="rounded-2xl border border-[#E6ECF5] bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                    Product Video
                  </p>
                  <a
                    href={activeProduct.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-block text-sm font-medium text-[#2563FF] underline underline-offset-2 hover:text-[#1D4ED8]"
                  >
                    Watch Product Video
                  </a>
                </div>
              )}
            </div>
          ) : activeTab === 'reviews' ? (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                {productReviews.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                    No reviews yet. Be the first to share your feedback on this product.
                  </p>
                ) : (
                  productReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl border border-[#E6ECF5] bg-white p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#101828]">{rev.customerName}</p>
                          {rev.verifiedPurchase && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                              <BadgeCheck className="h-3 w-3" /> Verified Purchase
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[#667085] tabular-nums">{rev.date}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-0.5 text-[#2563FF]">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className="h-3.5 w-3.5"
                            fill={i < rev.rating ? 'currentColor' : 'none'}
                          />
                        ))}
                      </div>
                      {rev.title && (
                        <p className="mt-2.5 text-sm font-semibold text-[#101828]">{rev.title}</p>
                      )}
                      <p className="mt-1.5 text-sm leading-relaxed text-[#667085]">{rev.comment}</p>
                      {rev.adminReply && (
                        <div className="mt-3 rounded-xl bg-[#F5F8FC] border border-[#E6ECF5] px-4 py-2.5 text-xs text-[#475467]">
                          <span className="font-semibold text-[#2563FF]">VYRAAN Reply: </span>
                          {rev.adminReply}
                        </div>
                      )}
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => handleHelpful(rev.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6ECF5] px-2.5 py-1 text-[11px] font-semibold text-[#475467] hover:border-[#2563FF] hover:text-[#2563FF]"
                        >
                          <ThumbsUp className="h-3 w-3" /> Helpful ({rev.helpfulCount || 0})
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSubmitReview}
                className="self-start rounded-2xl border border-[#E6ECF5] bg-white p-6 lg:col-span-5 space-y-4"
              >
                <h3 className="text-base font-semibold text-[#101828]">Write a Review</h3>
                {!isSignedIn && (
                  <p className="rounded-xl border border-blue-100 bg-[#EFF6FF] px-3 py-2 text-xs text-[#1D4ED8]">
                    Sign in with Google from Account to submit a verified review.
                  </p>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#667085]">Rating</label>
                  <div className="mt-1.5 flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRevRating(num)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                          revRating === num
                            ? 'border-[#101828] bg-[#101828] text-white'
                            : 'border-[#E6ECF5] bg-white text-[#667085]'
                        }`}
                      >
                        {num}★
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#667085]">Review Title (optional)</label>
                  <input
                    type="text"
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="e.g. Great build quality"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm focus:border-[#101828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#667085]">Comment</label>
                  <textarea
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share your thoughts on quality, fit, or finish..."
                    className="mt-1 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] p-3.5 text-sm focus:border-[#101828] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingRev}
                  className="btn-luxury-sweep w-full rounded-xl bg-[#101828] py-3 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
                >
                  {submittingRev ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            </div>
          ) : null}

          {activeTab === 'qa' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                {productQuestions.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#E6ECF5] bg-white p-10 text-center text-sm text-[#667085]">
                    No questions asked yet for this product. Ask anything below!
                  </p>
                ) : (
                  productQuestions.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E6ECF5] bg-white p-6 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-4 text-xs text-[#667085]">
                        <span className="font-semibold text-[#101828]">{item.customerName}</span>
                        <span className="tabular-nums">{item.date}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#101828]">Q: {item.question}</p>
                      {item.answer ? (
                        <p className="rounded-xl bg-[#F5F8FC] px-4 py-2.5 text-sm text-[#475467]">
                          <span className="font-semibold text-[#2563FF]">
                            A{item.answeredBy ? ` (${item.answeredBy})` : ''}:{' '}
                          </span>
                          {item.answer}
                        </p>
                      ) : (
                        <p className="text-xs italic text-[#98A2B3]">Awaiting team response</p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSubmitQuestion}
                className="self-start rounded-2xl border border-[#E6ECF5] bg-white p-6 lg:col-span-5 space-y-4"
              >
                <h3 className="text-base font-semibold text-[#101828]">Ask a Question</h3>
                <div>
                  <label className="block text-xs font-medium text-[#667085]">Your Name</label>
                  <input
                    type="text"
                    value={qName}
                    onChange={(e) => setQName(e.target.value)}
                    placeholder="e.g. Rohan Mehta"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] px-3.5 text-sm focus:border-[#101828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#667085]">Your Question</label>
                  <textarea
                    rows={3}
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Ask about material, dimensions, warranty, or compatibility..."
                    className="mt-1 w-full rounded-xl border border-[#E6ECF5] bg-[#F5F8FC] p-3.5 text-sm focus:border-[#101828] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingQ}
                  className="btn-luxury-sweep w-full rounded-xl bg-[#101828] py-3 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
                >
                  {submittingQ ? 'Posting...' : 'Post Question'}
                </button>
              </form>
            </div>
          )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Frequently Bought Together Bundle */}
      {fbtProducts.length > 0 && (
        <section className="mt-16 rounded-3xl border border-[#DCE7FB] bg-[#F5F8FC] p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563FF]">Bundle &amp; Save Time</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#101828]">
                Frequently Bought Together
              </h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 rounded-2xl border border-[#E6ECF5] bg-white p-2.5">
                  <ProductArtwork src={activeProduct.image} alt={activeProduct.name} artworkKey={activeProduct.artworkKey} className="h-12 w-12 rounded-xl" />
                  <div className="max-w-[140px]">
                    <p className="truncate text-xs font-semibold text-[#101828]">{activeProduct.name}</p>
                    <p className="text-xs font-bold text-[#2563FF] tabular-nums">{formatINR(activeProduct.price)}</p>
                  </div>
                </div>
                {fbtProducts.map((fp) => (
                  <label
                    key={fp.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-2xl border p-2.5 transition-colors ${
                      fbtSelected[fp.id] ? 'border-[#2563FF] bg-white' : 'border-[#E6ECF5] bg-white/60 opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(fbtSelected[fp.id])}
                      onChange={(e) => setFbtSelected((prev) => ({ ...prev, [fp.id]: e.target.checked }))}
                      className="h-4 w-4 accent-[#2563FF]"
                    />
                    <ProductArtwork src={fp.image} alt={fp.name} artworkKey={fp.artworkKey} className="h-12 w-12 rounded-xl" />
                    <div className="max-w-[140px]">
                      <p className="truncate text-xs font-semibold text-[#101828]">{fp.name}</p>
                      <p className="text-xs font-bold text-[#2563FF] tabular-nums">{formatINR(fp.price)}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            <div className="shrink-0 space-y-2 lg:text-right">
              <p className="text-xs text-[#667085]">Bundle total</p>
              <p className="text-2xl font-bold text-[#101828] tabular-nums">
                {formatINR(
                  activeProduct.price + fbtProducts.reduce((sum, fp) => sum + (fbtSelected[fp.id] ? fp.price : 0), 0)
                )}
              </p>
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddBundle}
                className="btn-luxury-sweep inline-flex items-center gap-2 rounded-xl bg-[#2563FF] px-6 py-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" /> Add Selected to Bag
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-[#E6ECF5] pt-14">
          <h2 className="font-display text-3xl font-medium text-[#101828] sm:text-4xl">
            You May Also Like
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item, idx) => (
              <ProductCard
                key={item.id}
                product={item}
                staggerIndex={idx}
                categoryName={categoryMap.get(item.categoryId)}
                wishlisted={wishlist.includes(item.id)}
                onSelect={() => {
                  onNavigate({ view: 'product', productId: item.id });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onAddToCart={() => onAddToCart(item.id, 1)}
                onToggleWishlist={() => onToggleWishlist(item.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewedProducts.length > 0 && (
        <section className="mt-16 border-t border-[#E6ECF5] pt-12">
          <h2 className="font-display text-2xl font-medium text-[#101828]">Recently Viewed</h2>
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {recentlyViewedProducts.map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => {
                  onNavigate({ view: 'product', productId: rp.id });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center gap-3 rounded-2xl border border-[#E6ECF5] bg-white p-3 text-left hover:border-[#2563FF]/50"
              >
                <ProductArtwork src={rp.image} alt={rp.name} artworkKey={rp.artworkKey} className="h-14 w-16 shrink-0 rounded-xl bg-[#F5F8FC]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#101828]">{rp.name}</p>
                  <p className="mt-0.5 text-xs font-bold text-[#2563FF] tabular-nums">{formatINR(rp.price)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Fullscreen Image Zoom Lightbox */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom preview"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white" onClick={(e) => e.stopPropagation()}>
            <ProductArtwork
              src={activeMedia.src}
              alt={activeProduct.name}
              artworkKey={activeProduct.artworkKey}
              className="max-h-[85vh] w-auto"
              imgClassName="max-h-[85vh] w-auto object-contain"
            />
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Buy Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-[#E6ECF5] glass-light px-4 py-3 lg:hidden">
        <div>
          <p className="text-[11px] text-[#667085] line-clamp-1">{activeProduct.name}</p>
          <p className="text-base font-bold text-[#101828] tabular-nums">
            {formatINR(activeProduct.price)}
          </p>
        </div>
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleAdd}
          className={`shrink-0 rounded-full px-6 py-2.5 text-xs font-semibold ${
            outOfStock
              ? 'bg-[#E6ECF5] text-[#667085]'
              : addedAnim
              ? 'bg-[#15803D] text-white'
              : 'bg-[#101828] text-white'
          }`}
        >
          {outOfStock ? 'Out of Stock' : addedAnim ? 'Added ✓' : 'Add to Bag'}
        </button>
      </div>
    </div>
  );
}
