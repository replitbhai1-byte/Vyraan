import crypto from 'node:crypto';
import sharp from 'sharp';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { mediaAssets } from '../../db/schema.ts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectImageMagicBytes,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_MB,
  safeFetchImage,
  SafeUrlError,
} from './security.ts';

export interface StoredMediaResult {
  mediaAssetId: string;
  thumbnailAssetId: string;
  publicUrl: string;
  thumbnailUrl: string;
  sha256: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  originalSizeBytes: number;
  deduplicated: boolean;
}

async function storeVariant(params: {
  sha256: string;
  variant: 'main' | 'thumb';
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
  sourceUrl: string;
  altText: string;
  parentAssetId?: string;
  uploadedByUid: string;
}): Promise<{ id: string; deduplicated: boolean }> {
  const existing = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.sha256, params.sha256), eq(mediaAssets.variant, params.variant)))
    .limit(1);

  if (existing[0]) {
    return { id: existing[0].id, deduplicated: true };
  }

  const id = `med_${crypto.randomBytes(9).toString('hex')}`;
  await db
    .insert(mediaAssets)
    .values({
      id,
      sha256: params.sha256,
      variant: params.variant,
      mimeType: params.mimeType,
      width: params.width,
      height: params.height,
      sizeBytes: params.buffer.byteLength,
      dataBase64: params.buffer.toString('base64'),
      sourceUrl: params.sourceUrl,
      altText: params.altText.slice(0, 300),
      parentAssetId: params.parentAssetId || null,
      uploadedByUid: params.uploadedByUid,
    })
    .onConflictDoNothing();

  const [finalRow] = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.sha256, params.sha256), eq(mediaAssets.variant, params.variant)))
    .limit(1);

  return { id: finalRow?.id || id, deduplicated: finalRow?.id !== id };
}

export async function processAndStoreImageBuffer(
  rawBuffer: Buffer,
  options: {
    sourceUrl?: string;
    altText?: string;
    uploadedByUid?: string;
    declaredMime?: string;
    minDimension?: number;
  } = {}
): Promise<StoredMediaResult> {
  if (!rawBuffer || rawBuffer.byteLength < 64) {
    throw new SafeUrlError('INVALID_IMAGE', 'Image file is empty or corrupted.');
  }
  if (rawBuffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new SafeUrlError(
      'IMAGE_TOO_LARGE',
      `Image (${(rawBuffer.byteLength / (1024 * 1024)).toFixed(1)} MB) exceeds the ${MAX_IMAGE_UPLOAD_MB} MB upload limit.`,
      413
    );
  }

  const detectedMime = detectImageMagicBytes(rawBuffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    throw new SafeUrlError(
      'UNSUPPORTED_IMAGE_FORMAT',
      'File is not a valid image (JPG, JPEG, PNG, WebP, GIF, AVIF, or HEIC). Executable files and SVGs are blocked.'
    );
  }

  // Decode & verify actual pixel data with sharp (also strips EXIF/metadata for privacy & safety)
  let metadata: { width?: number; height?: number };
  try {
    metadata = await sharp(rawBuffer, { failOn: 'error', limitInputPixels: 80_000_000 }).metadata();
  } catch {
    if (detectedMime === 'image/heic' || detectedMime === 'image/heif') {
      throw new SafeUrlError(
        'HEIC_DECODE_UNSUPPORTED',
        'HEIC/HEIF decoding is unavailable in this server runtime. Please convert the image to JPG, PNG, or WebP and upload again.'
      );
    }
    throw new SafeUrlError('CORRUPT_IMAGE', 'Image file could not be decoded safely. Please try another file.');
  }

  const origW = metadata.width || 0;
  const origH = metadata.height || 0;
  const minDim = options.minDimension ?? 0;
  if (origW < minDim || origH < minDim) {
    throw new SafeUrlError(
      'IMAGE_TOO_SMALL',
      `Image (${origW}x${origH}px) is smaller than the minimum ${minDim}px product photo threshold.`
    );
  }

  const sha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');

  // Optimize main image (max 1800x1800 high-resolution WebP preserving aspect ratio)
  const mainPipeline = sharp(rawBuffer, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 });
  const { data: mainBuf, info: mainInfo } = await mainPipeline.toBuffer({ resolveWithObject: true });

  // Generate fast-loading gallery thumbnail (max 400x400 WebP)
  const thumbPipeline = sharp(rawBuffer, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 });
  const { data: thumbBuf, info: thumbInfo } = await thumbPipeline.toBuffer({ resolveWithObject: true });

  const mainStored = await storeVariant({
    sha256,
    variant: 'main',
    buffer: mainBuf,
    mimeType: 'image/webp',
    width: mainInfo.width,
    height: mainInfo.height,
    sourceUrl: options.sourceUrl || '',
    altText: options.altText || '',
    uploadedByUid: options.uploadedByUid || 'admin',
  });

  const thumbStored = await storeVariant({
    sha256,
    variant: 'thumb',
    buffer: thumbBuf,
    mimeType: 'image/webp',
    width: thumbInfo.width,
    height: thumbInfo.height,
    sourceUrl: options.sourceUrl || '',
    altText: options.altText || '',
    parentAssetId: mainStored.id,
    uploadedByUid: options.uploadedByUid || 'admin',
  });

  return {
    mediaAssetId: mainStored.id,
    thumbnailAssetId: thumbStored.id,
    publicUrl: `/api/media/${mainStored.id}`,
    thumbnailUrl: `/api/media/${thumbStored.id}`,
    sha256,
    mimeType: 'image/webp',
    width: mainInfo.width,
    height: mainInfo.height,
    sizeBytes: mainBuf.byteLength,
    originalSizeBytes: rawBuffer.byteLength,
    deduplicated: mainStored.deduplicated,
  };
}

export async function downloadAndStoreRemoteImage(
  imageUrl: string,
  options: { altText?: string; uploadedByUid?: string; minDimension?: number } = {}
): Promise<StoredMediaResult> {
  let fetched;
  try {
    fetched = await safeFetchImage(imageUrl);
  } catch (err) {
    // Retry once for transient timeout or network hiccup (never retry security blocks)
    const code = err instanceof SafeUrlError ? err.code : '';
    if (code === 'TIMEOUT' || code === 'FETCH_FAILED') {
      fetched = await safeFetchImage(imageUrl);
    } else {
      throw err;
    }
  }
  if (fetched.status < 200 || fetched.status >= 300) {
    throw new SafeUrlError(
      'IMAGE_HTTP_ERROR',
      `Remote server returned HTTP ${fetched.status} for image.`,
      502
    );
  }
  if (fetched.contentType && !fetched.contentType.startsWith('image/')) {
    throw new SafeUrlError(
      'INVALID_CONTENT_TYPE',
      `Expected image MIME type, got "${fetched.contentType}".`
    );
  }
  if (fetched.contentType === 'image/svg+xml') {
    throw new SafeUrlError('SVG_BLOCKED', 'SVG images are blocked for security.');
  }

  return processAndStoreImageBuffer(fetched.buffer, {
    sourceUrl: fetched.url,
    altText: options.altText,
    uploadedByUid: options.uploadedByUid,
    declaredMime: fetched.contentType,
    minDimension: options.minDimension ?? 100,
  });
}
