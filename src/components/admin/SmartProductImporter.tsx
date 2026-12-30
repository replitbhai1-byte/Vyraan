import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  type ImportImageDTO,
  type ImportJobDetailDTO,
  type ImportJobSummaryDTO,
  type ImportSourceDTO,
  type ImportedProductDataDTO,
  type ImportedVariantDTO,
} from '../../services/api';
import type { Category } from '../../types';

interface SmartProductImporterProps {
  categories: Category[];
  initialTab?: 'single' | 'bulk' | 'history';
  onClose: () => void;
  onPublished: (productId: string) => void;
  onNotify: (msg: string) => void;
}

const STAGE_STEPS = [
  'Validating URL',
  'Checking source support',
  'Fetching product page',
  'Extracting product information',
  'Extracting variants',
  'Retrieving product images',
  'Processing images',
  'Preparing preview',
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'published':
    case 'completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'partial':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'failed':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    case 'processing':
    case 'queued':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function SmartProductImporter({
  categories,
  initialTab = 'single',
  onClose,
  onPublished,
  onNotify,
}: SmartProductImporterProps) {
  const [tab, setTab] = useState<'single' | 'bulk' | 'history'>(initialTab);
  const [sources, setSources] = useState<ImportSourceDTO[]>([]);
  const [envStatus, setEnvStatus] = useState<{
    geminiAiFormattingConfigured: boolean;
    amazonPaApiConfigured: boolean;
  }>({ geminiAiFormattingConfigured: false, amazonPaApiConfigured: false });

  // Single URL state
  const [urlInput, setUrlInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeJob, setActiveJob] = useState<ImportJobDetailDTO | null>(null);
  const [inlineError, setInlineError] = useState('');
  const pollRef = useRef<number | null>(null);

  // Bulk import state
  const [bulkText, setBulkText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [bulkJobs, setBulkJobs] = useState<ImportJobSummaryDTO[]>([]);
  const [bulkRejected, setBulkRejected] = useState<{ url: string; reason: string }[]>([]);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkRightsConfirmed, setBulkRightsConfirmed] = useState(false);
  const [bulkPublishing, setBulkPublishing] = useState(false);

  // History state
  const [historyJobs, setHistoryJobs] = useState<ImportJobSummaryDTO[]>([]);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [historyLoading, setHistoryLoading] = useState(false);

  // Preview Editor state
  const [editData, setEditData] = useState<ImportedProductDataDTO | null>(null);
  const [editImages, setEditImages] = useState<ImportImageDTO[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [vyraanMrp, setVyraanMrp] = useState('');
  const [vyraanPrice, setVyraanPrice] = useState('');
  const [vyraanStock, setVyraanStock] = useState('');
  const [publishStatus, setPublishStatus] = useState<'Published' | 'Draft'>('Published');
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [manualImgUrl, setManualImgUrl] = useState('');
  const [addingImage, setAddingImage] = useState(false);
  const [newSpecLabel, setNewSpecLabel] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [newVariantColor, setNewVariantColor] = useState('');
  const [newVariantSize, setNewVariantSize] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [keywordsDraft, setKeywordsDraft] = useState('');
  const [highlightsDraft, setHighlightsDraft] = useState('');
  const [keyFeaturesDraft, setKeyFeaturesDraft] = useState('');

  const hydrateEditor = useCallback((detail: ImportJobDetailDTO) => {
    setActiveJob(detail);
    if (detail.data) {
      setEditData(detail.data);
      setVyraanMrp(detail.data.vyraanMrp !== null && detail.data.vyraanMrp !== undefined ? String(detail.data.vyraanMrp) : '');
      setVyraanPrice(detail.data.vyraanPrice !== null && detail.data.vyraanPrice !== undefined ? String(detail.data.vyraanPrice) : '');
      setVyraanStock(detail.data.vyraanStock !== null && detail.data.vyraanStock !== undefined ? String(detail.data.vyraanStock) : '');
      setTagsDraft((detail.data.tags || []).join(', '));
      setKeywordsDraft((detail.data.keywords || []).join(', '));
      setHighlightsDraft((detail.data.highlights || []).join('\n'));
      setKeyFeaturesDraft((detail.data.keyFeatures || []).join('\n'));
    } else {
      setEditData(null);
    }
    setEditImages(detail.images || []);
    setRightsConfirmed(Boolean(detail.job.rightsConfirmed));
  }, []);

  const loadSources = useCallback(async () => {
    try {
      const res = await api.importSources();
      setSources(res.sources);
      setEnvStatus(res.envStatus);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await api.importJobs({ status: historyFilter, limit: 60 });
      setHistoryJobs(res.jobs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load import history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [historyFilter, onNotify]);

  const loadBulkBatch = useCallback(async (batchId: string) => {
    if (!batchId) return;
    try {
      const res = await api.importJobs({ batchId, limit: 30 });
      setBulkJobs(res.jobs);
    } catch {
      // silent during polling
    }
  }, []);

  useEffect(() => {
    void loadSources();
    void loadHistory();
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [loadSources, loadHistory]);

  useEffect(() => {
    if (tab === 'history') void loadHistory();
  }, [tab, loadHistory]);

  // Poll active single job while queued/processing
  useEffect(() => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (!activeJob) return;
    const isActive = activeJob.job.status === 'queued' || activeJob.job.status === 'processing';
    if (!isActive) return;

    pollRef.current = window.setInterval(async () => {
      try {
        const next = await api.importJobDetail(activeJob.job.id);
        hydrateEditor(next);
        if (next.job.status !== 'queued' && next.job.status !== 'processing') {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null;
          void loadHistory();
        }
      } catch {
        // retry next tick
      }
    }, 750);

    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [activeJob?.job.id, activeJob?.job.status, hydrateEditor, loadHistory]);

  // Poll bulk batch queue while any row is queued/processing
  useEffect(() => {
    if (!bulkBatchId) return;
    const anyRunning = bulkJobs.some((j) => j.status === 'queued' || j.status === 'processing');
    if (!anyRunning && bulkJobs.length > 0) return;

    const timer = window.setInterval(() => {
      void loadBulkBatch(bulkBatchId);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [bulkBatchId, bulkJobs, loadBulkBatch]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text.trim());
        setInlineError('');
      }
    } catch {
      onNotify('Clipboard permission denied. Paste manually using Ctrl+V / Cmd+V.');
    }
  };

  const handleStartSingleImport = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      setInlineError('Please paste a product URL first.');
      return;
    }
    setInlineError('');
    setSubmitting(true);
    try {
      const started = await api.importFromUrl(cleaned, false);
      hydrateEditor(started);
      void loadHistory();
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Unable to start import.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    try {
      const detail = await api.importRetry(jobId);
      hydrateEditor(detail);
      setTab('single');
      onNotify('Import retry started.');
      void loadHistory();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Retry failed.');
    }
  };

  const handleOpenPreview = async (jobId: string) => {
    try {
      const detail = await api.importJobDetail(jobId);
      hydrateEditor(detail);
      setTab('single');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load import job.');
    }
  };

  const buildDraftPayload = () => {
    if (!editData) return null;
    const mrpVal = vyraanMrp.trim() === '' ? null : Math.max(0, Math.floor(Number(vyraanMrp)));
    const priceVal = vyraanPrice.trim() === '' ? null : Math.max(0, Math.floor(Number(vyraanPrice)));
    const stockVal = vyraanStock.trim() === '' ? null : Math.max(0, Math.floor(Number(vyraanStock)));
    return {
      title: editData.title,
      brand: editData.brand,
      model: editData.model,
      sku: editData.sku,
      barcode: editData.barcode,
      shortDescription: editData.shortDescription,
      fullDescription: editData.fullDescription,
      highlights: highlightsDraft.split('\n').map((s) => s.trim()).filter(Boolean),
      keyFeatures: keyFeaturesDraft.split('\n').map((s) => s.trim()).filter(Boolean),
      specifications: editData.specifications,
      suggestedCategoryId: editData.suggestedCategoryId,
      suggestedCategoryName:
        categories.find((c) => c.id === editData.suggestedCategoryId)?.name || editData.suggestedCategoryName,
      suggestedSubcategory: editData.suggestedSubcategory,
      tags: tagsDraft.split(',').map((s) => s.trim()).filter(Boolean),
      keywords: keywordsDraft.split(',').map((s) => s.trim()).filter(Boolean),
      vyraanMrp: Number.isFinite(mrpVal as number) ? mrpVal : null,
      vyraanPrice: Number.isFinite(priceVal as number) ? priceVal : null,
      vyraanStock: Number.isFinite(stockVal as number) ? stockVal : null,
      variantsJson: editData.variantsJson,
      manufacturer: editData.manufacturer,
      countryOfOrigin: editData.countryOfOrigin,
      material: editData.material,
      careInstructions: editData.careInstructions,
      warrantyInfo: editData.warrantyInfo,
      packageContents: editData.packageContents,
      dimensions: editData.dimensions,
      weight: editData.weight,
      shippingInfo: editData.shippingInfo,
      rightsConfirmed,
      images: editImages.map((im, idx) => ({
        id: im.id,
        altText: im.altText,
        imageType: im.isMain ? 'main' : im.imageType || 'gallery',
        variantLabel: im.variantLabel,
        sortOrder: idx,
        isMain: im.isMain,
        removed: im.removed,
      })),
    };
  };

  const handleSaveDraft = async () => {
    if (!activeJob) return;
    const payload = buildDraftPayload();
    if (!payload) return;
    setSavingDraft(true);
    try {
      const updated = await api.importSaveDraft(activeJob.job.id, payload);
      hydrateEditor(updated);
      onNotify('Draft edits saved to PostgreSQL.');
      void loadHistory();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save draft edits.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (!activeJob || !editData) return;
    const mrpNum = Number(vyraanMrp);
    const priceNum = Number(vyraanPrice);
    const stockNum = Number(vyraanStock);

    if (!vyraanMrp.trim() || !Number.isFinite(mrpNum) || mrpNum <= 0) {
      onNotify('Enter VYRAAN MRP (must be greater than ₹0).');
      return;
    }
    if (!vyraanPrice.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      onNotify('Enter VYRAAN Selling Price (must be greater than ₹0).');
      return;
    }
    if (priceNum > mrpNum) {
      onNotify('VYRAAN Selling Price cannot exceed VYRAAN MRP.');
      return;
    }
    if (vyraanStock.trim() === '' || !Number.isFinite(stockNum) || stockNum < 0) {
      onNotify('Enter Available Stock Quantity (0 or more).');
      return;
    }
    if (!rightsConfirmed) {
      onNotify('Please confirm permission/authorization to use these images and details.');
      return;
    }

    setPublishing(true);
    try {
      const draftPayload = buildDraftPayload();
      if (draftPayload) {
        await api.importSaveDraft(activeJob.job.id, draftPayload);
      }
      const res = await api.importPublish(activeJob.job.id, {
        vyraanMrp: Math.floor(mrpNum),
        vyraanPrice: Math.floor(priceNum),
        vyraanStock: Math.floor(stockNum),
        rightsConfirmed: true,
        status: publishStatus,
      });
      onNotify(`Published "${res.product.name}" (${res.product.sku}) to VYRAAN store!`);
      const refreshed = await api.importJobDetail(activeJob.job.id);
      hydrateEditor(refreshed);
      void loadHistory();
      onPublished(res.product.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish product.');
    } finally {
      setPublishing(false);
    }
  };

  // Image gallery actions
  const activeImages = useMemo(
    () => editImages.filter((im) => !im.removed),
    [editImages]
  );

  const handleSetMainImage = (imgId: number) => {
    setEditImages((prev) =>
      prev.map((im) => ({
        ...im,
        isMain: im.id === imgId,
        imageType: im.id === imgId ? 'main' : im.imageType === 'main' ? 'gallery' : im.imageType,
      }))
    );
  };

  const handleMoveImage = (imgId: number, dir: -1 | 1) => {
    setEditImages((prev) => {
      const actives = prev.filter((i) => !i.removed);
      const removed = prev.filter((i) => i.removed);
      const idx = actives.findIndex((i) => i.id === imgId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= actives.length) return prev;
      const copy = [...actives];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return [...copy.map((c, i) => ({ ...c, sortOrder: i })), ...removed];
    });
  };

  const handleRemoveImage = async (imgId: number) => {
    if (!activeJob) return;
    try {
      await api.importRemoveImage(activeJob.job.id, imgId);
      const refreshed = await api.importJobDetail(activeJob.job.id);
      setEditImages(refreshed.images);
      onNotify('Image removed from preview.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove image.');
    }
  };

  const handleUploadImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeJob) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Image file must be smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setAddingImage(true);
      try {
        await api.importAddImage(activeJob.job.id, {
          base64Data: reader.result,
          altText: editData?.title || file.name,
        });
        const refreshed = await api.importJobDetail(activeJob.job.id);
        setEditImages(refreshed.images);
        onNotify('Image uploaded and optimized in PostgreSQL storage.');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Upload failed.');
      } finally {
        setAddingImage(false);
        e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddImageByUrl = async () => {
    if (!activeJob || !manualImgUrl.trim()) return;
    setAddingImage(true);
    try {
      await api.importAddImage(activeJob.job.id, {
        imageUrl: manualImgUrl.trim(),
        altText: editData?.title || '',
      });
      setManualImgUrl('');
      const refreshed = await api.importJobDetail(activeJob.job.id);
      setEditImages(refreshed.images);
      onNotify('Image fetched, verified, and stored permanently.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to fetch image URL.');
    } finally {
      setAddingImage(false);
    }
  };

  // Bulk URL & CSV Handlers
  const handleCsvUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const urls: string[] = [];
      for (const line of lines) {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const match = cols.find((c) => /^https?:\/\//i.test(c));
        if (match) urls.push(match);
      }
      if (urls.length === 0) {
        onNotify('No HTTP/HTTPS product URLs found in CSV file.');
        return;
      }
      setBulkText((prev) => [prev.trim(), ...urls].filter(Boolean).join('\n'));
      onNotify(`Loaded ${urls.length} URL(s) from CSV.`);
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleStartBulk = async () => {
    const urls = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      onNotify('Paste at least one product URL or upload a CSV.');
      return;
    }
    setBulkSubmitting(true);
    setBulkRejected([]);
    try {
      const res = await api.importBulkUrls(urls.slice(0, 25));
      setBulkBatchId(res.batchId);
      setBulkRejected(res.rejected);
      setSelectedBulkIds([]);
      onNotify(`Queued ${res.queuedCount} product URL(s) for extraction.`);
      await loadBulkBatch(res.batchId);
      void loadHistory();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleBulkPublish = async () => {
    if (selectedBulkIds.length === 0) return;
    if (!bulkRightsConfirmed) {
      onNotify('Confirm image/content usage permission before bulk publishing.');
      return;
    }
    setBulkPublishing(true);
    try {
      const res = await api.importBulkPublish(selectedBulkIds, true);
      const okCount = res.results.filter((r) => r.ok).length;
      const failCount = res.results.length - okCount;
      onNotify(`Published ${okCount} product(s)${failCount ? `, ${failCount} skipped (missing MRP/Price/Stock)` : ''}.`);
      setSelectedBulkIds([]);
      if (bulkBatchId) await loadBulkBatch(bulkBatchId);
      void loadHistory();
      if (okCount > 0) onPublished(res.results.find((r) => r.ok)?.productId || '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk publish failed.');
    } finally {
      setBulkPublishing(false);
    }
  };

  const selectedCatObj = categories.find((c) => c.id === editData?.suggestedCategoryId);
  const discountPreview =
    Number(vyraanMrp) > 0 && Number(vyraanPrice) > 0 && Number(vyraanPrice) <= Number(vyraanMrp)
      ? Math.round(((Number(vyraanMrp) - Number(vyraanPrice)) / Number(vyraanMrp)) * 100)
      : null;

  return (
    <div className="space-y-6 animate-vyraan-in">
      {/* Top Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onClose}
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#667085] hover:text-[#101828] dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Products
          </button>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-white">
            Smart Product Importer
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-slate-400">
            Extract permitted product details and images straight into PostgreSQL storage. You only enter VYRAAN MRP, Selling Price, and Stock.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> SSRF & MIME Guard Active
          </span>
          {envStatus.geminiAiFormattingConfigured && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" /> AI Formatting Ready
            </span>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6ECF5] dark:border-slate-800 pb-3">
        {(
          [
            { id: 'single', label: 'Import From URL', icon: Link2 },
            { id: 'bulk', label: 'Bulk URL / CSV Import', icon: FileSpreadsheet },
            { id: 'history', label: `Import History (${historyJobs.length})`, icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-[#2563FF] text-white shadow-sm'
                  : 'border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#475569] dark:text-slate-300 hover:border-[#2563FF]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: SINGLE URL IMPORT ==================== */}
      {tab === 'single' && (
        <div className="space-y-6">
          {/* URL Input Card */}
          <form
            onSubmit={handleStartSingleImport}
            className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="importer-url" className="text-sm font-semibold text-[#101828] dark:text-white">
                External Product URL
              </label>
              <span className="text-[11px] text-[#667085] dark:text-slate-400">
                Public HTTPS/HTTP pages · Shopify · WooCommerce · Brand & Supplier Sites
              </span>
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]" />
                <input
                  id="importer-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (inlineError) setInlineError('');
                  }}
                  placeholder="https://example-store.com/products/merino-crewneck-sweater"
                  className="h-12 w-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 pl-10 pr-10 text-sm text-[#101828] dark:text-white focus:border-[#2563FF] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2563FF]/20"
                />
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setInlineError('');
                    }}
                    aria-label="Clear URL"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#667085] hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-xs font-semibold text-[#101828] dark:text-white hover:border-[#2563FF]"
                >
                  <ClipboardPaste className="h-4 w-4" /> Paste Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput('');
                    setInlineError('');
                  }}
                  className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-medium text-[#667085] hover:text-[#101828] dark:text-slate-300"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#2563FF] px-6 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
                  {submitting ? 'Starting…' : 'Import Product'}
                </button>
              </div>
            </div>

            {inlineError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{inlineError}</span>
              </div>
            )}
          </form>

          {/* Real Backend Progress & Diagnostics */}
          {activeJob && (
            <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {activeJob.job.status === 'processing' || activeJob.job.status === 'queued' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#2563FF] shrink-0" />
                  ) : activeJob.job.status === 'completed' || activeJob.job.status === 'published' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  ) : activeJob.job.status === 'partial' ? (
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#101828] dark:text-white">
                        {activeJob.job.currentStage}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass(activeJob.job.status)}`}>
                        {activeJob.job.status}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#667085] dark:text-slate-400">
                      {activeJob.job.domain} · {activeJob.job.extractionMethod || 'detecting…'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono-tabular font-semibold text-[#101828] dark:text-white">
                    {activeJob.job.extractedFieldsCount} fields extracted
                  </span>
                  <span className="font-mono-tabular text-[#667085]">
                    {activeJob.job.imageCount} image(s) stored
                  </span>
                  {activeJob.job.status !== 'published' && activeJob.job.status !== 'processing' && (
                    <button
                      type="button"
                      onClick={() => handleRetryJob(activeJob.job.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:border-[#2563FF]"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry
                    </button>
                  )}
                </div>
              </div>

              {/* Real Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF3FA] dark:bg-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeJob.job.status === 'failed'
                      ? 'bg-rose-500'
                      : activeJob.job.status === 'partial'
                        ? 'bg-amber-500'
                        : activeJob.job.status === 'completed' || activeJob.job.status === 'published'
                          ? 'bg-emerald-500'
                          : 'bg-[#2563FF]'
                  }`}
                  style={{ width: `${activeJob.job.progressPercent}%` }}
                />
              </div>

              {/* Step Pills */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8 text-[10px]">
                {STAGE_STEPS.map((st, idx) => {
                  const pctMark = Math.round(((idx + 1) / STAGE_STEPS.length) * 100);
                  const reached = activeJob.job.progressPercent >= pctMark || activeJob.job.currentStage === st;
                  const active = activeJob.job.currentStage === st && activeJob.job.status === 'processing';
                  return (
                    <div
                      key={st}
                      className={`rounded-lg border px-2 py-1.5 text-center leading-tight ${
                        active
                          ? 'border-[#2563FF] bg-[#EFF6FF] font-semibold text-[#2563FF] dark:bg-blue-950/50'
                          : reached && activeJob.job.status !== 'failed'
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                            : 'border-[#E6ECF5] dark:border-slate-800 text-[#94A3B8]'
                      }`}
                    >
                      {st}
                    </div>
                  );
                })}
              </div>

              {activeJob.job.errorSummary && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                    activeJob.job.status === 'failed'
                      ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">{activeJob.job.errorSummary}</p>
                    {activeJob.errors.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                        {activeJob.errors.slice(0, 4).map((er) => (
                          <li key={er.id}>
                            <span className="font-mono">{er.errorCode}</span>: {er.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {activeJob.job.missingFields.length > 0 && activeJob.job.status !== 'failed' && (
                <p className="text-[11px] text-[#667085] dark:text-slate-400">
                  <span className="font-semibold text-[#101828] dark:text-slate-200">Not provided by source:</span>{' '}
                  {activeJob.job.missingFields.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Complete Editable Product Preview */}
          {activeJob && editData && activeJob.job.status !== 'processing' && activeJob.job.status !== 'queued' && (
            <div className="space-y-5">
              {/* 3 REQUIRED MANUAL FIELDS BANNER */}
              <div className="rounded-2xl border-2 border-[#2563FF] bg-[#F0F6FF] dark:bg-blue-950/30 p-5 space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#101828] dark:text-white">
                      Step 2: Enter Only Your 3 Required VYRAAN Values
                    </h2>
                    <p className="text-xs text-[#475569] dark:text-slate-300">
                      Source prices are displayed separately and are never automatically copied as VYRAAN pricing.
                    </p>
                  </div>
                  {discountPreview !== null && (
                    <span className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white tabular-nums self-start sm:self-auto">
                      {discountPreview}% OFF on VYRAAN
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <div>
                    <label className="block text-xs font-bold text-[#101828] dark:text-white">
                      1. VYRAAN MRP (₹) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={vyraanMrp}
                      onChange={(e) => setVyraanMrp(e.target.value)}
                      placeholder="Enter MRP in ₹"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#2563FF]/50 bg-white dark:bg-slate-900 px-3 text-sm font-semibold font-mono-tabular text-[#101828] dark:text-white focus:border-[#2563FF] focus:outline-none focus:ring-2 focus:ring-[#2563FF]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#101828] dark:text-white">
                      2. VYRAAN Selling Price (₹) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={vyraanPrice}
                      onChange={(e) => setVyraanPrice(e.target.value)}
                      placeholder="Enter Selling Price"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#2563FF]/50 bg-white dark:bg-slate-900 px-3 text-sm font-semibold font-mono-tabular text-[#101828] dark:text-white focus:border-[#2563FF] focus:outline-none focus:ring-2 focus:ring-[#2563FF]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#101828] dark:text-white">
                      3. Available Stock Qty *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={vyraanStock}
                      onChange={(e) => setVyraanStock(e.target.value)}
                      placeholder="Enter Stock Qty"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#2563FF]/50 bg-white dark:bg-slate-900 px-3 text-sm font-semibold font-mono-tabular text-[#101828] dark:text-white focus:border-[#2563FF] focus:outline-none focus:ring-2 focus:ring-[#2563FF]/25"
                    />
                  </div>
                  {/* Separate Source Price Reference */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 p-3 text-xs">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#667085]">
                      Source Price (Reference Only)
                    </p>
                    <div className="mt-1.5 space-y-0.5 font-mono-tabular text-[#101828] dark:text-slate-200">
                      <p>MRP: {editData.sourceMrp ? `${editData.sourceCurrency || ''} ${editData.sourceMrp}` : 'Not provided'}</p>
                      <p>Price: {editData.sourcePrice ? `${editData.sourceCurrency || ''} ${editData.sourcePrice}` : 'Not provided'}</p>
                      {editData.sourceDiscount && <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{editData.sourceDiscount}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Grid */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Left Column: Product Identity & Specs Editor */}
                <div className="xl:col-span-7 space-y-5">
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#101828] dark:text-white">Product Identity & Category</h3>
                      <a
                        href={activeJob.job.normalizedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563FF] hover:underline"
                      >
                        Open Source URL <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="font-medium text-[#667085]">Product Title</label>
                        <input
                          value={editData.title}
                          onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-sm text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Brand</label>
                        <input
                          value={editData.brand}
                          onChange={(e) => setEditData({ ...editData, brand: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Model</label>
                        <input
                          value={editData.model}
                          onChange={(e) => setEditData({ ...editData, model: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">SKU</label>
                        <input
                          value={editData.sku}
                          onChange={(e) => setEditData({ ...editData, sku: e.target.value })}
                          placeholder="Auto-generated if blank"
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 font-mono-tabular text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Barcode / GTIN</label>
                        <input
                          value={editData.barcode}
                          onChange={(e) => setEditData({ ...editData, barcode: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 font-mono-tabular text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">VYRAAN Category</label>
                        <select
                          value={editData.suggestedCategoryId}
                          onChange={(e) => {
                            const next = categories.find((c) => c.id === e.target.value);
                            setEditData({
                              ...editData,
                              suggestedCategoryId: e.target.value,
                              suggestedCategoryName: next?.name || '',
                              suggestedSubcategory: next?.subcategories[0] || 'General',
                            });
                          }}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Subcategory</label>
                        <select
                          value={editData.suggestedSubcategory}
                          onChange={(e) => setEditData({ ...editData, suggestedSubcategory: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        >
                          {(selectedCatObj?.subcategories || ['General']).map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="font-medium text-[#667085]">Short Description</label>
                      <textarea
                        rows={2}
                        value={editData.shortDescription}
                        onChange={(e) => setEditData({ ...editData, shortDescription: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 p-2.5 text-[#101828] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-[#667085]">Full Description</label>
                      <textarea
                        rows={5}
                        value={editData.fullDescription}
                        onChange={(e) => setEditData({ ...editData, fullDescription: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 p-2.5 text-[#101828] dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="font-medium text-[#667085]">Product Highlights (one per line)</label>
                        <textarea
                          rows={4}
                          value={highlightsDraft}
                          onChange={(e) => setHighlightsDraft(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 p-2.5 text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Key Features (one per line)</label>
                        <textarea
                          rows={4}
                          value={keyFeaturesDraft}
                          onChange={(e) => setKeyFeaturesDraft(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 p-2.5 text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Tags (comma separated)</label>
                        <input
                          value={tagsDraft}
                          onChange={(e) => setTagsDraft(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-medium text-[#667085]">Search Keywords (comma separated)</label>
                        <input
                          value={keywordsDraft}
                          onChange={(e) => setKeywordsDraft(e.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3 text-[#101828] dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Additional Attributes & Compliance */}
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[#101828] dark:text-white">
                      Additional Product Details
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(
                        [
                          ['manufacturer', 'Manufacturer'],
                          ['countryOfOrigin', 'Country of Origin'],
                          ['material', 'Material'],
                          ['warrantyInfo', 'Warranty Information'],
                          ['careInstructions', 'Care Instructions'],
                          ['packageContents', 'Package Contents'],
                          ['dimensions', 'Product Dimensions'],
                          ['weight', 'Weight'],
                          ['shippingInfo', 'Shipping Information'],
                        ] as const
                      ).map(([key, label]) => (
                        <div key={key}>
                          <label className="font-medium text-[#667085]">{label}</label>
                          <input
                            value={editData[key] || ''}
                            onChange={(e) => setEditData({ ...editData, [key]: e.target.value })}
                            placeholder="Not extracted"
                            className="mt-1 h-8 w-full rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5 text-[#101828] dark:text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Specifications Editor */}
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[#101828] dark:text-white">
                      Specifications ({editData.specifications.length})
                    </h3>
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {editData.specifications.map((sp, idx) => (
                        <div key={`${sp.label}-${idx}`} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
                          <input
                            value={sp.label}
                            onChange={(e) => {
                              const copy = [...editData.specifications];
                              copy[idx] = { ...copy[idx], label: e.target.value };
                              setEditData({ ...editData, specifications: copy });
                            }}
                            className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5"
                          />
                          <input
                            value={sp.value}
                            onChange={(e) => {
                              const copy = [...editData.specifications];
                              copy[idx] = { ...copy[idx], value: e.target.value };
                              setEditData({ ...editData, specifications: copy });
                            }}
                            className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditData({
                                ...editData,
                                specifications: editData.specifications.filter((_, i) => i !== idx),
                              })
                            }
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        placeholder="Label (e.g., Fabric GSM)"
                        value={newSpecLabel}
                        onChange={(e) => setNewSpecLabel(e.target.value)}
                        className="h-8 flex-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5"
                      />
                      <input
                        placeholder="Value"
                        value={newSpecValue}
                        onChange={(e) => setNewSpecValue(e.target.value)}
                        className="h-8 flex-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSpecLabel.trim() || !newSpecValue.trim()) return;
                          setEditData({
                            ...editData,
                            specifications: [
                              ...editData.specifications,
                              { label: newSpecLabel.trim(), value: newSpecValue.trim() },
                            ],
                          });
                          setNewSpecLabel('');
                          setNewSpecValue('');
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#101828] px-3 font-semibold text-white"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                  </div>

                  {/* Variants Editor */}
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[#101828] dark:text-white flex items-center gap-1.5">
                      <Layers className="h-4 w-4 text-[#2563FF]" /> Variants ({editData.variantsJson.length})
                    </h3>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {editData.variantsJson.map((v: ImportedVariantDTO, idx) => (
                        <div key={`${v.label}-${idx}`} className="grid grid-cols-[1.4fr_1fr_1fr_auto] gap-2">
                          <input
                            value={v.label}
                            onChange={(e) => {
                              const copy = [...editData.variantsJson];
                              copy[idx] = { ...copy[idx], label: e.target.value };
                              setEditData({ ...editData, variantsJson: copy });
                            }}
                            placeholder="Label"
                            className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2"
                          />
                          <input
                            value={v.color || ''}
                            onChange={(e) => {
                              const copy = [...editData.variantsJson];
                              copy[idx] = { ...copy[idx], color: e.target.value };
                              setEditData({ ...editData, variantsJson: copy });
                            }}
                            placeholder="Color"
                            className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2"
                          />
                          <input
                            value={v.size || ''}
                            onChange={(e) => {
                              const copy = [...editData.variantsJson];
                              copy[idx] = { ...copy[idx], size: e.target.value };
                              setEditData({ ...editData, variantsJson: copy });
                            }}
                            placeholder="Size"
                            className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditData({
                                ...editData,
                                variantsJson: editData.variantsJson.filter((_, i) => i !== idx),
                              })
                            }
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        placeholder="Variant label (e.g., Navy / L)"
                        value={newVariantLabel}
                        onChange={(e) => setNewVariantLabel(e.target.value)}
                        className="h-8 flex-1 min-w-[140px] rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5"
                      />
                      <input
                        placeholder="Color"
                        value={newVariantColor}
                        onChange={(e) => setNewVariantColor(e.target.value)}
                        className="h-8 w-28 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5"
                      />
                      <input
                        placeholder="Size"
                        value={newVariantSize}
                        onChange={(e) => setNewVariantSize(e.target.value)}
                        className="h-8 w-24 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newVariantLabel.trim()) return;
                          setEditData({
                            ...editData,
                            variantsJson: [
                              ...editData.variantsJson,
                              {
                                label: newVariantLabel.trim(),
                                color: newVariantColor.trim(),
                                size: newVariantSize.trim(),
                              },
                            ],
                          });
                          setNewVariantLabel('');
                          setNewVariantColor('');
                          setNewVariantSize('');
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#101828] px-3 font-semibold text-white"
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Permanent Stored Images + Approval & Publish */}
                <div className="xl:col-span-5 space-y-5">
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#101828] dark:text-white flex items-center gap-1.5">
                        <ImageIcon className="h-4 w-4 text-[#2563FF]" /> Stored Gallery ({activeImages.length})
                      </h3>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5 py-1.5 font-semibold hover:border-[#2563FF]">
                        {addingImage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        Upload Image
                        <input type="file" accept="image/*" onChange={handleUploadImageFile} className="hidden" />
                      </label>
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={manualImgUrl}
                        onChange={(e) => setManualImgUrl(e.target.value)}
                        placeholder="Add authorized image URL (https://...)"
                        className="h-8 flex-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5"
                      />
                      <button
                        type="button"
                        disabled={addingImage || !manualImgUrl.trim()}
                        onClick={handleAddImageByUrl}
                        className="h-8 rounded-lg bg-[#101828] px-3 font-semibold text-white disabled:opacity-50"
                      >
                        Fetch
                      </button>
                    </div>

                    {activeImages.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 p-8 text-center text-[#667085]">
                        No product images stored yet. Upload authorized images above before publishing.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {activeImages.map((im, idx) => (
                          <div
                            key={im.id}
                            className={`overflow-hidden rounded-xl border ${
                              im.isMain
                                ? 'border-[#2563FF] ring-2 ring-[#2563FF]/20'
                                : 'border-[#E6ECF5] dark:border-slate-700'
                            } bg-[#F5F8FC] dark:bg-slate-800`}
                          >
                            <div className="relative aspect-square bg-white dark:bg-slate-900">
                              <img
                                src={im.thumbnailUrl || im.publicUrl}
                                alt={im.altText || 'Imported image'}
                                className="h-full w-full object-contain"
                              />
                              {im.isMain && (
                                <span className="absolute left-1.5 top-1.5 rounded bg-[#2563FF] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  MAIN
                                </span>
                              )}
                            </div>
                            <div className="p-2 space-y-1.5">
                              <input
                                value={im.altText}
                                onChange={(e) =>
                                  setEditImages((prev) =>
                                    prev.map((x) => (x.id === im.id ? { ...x, altText: e.target.value } : x))
                                  )
                                }
                                placeholder="Alt text"
                                className="h-7 w-full rounded border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px]"
                              />
                              <div className="flex items-center justify-between text-[10px] text-[#667085]">
                                <span className="font-mono-tabular">
                                  {im.width}×{im.height} · {Math.round(im.sizeBytes / 1024)}KB
                                </span>
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    title="Move left"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveImage(im.id, -1)}
                                    className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                                  >
                                    <ArrowLeft className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Move right"
                                    disabled={idx === activeImages.length - 1}
                                    onClick={() => handleMoveImage(im.id, 1)}
                                    className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                                  >
                                    <ArrowRight className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Set as main image"
                                    onClick={() => handleSetMainImage(im.id)}
                                    className={`rounded p-1 hover:bg-amber-100 ${im.isMain ? 'text-amber-500' : 'text-slate-400'}`}
                                  >
                                    <Star className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Remove image"
                                    onClick={() => handleRemoveImage(im.id)}
                                    className="rounded p-1 text-rose-500 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {editData.videosJson?.length > 0 && (
                      <div className="pt-2 border-t border-[#E6ECF5] dark:border-slate-700">
                        <p className="font-semibold text-[#101828] dark:text-white mb-1">
                          Extracted Product Videos ({editData.videosJson.length})
                        </p>
                        <ul className="space-y-1 text-[11px]">
                          {editData.videosJson.map((vid, idx) => (
                            <li key={idx}>
                              <a
                                href={vid.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#2563FF] hover:underline truncate block"
                              >
                                {vid.title || vid.url}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Approval & Publish Box */}
                  <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
                    <h3 className="text-sm font-semibold text-[#101828] dark:text-white">
                      Approve & Publish to VYRAAN Store
                    </h3>

                    <label className="flex items-start gap-2.5 cursor-pointer rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800/70 p-3">
                      <input
                        type="checkbox"
                        checked={rightsConfirmed}
                        onChange={(e) => setRightsConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#2563FF]"
                      />
                      <span className="leading-relaxed text-[#475569] dark:text-slate-300">
                        I confirm VYRAAN is authorized to use these product details and images, and that VYRAAN MRP, Selling Price, and Stock are accurate.
                      </span>
                    </label>

                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#667085]">Publishing Status</span>
                      <select
                        value={publishStatus}
                        onChange={(e) => setPublishStatus(e.target.value as 'Published' | 'Draft')}
                        className="h-8 rounded-lg border border-[#E6ECF5] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-2.5 text-xs font-medium"
                      >
                        <option value="Published">Published (Live in Store)</option>
                        <option value="Draft">Draft (Hidden)</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={savingDraft || activeJob.job.status === 'published'}
                        onClick={handleSaveDraft}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-[#101828] dark:text-white hover:border-[#2563FF] disabled:opacity-50"
                      >
                        {savingDraft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
                        Save Draft
                      </button>
                      <button
                        type="button"
                        disabled={publishing || activeJob.job.status === 'published'}
                        onClick={handlePublish}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        {activeJob.job.status === 'published' ? 'Published' : 'Publish Product'}
                      </button>
                    </div>

                    {activeJob.job.publishedProductId && (
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Live Product ID: <span className="font-mono">{activeJob.job.publishedProductId}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Supported Sources Matrix (Honest Status) */}
          <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#101828] dark:text-white">
              Supported Sources & Extraction Priority
            </h3>
            <p className="text-xs text-[#667085] dark:text-slate-400">
              Priority: Official API → Authorized Store JSON → JSON-LD Product Schema → Open Graph & Metadata → Permitted HTML. CAPTCHAs, logins, and bot protections are never bypassed.
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-xl border border-[#E6ECF5] dark:border-slate-800 bg-[#F5F8FC]/60 dark:bg-slate-800/50 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#101828] dark:text-white">{src.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        src.supportStatus === 'active'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : src.supportStatus === 'requires_api'
                            ? src.envConfigured
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {src.supportStatus === 'active'
                        ? 'Active'
                        : src.supportStatus === 'requires_api'
                          ? src.envConfigured
                            ? 'API Ready'
                            : 'Needs API Keys'
                          : 'Limited'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-300">{src.extractionMethod}</p>
                  <p className="text-[11px] text-[#667085] dark:text-slate-400 leading-relaxed">{src.notes}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: BULK URL / CSV IMPORT ==================== */}
      {tab === 'bulk' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#101828] dark:text-white">
                  Paste Multiple URLs or Upload CSV (max 25 per batch)
                </h2>
                <p className="text-xs text-[#667085] dark:text-slate-400">
                  Queued jobs run safely on the backend. Nothing is published automatically without Admin approval.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold hover:border-[#2563FF]">
                <Upload className="h-3.5 w-3.5" /> Upload CSV
                <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
              </label>
            </div>

            <textarea
              rows={6}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'https://store-one.com/products/shirt-a\nhttps://store-two.com/products/lamp-b'}
              className="w-full rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F5F8FC] dark:bg-slate-800 p-3 text-xs font-mono text-[#101828] dark:text-white focus:border-[#2563FF] focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkText('')}
                className="h-10 rounded-xl border border-[#E6ECF5] dark:border-slate-700 px-4 text-xs font-medium"
              >
                Clear List
              </button>
              <button
                type="button"
                disabled={bulkSubmitting}
                onClick={handleStartBulk}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563FF] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {bulkSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
                Queue Bulk Import
              </button>
            </div>

            {bulkRejected.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <p className="font-semibold">Rejected URLs ({bulkRejected.length}):</p>
                <ul className="mt-1 list-disc pl-4 text-[11px]">
                  {bulkRejected.map((r, i) => (
                    <li key={i}>
                      {r.url} — {r.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {bulkJobs.length > 0 && (
            <div className="rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF5] dark:border-slate-800 px-5 py-3">
                <p className="text-xs font-semibold">
                  Batch Queue: <span className="font-mono text-[#667085]">{bulkBatchId}</span> ({bulkJobs.length} item(s))
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkRightsConfirmed}
                      onChange={(e) => setBulkRightsConfirmed(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#2563FF]"
                    />
                    <span>Confirm rights</span>
                  </label>
                  <button
                    type="button"
                    disabled={selectedBulkIds.length === 0 || bulkPublishing}
                    onClick={handleBulkPublish}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 font-semibold text-white disabled:opacity-50"
                  >
                    {bulkPublishing && <Loader2 className="h-3 w-3 animate-spin" />}
                    Publish Selected ({selectedBulkIds.length})
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F5F8FC] dark:bg-slate-800 text-[#667085]">
                    <tr>
                      <th className="px-4 py-2.5 w-8"></th>
                      <th className="px-4 py-2.5">Product / URL</th>
                      <th className="px-4 py-2.5">Stage / Status</th>
                      <th className="px-4 py-2.5">Fields / Images</th>
                      <th className="px-4 py-2.5">VYRAAN Pricing</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF5] dark:divide-slate-800">
                    {bulkJobs.map((j) => {
                      const ready = j.vyraanMrp && j.vyraanPrice && j.vyraanStock !== null && j.status !== 'published' && j.status !== 'failed';
                      return (
                        <tr key={j.id}>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              disabled={!ready}
                              checked={selectedBulkIds.includes(j.id)}
                              onChange={(e) =>
                                setSelectedBulkIds((prev) =>
                                  e.target.checked ? [...prev, j.id] : prev.filter((x) => x !== j.id)
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#2563FF]"
                            />
                          </td>
                          <td className="px-4 py-3 max-w-[260px]">
                            <p className="truncate font-semibold text-[#101828] dark:text-white">
                              {j.previewTitle || j.domain}
                            </p>
                            <p className="truncate text-[11px] text-[#667085]">{j.sourceUrl}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadgeClass(j.status)}`}>
                              {j.status}
                            </span>
                            <p className="mt-0.5 text-[11px] text-[#667085]">{j.currentStage}</p>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular">
                            {j.extractedFieldsCount} fields · {j.imageCount} imgs
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[11px]">
                            {ready ? `₹${j.vyraanPrice} / ₹${j.vyraanMrp} (${j.vyraanStock})` : 'Set in Preview'}
                          </td>
                          <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenPreview(j.id)}
                              className="inline-flex items-center gap-1 rounded border border-[#E6ECF5] dark:border-slate-700 px-2 py-1 hover:border-[#2563FF]"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                            {j.status === 'failed' && (
                              <button
                                type="button"
                                onClick={() => handleRetryJob(j.id)}
                                className="inline-flex items-center gap-1 rounded border border-[#E6ECF5] dark:border-slate-700 px-2 py-1 hover:border-[#2563FF]"
                              >
                                <RefreshCw className="h-3 w-3" /> Retry
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: IMPORT HISTORY ==================== */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="partial">Partial</option>
              <option value="published">Published</option>
              <option value="failed">Failed</option>
              <option value="processing">Processing</option>
            </select>
            <button
              type="button"
              onClick={loadHistory}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6ECF5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold hover:border-[#2563FF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6ECF5] dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F8FC] dark:bg-slate-800 text-[#667085]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Product / Source URL</th>
                    <th className="px-4 py-3 font-medium">Website</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Extracted / Missing</th>
                    <th className="px-4 py-3 font-medium">Images</th>
                    <th className="px-4 py-3 font-medium">Admin</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5] dark:divide-slate-800">
                  {historyJobs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-[#667085]">
                        No imports yet. Paste a product URL to run your first real import.
                      </td>
                    </tr>
                  ) : (
                    historyJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-[#F5F8FC]/60 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 max-w-[260px]">
                          <div className="flex items-center gap-2.5">
                            {j.previewThumb ? (
                              <img
                                src={j.previewThumb}
                                alt=""
                                className="h-9 w-9 rounded-lg object-cover border border-[#E6ECF5] shrink-0"
                              />
                            ) : (
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EEF3FA] dark:bg-slate-800 text-[#667085] shrink-0">
                                <Globe className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#101828] dark:text-white">
                                {j.previewTitle || j.domain || 'Untitled import'}
                              </p>
                              <p className="truncate text-[11px] text-[#667085]">{j.sourceUrl}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#475569] dark:text-slate-300">{j.domain}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#667085]">
                          {new Date(j.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadgeClass(j.status)}`}>
                            {j.status === 'published' ? 'Published' : j.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          {j.extractedFieldsCount} / {j.missingFields?.length ?? 0} missing
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          {j.imageCount}
                          {j.failedImageCount > 0 && (
                            <span className="ml-1 text-rose-600">({j.failedImageCount} err)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[#667085] max-w-[140px] truncate">{j.importedByEmail}</td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(j.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 px-2.5 py-1 hover:border-[#2563FF]"
                          >
                            <Eye className="h-3 w-3" /> {j.status === 'published' ? 'View' : 'Edit'}
                          </button>
                          {j.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => handleRetryJob(j.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] dark:border-slate-700 px-2 py-1 hover:border-[#2563FF]"
                              title="Retry import"
                            >
                              <RefreshCw className="h-3 w-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
