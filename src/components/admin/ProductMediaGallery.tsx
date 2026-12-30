import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  GripVertical,
  ImagePlus,
  Loader2,
  RefreshCw,
  Replace,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { DragEvent, useEffect, useRef, useState } from 'react';
import { api, type MediaConfigDTO, type ProductImageItemDTO } from '../../services/api';

interface UploadQueueItem {
  queueId: string;
  file: File;
  filename: string;
  sizeBytes: number;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
  deduplicated?: boolean;
  replaceIndex?: number;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'];
const ACCEPTED_EXT = '.jpg,.jpeg,.png,.webp,.gif,.avif,.heic,.heif';

export function ProductMediaGallery({
  images,
  onChange,
  onNotify,
  defaultAltText,
}: {
  images: ProductImageItemDTO[];
  onChange: (next: ProductImageItemDTO[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  defaultAltText?: string;
}) {
  const [config, setConfig] = useState<MediaConfigDTO>({
    maxFileSizeMB: 20,
    maxFileSizeBytes: 20 * 1024 * 1024,
    maxImagesPerProduct: 100,
    hardMaxImagesPerProduct: 250,
    allowedMimeTypes: ACCEPTED_TYPES,
    allowedExtensions: ACCEPTED_EXT.split(','),
  });
  const [maxAllowed, setMaxAllowed] = useState(100);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [replaceTargetIdx, setReplaceTargetIdx] = useState<number | null>(null);
  const [urlInput, setUrlInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const multiInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const imagesRef = useRef<ProductImageItemDTO[]>(images);
  imagesRef.current = images;

  useEffect(() => {
    api
      .adminMediaConfig()
      .then((cfg) => {
        setConfig(cfg);
        setMaxAllowed(cfg.maxImagesPerProduct);
      })
      .catch(() => {});
  }, []);

  const uploadSingleItem = async (item: UploadQueueItem) => {
    const controller = new AbortController();
    abortMapRef.current.set(item.queueId, controller);
    setQueue((prev) =>
      prev.map((q) => (q.queueId === item.queueId ? { ...q, status: 'uploading', progress: 5, error: undefined } : q))
    );
    try {
      const uploaded = await api.adminUploadMediaFile(item.file, {
        altText: defaultAltText || item.filename.replace(/\.[a-z0-9]+$/i, ''),
        signal: controller.signal,
        onProgress: (pct) => {
          setQueue((prev) => prev.map((q) => (q.queueId === item.queueId ? { ...q, progress: pct } : q)));
        },
      });
      setQueue((prev) =>
        prev.map((q) =>
          q.queueId === item.queueId
            ? { ...q, status: 'done', progress: 100, deduplicated: uploaded.deduplicated }
            : q
        )
      );

      const current = [...imagesRef.current];
      const newRecord: ProductImageItemDTO = {
        mediaAssetId: uploaded.mediaAssetId,
        publicUrl: uploaded.publicUrl,
        thumbnailUrl: uploaded.thumbnailUrl,
        altText: uploaded.altText || defaultAltText || '',
        imageType: item.replaceIndex !== undefined ? current[item.replaceIndex]?.imageType || 'gallery' : current.length === 0 ? 'main' : 'gallery',
        variantLabel: item.replaceIndex !== undefined ? current[item.replaceIndex]?.variantLabel || '' : '',
        sortOrder: item.replaceIndex !== undefined ? item.replaceIndex : current.length,
        isMain: item.replaceIndex !== undefined ? Boolean(current[item.replaceIndex]?.isMain) : current.length === 0,
        filename: item.filename,
        sizeBytes: uploaded.originalSizeBytes || item.sizeBytes,
        width: uploaded.width,
        height: uploaded.height,
      };

      if (item.replaceIndex !== undefined && current[item.replaceIndex]) {
        current[item.replaceIndex] = newRecord;
      } else {
        // Prevent duplicate URL in the same gallery
        if (!current.some((im) => im.publicUrl === newRecord.publicUrl)) {
          current.push(newRecord);
        } else {
          onNotify(`"${item.filename}" already exists in this gallery (deduplicated).`, 'info');
        }
      }
      if (current.length > 0 && !current.some((im) => im.isMain)) {
        current[0].isMain = true;
        current[0].imageType = 'main';
      }
      imagesRef.current = current.map((im, i) => ({ ...im, sortOrder: i }));
      onChange(imagesRef.current);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      const cancelled = msg.toLowerCase().includes('cancelled');
      setQueue((prev) =>
        prev.map((q) =>
          q.queueId === item.queueId
            ? { ...q, status: cancelled ? 'cancelled' : 'error', error: cancelled ? 'Cancelled' : msg }
            : q
        )
      );
    } finally {
      abortMapRef.current.delete(item.queueId);
    }
  };

  const enqueueFiles = async (fileList: FileList | File[], replaceIdx?: number) => {
    const incoming = Array.from(fileList).filter((f) => f && f.size > 0);
    if (incoming.length === 0) return;

    const remainingSlots = replaceIdx !== undefined ? 1 : Math.max(0, maxAllowed - imagesRef.current.length);
    if (remainingSlots === 0) {
      onNotify(`Gallery limit reached (${maxAllowed} images). Remove an image or raise the limit up to ${config.hardMaxImagesPerProduct}.`, 'error');
      return;
    }

    const toProcess = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      onNotify(`Queued first ${remainingSlots} image(s) to respect the ${maxAllowed}-image limit.`, 'info');
    }

    const newItems: UploadQueueItem[] = [];
    for (const file of toProcess) {
      const lowerName = (file.name || '').toLowerCase();
      const validExt = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(lowerName);
      const validMime = ACCEPTED_TYPES.includes((file.type || '').toLowerCase()) || validExt;

      const queueId = `uq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (!validMime) {
        newItems.push({
          queueId,
          file,
          filename: file.name,
          sizeBytes: file.size,
          progress: 0,
          status: 'error',
          error: 'Unsupported format. Use JPG, PNG, WebP, GIF, AVIF, or HEIC.',
        });
        continue;
      }
      if (file.size > config.maxFileSizeBytes) {
        newItems.push({
          queueId,
          file,
          filename: file.name,
          sizeBytes: file.size,
          progress: 0,
          status: 'error',
          error: `File exceeds ${config.maxFileSizeMB} MB limit (${formatBytes(file.size)}).`,
        });
        continue;
      }
      newItems.push({
        queueId,
        file,
        filename: file.name,
        sizeBytes: file.size,
        progress: 0,
        status: 'queued',
        replaceIndex: replaceIdx,
      });
    }

    setQueue((prev) => [...newItems, ...prev].slice(0, 60));

    // Controlled concurrency (3 parallel uploads keeps UI smooth & fast)
    const validItems = newItems.filter((it) => it.status === 'queued');
    let ptr = 0;
    const worker = async () => {
      while (true) {
        const idx = ptr++;
        if (idx >= validItems.length) break;
        await uploadSingleItem(validItems[idx]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, validItems.length) }, () => worker()));
  };

  const handleDropZone = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void enqueueFiles(e.dataTransfer.files);
    }
  };

  const setMain = (idx: number) => {
    const next = images.map((im, i) => ({
      ...im,
      isMain: i === idx,
      imageType: i === idx ? 'main' : im.imageType === 'main' ? 'gallery' : im.imageType,
    }));
    const [picked] = next.splice(idx, 1);
    next.unshift(picked);
    onChange(next.map((im, i) => ({ ...im, sortOrder: i })));
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    const normalized = next.map((im, i) => ({
      ...im,
      sortOrder: i,
      isMain: i === 0,
      imageType: i === 0 ? 'main' : im.imageType === 'main' ? 'gallery' : im.imageType,
    }));
    onChange(normalized);
  };

  const removeImage = (idx: number) => {
    const next = images.filter((_, i) => i !== idx);
    if (next.length > 0 && !next.some((im) => im.isMain)) {
      next[0].isMain = true;
      next[0].imageType = 'main';
    }
    onChange(next.map((im, i) => ({ ...im, sortOrder: i })));
  };

  const handleReorderDrop = (targetIdx: number) => {
    if (draggedIdx === null || draggedIdx === targetIdx) {
      setDraggedIdx(null);
      return;
    }
    const next = [...images];
    const [moved] = next.splice(draggedIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDraggedIdx(null);
    onChange(
      next.map((im, i) => ({
        ...im,
        sortOrder: i,
        isMain: i === 0,
        imageType: i === 0 ? 'main' : im.imageType === 'main' ? 'gallery' : im.imageType,
      }))
    );
  };

  const handleAddByUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/api/media/')) {
      onNotify('Enter a valid http:// or https:// image URL.', 'error');
      return;
    }
    if (images.length >= maxAllowed) {
      onNotify(`Gallery limit reached (${maxAllowed} images).`, 'error');
      return;
    }
    const next = [
      ...images,
      {
        publicUrl: trimmed,
        thumbnailUrl: trimmed,
        altText: defaultAltText || 'Product image',
        imageType: images.length === 0 ? 'main' : 'gallery',
        variantLabel: '',
        sortOrder: images.length,
        isMain: images.length === 0,
        filename: trimmed.split('/').pop()?.slice(0, 40) || 'linked-image',
      },
    ];
    onChange(next);
    setUrlInput('');
  };

  const activeQueue = queue.filter((q) => q.status === 'uploading' || q.status === 'queued' || q.status === 'error');

  return (
    <div className="space-y-5">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_EXT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void enqueueFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={multiInputRef}
        type="file"
        accept={ACCEPTED_EXT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void enqueueFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept={ACCEPTED_EXT}
        multiple
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void enqueueFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept={ACCEPTED_EXT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && replaceTargetIdx !== null) {
            void enqueueFiles(e.target.files, replaceTargetIdx);
          }
          setReplaceTargetIdx(null);
          e.target.value = '';
        }}
      />

      {/* Config & Quota Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[#475569]">
          <span className="font-bold text-[#101828]">
            {images.length} / {maxAllowed} images
          </span>
          <span>•</span>
          <span>Max {config.maxFileSizeMB} MB per image</span>
          <span>•</span>
          <span>JPG, JPEG, PNG, WebP, GIF, AVIF, HEIC</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-semibold text-[#667085]">Limit:</label>
          <select
            value={maxAllowed}
            onChange={(e) => setMaxAllowed(Number(e.target.value))}
            className="rounded-lg border border-[#D0D5DD] bg-white px-2 py-1 text-xs font-semibold text-[#101828]"
          >
            <option value={100}>100 images</option>
            <option value={150}>150 images</option>
            <option value={200}>200 images</option>
            <option value={250}>250 images</option>
          </select>
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDropZone}
        className={`rounded-3xl border-2 border-dashed p-7 text-center transition-all ${
          isDragging
            ? 'border-[#2563FF] bg-[#EFF6FF] scale-[1.005]'
            : 'border-[#CBD5E1] bg-white hover:border-[#2563FF]/60 hover:bg-[#F8FAFC]'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563FF]">
          <UploadCloud className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-sm font-bold text-[#101828]">
          Drag & Drop Product Images Here
        </h3>
        <p className="mt-1 text-xs text-[#667085]">
          Upload up to {maxAllowed} high-resolution photos (up to {config.maxFileSizeMB} MB each). Automatic WebP optimization, thumbnail generation, and SHA-256 deduplication run on the server.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => multiInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2563FF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
          >
            <ImagePlus className="h-3.5 w-3.5" /> Select Multiple Images
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D5DD] bg-white px-4 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F8FAFC]"
          >
            Browse Images
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D5DD] bg-white px-4 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F8FAFC]"
          >
            <FolderOpen className="h-3.5 w-3.5" /> Upload from Device Folder
          </button>
          {images.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Remove all ${images.length} image(s) from this product gallery?`)) {
                  onChange([]);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove All
            </button>
          )}
        </div>

        {/* Optional direct URL paste */}
        <div className="mx-auto mt-5 flex max-w-xl items-center gap-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddByUrl();
              }
            }}
            placeholder="Or paste an external https:// image URL..."
            className="h-9 flex-1 rounded-full border border-[#D0D5DD] bg-white px-3.5 text-xs outline-none focus:border-[#2563FF]"
          />
          <button
            type="button"
            onClick={handleAddByUrl}
            className="h-9 rounded-full bg-[#101828] px-4 text-xs font-semibold text-white hover:bg-[#1D2939]"
          >
            Add URL
          </button>
        </div>
      </div>

      {/* Live Upload Queue */}
      {queue.length > 0 && (
        <div className="rounded-2xl border border-[#E6ECF5] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#101828]">
              Upload Queue ({queue.filter((q) => q.status === 'done').length}/{queue.length} complete)
            </p>
            {activeQueue.length === 0 && (
              <button
                type="button"
                onClick={() => setQueue([])}
                className="text-[11px] font-semibold text-[#667085] hover:text-[#101828]"
              >
                Clear finished
              </button>
            )}
          </div>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {queue.map((q) => (
              <div
                key={q.queueId}
                className="flex items-center gap-3 rounded-xl border border-[#F2F4F7] bg-[#F8FAFC] px-3 py-2 text-xs"
              >
                {q.status === 'uploading' && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2563FF]" />}
                {q.status === 'done' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                {(q.status === 'error' || q.status === 'cancelled') && (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                )}
                {q.status === 'queued' && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" />}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-medium text-[#101828]">{q.filename}</p>
                    <span className="shrink-0 text-[10px] text-[#667085]">
                      {formatBytes(q.sizeBytes)}
                      {q.deduplicated ? ' • deduplicated' : ''}
                    </span>
                  </div>
                  {(q.status === 'uploading' || q.status === 'queued') && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#2563FF] transition-all"
                        style={{ width: `${q.progress}%` }}
                      />
                    </div>
                  )}
                  {q.error && <p className="mt-0.5 text-[11px] font-medium text-rose-600">{q.error}</p>}
                </div>

                {q.status === 'uploading' && (
                  <button
                    type="button"
                    title="Cancel upload"
                    onClick={() => abortMapRef.current.get(q.queueId)?.abort()}
                    className="rounded-lg p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {(q.status === 'error' || q.status === 'cancelled') && q.file.size <= config.maxFileSizeBytes && (
                  <button
                    type="button"
                    title="Retry upload"
                    onClick={() => void uploadSingleItem(q)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#2563FF] border border-[#BFDBFE] hover:bg-[#EFF6FF]"
                  >
                    <RefreshCw className="h-3 w-3" /> Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Reorderable Gallery Grid */}
      {images.length === 0 ? (
        <div className="rounded-2xl border border-[#E6ECF5] bg-[#F8FAFC] p-8 text-center text-xs text-[#667085]">
          No product images yet. Drop or select one or more images above — the first image automatically becomes the <strong>Main Image</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {images.map((im, idx) => (
            <div
              key={`${im.publicUrl}-${idx}`}
              draggable
              onDragStart={() => setDraggedIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleReorderDrop(idx)}
              className={`group relative overflow-hidden rounded-2xl border bg-white transition-all ${
                im.isMain || idx === 0
                  ? 'border-[#2563FF] ring-2 ring-[#2563FF]/15'
                  : 'border-[#E6ECF5] hover:border-[#94A3B8]'
              } ${draggedIdx === idx ? 'opacity-50 scale-95' : ''}`}
            >
              <div className="relative aspect-square bg-[#F8FAFC]">
                <img
                  src={im.thumbnailUrl || im.publicUrl}
                  alt={im.altText || `Product image ${idx + 1}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {(im.isMain || idx === 0) && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-[#2563FF] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                    <Star className="h-2.5 w-2.5 fill-white" /> Main Image
                  </span>
                )}
                <span
                  title="Drag to reorder"
                  className="absolute right-2 top-2 cursor-grab rounded-md bg-black/55 p-1 text-white opacity-80 group-hover:opacity-100"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </span>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/75 via-black/40 to-transparent p-2 opacity-0 transition group-hover:opacity-100">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveImage(idx, -1)}
                      title="Move left"
                      className="rounded bg-white/90 p-1 text-[#101828] disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === images.length - 1}
                      onClick={() => moveImage(idx, 1)}
                      title="Move right"
                      className="rounded bg-white/90 p-1 text-[#101828] disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetIdx(idx);
                        replaceInputRef.current?.click();
                      }}
                      title="Replace image"
                      className="rounded bg-white/90 p-1 text-[#101828]"
                    >
                      <Replace className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      title="Remove image"
                      className="rounded bg-rose-600 p-1 text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-2.5 space-y-1.5">
                <p className="truncate text-[11px] font-semibold text-[#101828]">
                  {im.filename || `Image #${idx + 1}`}
                </p>
                <div className="flex items-center justify-between text-[10px] text-[#667085]">
                  <span>{im.sizeBytes ? formatBytes(im.sizeBytes) : 'Saved'}</span>
                  {im.width && im.height ? (
                    <span>
                      {im.width}×{im.height}
                    </span>
                  ) : null}
                </div>
                <input
                  type="text"
                  value={im.altText}
                  onChange={(e) => {
                    const next = [...images];
                    next[idx] = { ...next[idx], altText: e.target.value };
                    onChange(next);
                  }}
                  placeholder="SEO alt text..."
                  className="h-7 w-full rounded-lg border border-[#E6ECF5] px-2 text-[10px] text-[#344054] outline-none focus:border-[#2563FF]"
                />
                {idx !== 0 && (
                  <button
                    type="button"
                    onClick={() => setMain(idx)}
                    className="w-full rounded-lg border border-[#E6ECF5] bg-[#F8FAFC] py-1 text-[10px] font-semibold text-[#344054] hover:border-[#2563FF] hover:text-[#2563FF]"
                  >
                    Set as Main Image
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
