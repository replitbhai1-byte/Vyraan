import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  importedProductData,
  inventory,
  mediaAssets,
  productCategories,
  productImages,
  productImportApprovals,
  productImportErrors,
  productImportHistory,
  productImportImages,
  productImportSources,
  productImports,
  productSpecifications,
  productVariants,
  products,
  stockMovements,
} from '../db/schema.ts';
import {
  createImportJob,
  ensureImportSourcesSeeded,
  executeImportJob,
  getFullImportJob,
  runBulkQueue,
} from '../lib/importer/engine.ts';
import {
  downloadAndStoreRemoteImage,
  processAndStoreImageBuffer,
} from '../lib/importer/media.ts';
import { checkRateLimit, normalizeInputUrl, SafeUrlError } from '../lib/importer/security.ts';
import { requireAdmin, type AuthRequest } from '../middleware/auth.ts';

export const mediaRouter = Router();
export const importerAdminRouter = Router();

// Public immutable serving of stored product images & thumbnails from PostgreSQL
mediaRouter.get('/api/media/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params['id'] || '').trim();
    if (!/^med_[a-f0-9]{12,24}$/.test(id)) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }
    const [asset] = await db
      .select({
        mimeType: mediaAssets.mimeType,
        dataBase64: mediaAssets.dataBase64,
        sha256: mediaAssets.sha256,
        sizeBytes: mediaAssets.sizeBytes,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const etag = `"${asset.sha256}"`;
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    const buf = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(buf.byteLength));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buf);
  } catch (err) {
    console.error('[Media Serve Error]', err);
    res.status(500).json({ error: 'Failed to serve media asset.' });
  }
});

// Protect EVERY route under importerAdminRouter with strict Super Admin RBAC
importerAdminRouter.use(requireAdmin);

function sendErr(res: Response, status: number, message: string, err?: unknown) {
  if (err) console.error(`[Importer API ${status}] ${message}:`, err);
  res.status(status).json({ error: message });
}

async function writeAudit(
  adminUid: string,
  action: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  try {
    await db.insert(auditLogs).values({
      adminUid,
      action,
      entityType: 'product_import',
      entityId,
      details,
    });
  } catch {
    // non-fatal
  }
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${base || 'vyraan-product'}-${crypto.randomBytes(2).toString('hex')}`;
}

function makeSku(brand: string, rawSku: string): string {
  const cleanRaw = rawSku.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 32);
  if (cleanRaw.length >= 3) return cleanRaw;
  const prefix = (brand || 'VYR').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'VYR';
  return `${prefix}-${crypto.randomInt(10000, 99999)}`;
}

// 1. Supported source adapters registry (honest status + env key check)
importerAdminRouter.get('/sources', async (_req: AuthRequest, res: Response) => {
  try {
    await ensureImportSourcesSeeded();
    const sources = await db
      .select()
      .from(productImportSources)
      .orderBy(asc(productImportSources.priority));

    const envStatus = {
      geminiAiFormattingConfigured: Boolean(process.env['GEMINI_API_KEY']),
      amazonPaApiConfigured: Boolean(
        process.env['AMAZON_PAAPI_ACCESS_KEY'] &&
          process.env['AMAZON_PAAPI_SECRET_KEY'] &&
          process.env['AMAZON_PAAPI_PARTNER_TAG']
      ),
    };

    res.json({
      sources: sources.map((s) => ({
        ...s,
        envConfigured: (s.requiresEnvKeys || []).every((k) => Boolean(process.env[k])),
      })),
      envStatus,
      storageBackend: 'postgresql_media_assets',
    });
  } catch (err) {
    sendErr(res, 500, 'Failed to load import sources.', err);
  }
});

// 2. Single URL import (starts async job so UI polls real live progress stages)
importerAdminRouter.post('/url', async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.dbUser!.uid;
    if (!checkRateLimit(`imp_single:${uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Rate limit reached (max 20 imports per minute). Please wait a moment.' });
      return;
    }

    const parsed = z.object({ url: z.string().min(4).max(2048), sync: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid HTTP/HTTPS product URL.' });
      return;
    }

    // Fast syntactic URL validation before creating DB row
    let normalized: URL;
    try {
      normalized = normalizeInputUrl(parsed.data.url);
    } catch (err) {
      res.status(err instanceof SafeUrlError ? err.statusCode : 400).json({
        error: err instanceof Error ? err.message : 'Invalid URL.',
        code: err instanceof SafeUrlError ? err.code : 'INVALID_URL',
      });
      return;
    }

    const job = await createImportJob({
      sourceUrl: normalized.toString(),
      adminUid: uid,
      adminEmail: req.dbUser!.email,
    });
    await writeAudit(uid, 'START_URL_IMPORT', job.id, { domain: job.domain });

    if (parsed.data.sync) {
      await executeImportJob(job.id);
      const full = await getFullImportJob(job.id);
      res.status(201).json(full);
      return;
    }

    // Run real backend pipeline asynchronously while client polls live stage status
    void executeImportJob(job.id);
    const full = await getFullImportJob(job.id);
    res.status(202).json(full);
  } catch (err) {
    sendErr(res, 500, 'Failed to start product import.', err);
  }
});

// 3. Bulk URL / CSV import queue
importerAdminRouter.post('/bulk', async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.dbUser!.uid;
    if (!checkRateLimit(`imp_bulk:${uid}`, 5, 60_000)) {
      res.status(429).json({ error: 'Bulk import rate limit reached (max 5 batches per minute).' });
      return;
    }

    const parsed = z
      .object({
        urls: z.array(z.string().min(4).max(2048)).min(1).max(25),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide between 1 and 25 valid URLs per bulk batch.' });
      return;
    }

    const uniqueUrls = Array.from(new Set(parsed.data.urls.map((u) => u.trim()).filter(Boolean)));
    const batchId = `batch_${crypto.randomBytes(6).toString('hex')}`;
    const createdIds: string[] = [];
    const rejected: { url: string; reason: string }[] = [];

    for (const rawUrl of uniqueUrls) {
      try {
        const norm = normalizeInputUrl(rawUrl);
        const job = await createImportJob({
          sourceUrl: norm.toString(),
          adminUid: uid,
          adminEmail: req.dbUser!.email,
          batchId,
        });
        createdIds.push(job.id);
      } catch (err) {
        rejected.push({
          url: rawUrl,
          reason: err instanceof Error ? err.message : 'Invalid URL',
        });
      }
    }

    if (createdIds.length > 0) {
      await writeAudit(uid, 'START_BULK_IMPORT', batchId, { count: createdIds.length, rejected: rejected.length });
      void runBulkQueue(createdIds, 2);
    }

    res.status(202).json({
      batchId,
      queuedCount: createdIds.length,
      jobIds: createdIds,
      rejected,
    });
  } catch (err) {
    sendErr(res, 500, 'Failed to queue bulk import.', err);
  }
});

// 4. List import history
importerAdminRouter.get('/jobs', async (req: AuthRequest, res: Response) => {
  try {
    const statusFilter = String(req.query['status'] || '').trim();
    const batchFilter = String(req.query['batchId'] || '').trim();
    const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 50)));

    const jobs = await db
      .select()
      .from(productImports)
      .orderBy(desc(productImports.createdAt))
      .limit(limit);

    const filtered = jobs.filter((j) => {
      if (statusFilter && statusFilter !== 'all' && j.status !== statusFilter) return false;
      if (batchFilter && j.batchId !== batchFilter) return false;
      return true;
    });

    const ids = filtered.map((j) => j.id);
    const dataRows = ids.length
      ? await db
          .select({
            importId: importedProductData.importId,
            title: importedProductData.title,
            brand: importedProductData.brand,
            suggestedCategoryName: importedProductData.suggestedCategoryName,
            sourcePrice: importedProductData.sourcePrice,
            sourceCurrency: importedProductData.sourceCurrency,
            vyraanMrp: importedProductData.vyraanMrp,
            vyraanPrice: importedProductData.vyraanPrice,
            vyraanStock: importedProductData.vyraanStock,
          })
          .from(importedProductData)
          .where(inArray(importedProductData.importId, ids))
      : [];
    const dataMap = new Map(dataRows.map((d) => [d.importId, d]));

    const mainImgs = ids.length
      ? await db
          .select({
            importId: productImportImages.importId,
            thumbnailUrl: productImportImages.thumbnailUrl,
            publicUrl: productImportImages.publicUrl,
            isMain: productImportImages.isMain,
            removed: productImportImages.removed,
          })
          .from(productImportImages)
          .where(inArray(productImportImages.importId, ids))
          .orderBy(asc(productImportImages.sortOrder))
      : [];
    const thumbMap = new Map<string, string>();
    for (const im of mainImgs) {
      if (im.removed) continue;
      if (!thumbMap.has(im.importId) || im.isMain) {
        thumbMap.set(im.importId, im.thumbnailUrl || im.publicUrl || '');
      }
    }

    res.json({
      jobs: filtered.map((j) => ({
        ...j,
        previewTitle: dataMap.get(j.id)?.title || '',
        previewBrand: dataMap.get(j.id)?.brand || '',
        previewCategory: dataMap.get(j.id)?.suggestedCategoryName || '',
        previewThumb: thumbMap.get(j.id) || '',
        vyraanMrp: dataMap.get(j.id)?.vyraanMrp ?? null,
        vyraanPrice: dataMap.get(j.id)?.vyraanPrice ?? null,
        vyraanStock: dataMap.get(j.id)?.vyraanStock ?? null,
        sourcePrice: dataMap.get(j.id)?.sourcePrice ?? null,
        sourceCurrency: dataMap.get(j.id)?.sourceCurrency || '',
      })),
    });
  } catch (err) {
    sendErr(res, 500, 'Failed to load import history.', err);
  }
});

// 5. Get full job details for polling & editing preview
importerAdminRouter.get('/jobs/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const full = await getFullImportJob(id);
    if (!full) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }
    const approvals = await db
      .select()
      .from(productImportApprovals)
      .where(eq(productImportApprovals.importId, id))
      .orderBy(desc(productImportApprovals.approvedAt));
    res.json({ ...full, approvals });
  } catch (err) {
    sendErr(res, 500, 'Failed to load import job.', err);
  }
});

// 6. Retry failed or partial import
importerAdminRouter.post('/jobs/:id/retry', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const [job] = await db.select().from(productImports).where(eq(productImports.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }
    if (job.status === 'published') {
      res.status(400).json({ error: 'This import has already been published.' });
      return;
    }
    await db
      .update(productImports)
      .set({ status: 'queued', currentStage: 'Validating URL', progressPercent: 5, errorSummary: '', updatedAt: new Date() })
      .where(eq(productImports.id, id));
    await db.insert(productImportHistory).values({
      importId: id,
      stage: 'Retry requested',
      status: 'info',
      message: `Retry initiated by ${req.dbUser!.email}.`,
    });
    void executeImportJob(id);
    const full = await getFullImportJob(id);
    res.json(full);
  } catch (err) {
    sendErr(res, 500, 'Failed to retry import.', err);
  }
});

// 7. Save Admin edits to preview data & images (including the 3 required manual fields!)
const editImportSchema = z.object({
  title: z.string().max(240).optional(),
  brand: z.string().max(120).optional(),
  model: z.string().max(120).optional(),
  sku: z.string().max(80).optional(),
  barcode: z.string().max(80).optional(),
  shortDescription: z.string().max(1000).optional(),
  fullDescription: z.string().max(8000).optional(),
  highlights: z.array(z.string().max(500)).max(25).optional(),
  keyFeatures: z.array(z.string().max(500)).max(25).optional(),
  specifications: z
    .array(
      z.object({
        group: z.string().max(80).optional(),
        label: z.string().min(1).max(120),
        value: z.string().max(500),
      })
    )
    .max(60)
    .optional(),
  suggestedCategoryId: z.string().max(80).optional(),
  suggestedCategoryName: z.string().max(120).optional(),
  suggestedSubcategory: z.string().max(100).optional(),
  tags: z.array(z.string().max(60)).max(30).optional(),
  keywords: z.array(z.string().max(60)).max(40).optional(),
  vyraanMrp: z.number().int().min(0).max(10_000_000).nullable().optional(),
  vyraanPrice: z.number().int().min(0).max(10_000_000).nullable().optional(),
  vyraanStock: z.number().int().min(0).max(1_000_000).nullable().optional(),
  variantsJson: z
    .array(
      z.object({
        label: z.string().min(1).max(120),
        sku: z.string().max(80).optional(),
        color: z.string().max(60).optional(),
        size: z.string().max(60).optional(),
        model: z.string().max(80).optional(),
        material: z.string().max(120).optional(),
        dimensions: z.string().max(120).optional(),
        weight: z.string().max(80).optional(),
        imageUrl: z.string().max(600).optional(),
        sourcePrice: z.number().nullable().optional(),
      })
    )
    .max(100)
    .optional(),
  manufacturer: z.string().max(200).optional(),
  countryOfOrigin: z.string().max(100).optional(),
  material: z.string().max(150).optional(),
  careInstructions: z.string().max(600).optional(),
  warrantyInfo: z.string().max(500).optional(),
  packageContents: z.string().max(600).optional(),
  dimensions: z.string().max(200).optional(),
  weight: z.string().max(120).optional(),
  shippingInfo: z.string().max(500).optional(),
  rightsConfirmed: z.boolean().optional(),
  images: z
    .array(
      z.object({
        id: z.number().int(),
        altText: z.string().max(300).optional(),
        imageType: z.string().max(40).optional(),
        variantLabel: z.string().max(100).optional(),
        sortOrder: z.number().int().min(0).max(200),
        isMain: z.boolean(),
        removed: z.boolean(),
      })
    )
    .optional(),
});

importerAdminRouter.patch('/jobs/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const parsed = editImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid edit payload.' });
      return;
    }
    const [job] = await db.select().from(productImports).where(eq(productImports.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }

    const { images: imageUpdates, rightsConfirmed, ...dataFields } = parsed.data;
    if (Object.keys(dataFields).length > 0) {
      await db
        .insert(importedProductData)
        .values({ importId: id, ...dataFields, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: importedProductData.importId,
          set: { ...dataFields, updatedAt: new Date() },
        });
    }

    if (typeof rightsConfirmed === 'boolean') {
      await db
        .update(productImports)
        .set({ rightsConfirmed, updatedAt: new Date() })
        .where(eq(productImports.id, id));
    }

    if (Array.isArray(imageUpdates)) {
      for (const im of imageUpdates) {
        await db
          .update(productImportImages)
          .set({
            ...(im.altText !== undefined ? { altText: im.altText } : {}),
            ...(im.imageType !== undefined ? { imageType: im.imageType } : {}),
            ...(im.variantLabel !== undefined ? { variantLabel: im.variantLabel } : {}),
            sortOrder: im.sortOrder,
            isMain: im.isMain,
            removed: im.removed,
          })
          .where(eq(productImportImages.id, im.id));
      }
      const activeCount = imageUpdates.filter((im) => !im.removed).length;
      await db
        .update(productImports)
        .set({ imageCount: activeCount, updatedAt: new Date() })
        .where(eq(productImports.id, id));
    }

    const full = await getFullImportJob(id);
    res.json(full);
  } catch (err) {
    sendErr(res, 500, 'Failed to update import preview.', err);
  }
});

// 8. Admin manual image upload or authorized remote image URL fetch
importerAdminRouter.post('/jobs/:id/images', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const [job] = await db.select().from(productImports).where(eq(productImports.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }

    const bodySchema = z.object({
      base64Data: z.string().max(9_000_000).optional(),
      imageUrl: z.string().max(2048).optional(),
      altText: z.string().max(300).optional().default(''),
      variantLabel: z.string().max(100).optional().default(''),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.base64Data && !parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Provide either an uploaded image file or a valid HTTPS/HTTP image URL.' });
      return;
    }

    let stored;
    let srcUrl = 'manual_upload';
    if (parsed.data.base64Data) {
      const cleaned = parsed.data.base64Data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      const buf = Buffer.from(cleaned, 'base64');
      stored = await processAndStoreImageBuffer(buf, {
        sourceUrl: 'manual_upload',
        altText: parsed.data.altText,
        uploadedByUid: req.dbUser!.uid,
        minDimension: 40,
      });
    } else {
      srcUrl = parsed.data.imageUrl!.trim();
      stored = await downloadAndStoreRemoteImage(srcUrl, {
        altText: parsed.data.altText,
        uploadedByUid: req.dbUser!.uid,
        minDimension: 40,
      });
    }

    const existing = await db
      .select()
      .from(productImportImages)
      .where(eq(productImportImages.importId, id));
    const activeCount = existing.filter((e) => !e.removed).length;

    const [inserted] = await db
      .insert(productImportImages)
      .values({
        importId: id,
        sourceUrl: srcUrl,
        mediaAssetId: stored.mediaAssetId,
        thumbnailAssetId: stored.thumbnailAssetId,
        publicUrl: stored.publicUrl,
        thumbnailUrl: stored.thumbnailUrl,
        altText: parsed.data.altText,
        imageType: activeCount === 0 ? 'main' : 'gallery',
        variantLabel: parsed.data.variantLabel,
        sha256: stored.sha256,
        width: stored.width,
        height: stored.height,
        sizeBytes: stored.sizeBytes,
        mimeType: stored.mimeType,
        sortOrder: activeCount,
        isMain: activeCount === 0,
        removed: false,
        downloadStatus: 'stored',
      })
      .returning();

    await db
      .update(productImports)
      .set({ imageCount: activeCount + 1, updatedAt: new Date() })
      .where(eq(productImports.id, id));

    res.status(201).json({ image: inserted, deduplicated: stored.deduplicated });
  } catch (err) {
    if (err instanceof SafeUrlError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    sendErr(res, 500, 'Failed to store product image.', err);
  }
});

// 9. Remove an image from preview
importerAdminRouter.delete('/jobs/:id/images/:imageId', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const imageId = Number(req.params['imageId']);
    await db
      .update(productImportImages)
      .set({ removed: true, isMain: false })
      .where(eq(productImportImages.id, imageId));

    const remaining = await db
      .select()
      .from(productImportImages)
      .where(eq(productImportImages.importId, id))
      .orderBy(asc(productImportImages.sortOrder));
    const active = remaining.filter((r) => !r.removed);
    if (active.length > 0 && !active.some((a) => a.isMain)) {
      await db
        .update(productImportImages)
        .set({ isMain: true, imageType: 'main' })
        .where(eq(productImportImages.id, active[0].id));
    }
    await db
      .update(productImports)
      .set({ imageCount: active.length, updatedAt: new Date() })
      .where(eq(productImports.id, id));

    res.json({ ok: true, activeCount: active.length });
  } catch (err) {
    sendErr(res, 500, 'Failed to remove image.', err);
  }
});

// Shared transactional publish helper (single & bulk)
export async function publishImportJob(params: {
  importId: string;
  adminUid: string;
  adminEmail: string;
  override?: {
    vyraanMrp?: number;
    vyraanPrice?: number;
    vyraanStock?: number;
    rightsConfirmed?: boolean;
    notes?: string;
    status?: 'Published' | 'Draft';
  };
}) {
  const full = await getFullImportJob(params.importId);
  if (!full || !full.data) {
    throw new SafeUrlError('NOT_FOUND', 'Import job or extracted data not found.', 404);
  }
  const { job, data, images } = full;
  if (job.status === 'published' && job.publishedProductId) {
    throw new SafeUrlError('ALREADY_PUBLISHED', 'This import has already been published.', 409);
  }

  const title = (data.title || '').trim();
  if (!title) {
    throw new SafeUrlError('MISSING_TITLE', 'Product title is required before publishing.', 400);
  }

  const vyraanMrp = params.override?.vyraanMrp ?? data.vyraanMrp;
  const vyraanPrice = params.override?.vyraanPrice ?? data.vyraanPrice;
  const vyraanStock = params.override?.vyraanStock ?? data.vyraanStock;
  const rightsConfirmed = params.override?.rightsConfirmed ?? job.rightsConfirmed;

  if (!vyraanMrp || vyraanMrp <= 0) {
    throw new SafeUrlError('MISSING_MRP', 'VYRAAN MRP must be entered manually and greater than ₹0.', 400);
  }
  if (!vyraanPrice || vyraanPrice <= 0) {
    throw new SafeUrlError('MISSING_PRICE', 'VYRAAN Selling Price must be entered manually and greater than ₹0.', 400);
  }
  if (vyraanPrice > vyraanMrp) {
    throw new SafeUrlError('INVALID_PRICE', 'VYRAAN Selling Price cannot exceed VYRAAN MRP.', 400);
  }
  if (vyraanStock === null || vyraanStock === undefined || vyraanStock < 0) {
    throw new SafeUrlError('MISSING_STOCK', 'Available Stock Quantity must be entered manually (0 or more).', 400);
  }
  if (!rightsConfirmed) {
    throw new SafeUrlError(
      'RIGHTS_CONFIRMATION_REQUIRED',
      'Please confirm you have permission/authorization to use the imported product details and images.',
      400
    );
  }

  const allCats = await db.select().from(categories).where(eq(categories.active, true));
  const categoryId =
    allCats.find((c) => c.id === data.suggestedCategoryId)?.id ||
    allCats[0]?.id;
  if (!categoryId) {
    throw new SafeUrlError('NO_CATEGORY', 'No active VYRAAN category found.', 400);
  }

  const activeImages = images
    .filter((im) => !im.removed && im.downloadStatus === 'stored' && im.publicUrl)
    .sort((a, b) => (a.isMain === b.isMain ? a.sortOrder - b.sortOrder : a.isMain ? -1 : 1));

  const mainImageUrl = activeImages[0]?.publicUrl || '';
  const galleryUrls = activeImages
    .map((im) => im.publicUrl)
    .filter((url): url is string => typeof url === 'string' && url.length > 0);

  const createdProduct = await db.transaction(async (tx) => {
    // Auto-match or create brand record if brand name exists
    let brandId: string | null = null;
    const brandName = (data.brand || '').trim();
    if (brandName) {
      const bSlug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
      const existingBrand = await tx.select().from(brands).where(eq(brands.slug, bSlug)).limit(1);
      if (existingBrand[0]) {
        brandId = existingBrand[0].id;
      } else {
        const newBrandId = `brand-${bSlug || crypto.randomBytes(3).toString('hex')}`;
        await tx
          .insert(brands)
          .values({ id: newBrandId, name: brandName, slug: bSlug || newBrandId, description: '', active: true })
          .onConflictDoNothing();
        const [recheck] = await tx.select().from(brands).where(eq(brands.slug, bSlug)).limit(1);
        brandId = recheck?.id || null;
      }
    }

    const productId = `prod-imp-${crypto.randomBytes(4).toString('hex')}`;
    const skuCandidate = makeSku(brandName, data.sku || '');
    // Guarantee SKU uniqueness
    const existingSku = await tx.select({ id: products.id }).from(products).where(eq(products.sku, skuCandidate)).limit(1);
    const finalSku = existingSku[0] ? `${skuCandidate}-${crypto.randomInt(10, 99)}` : skuCandidate;

    const variantList = Array.isArray(data.variantsJson) ? data.variantsJson : [];
    const variantLabels = variantList.map((v) => v.label).filter(Boolean);
    const colors = Array.from(new Set(variantList.map((v) => (v.color || '').trim()).filter(Boolean)));
    const sizes = Array.from(new Set(variantList.map((v) => (v.size || '').trim()).filter(Boolean)));
    const specList = (Array.isArray(data.specifications) ? data.specifications : []).map((s) => ({
      label: s.label,
      value: s.value,
    }));

    const [prod] = await tx
      .insert(products)
      .values({
        id: productId,
        name: title.slice(0, 160),
        slug: makeSlug(title),
        sku: finalSku,
        barcode: data.barcode || '',
        description: data.fullDescription || data.shortDescription || '',
        shortDescription: data.shortDescription || '',
        highlights: data.highlights || [],
        keyFeatures: data.keyFeatures || [],
        tags: data.tags || [],
        keywords: data.keywords || [],
        model: data.model || '',
        manufacturer: data.manufacturer || '',
        countryOfOrigin: data.countryOfOrigin || '',
        careInstructions: data.careInstructions || '',
        warrantyInfo: data.warrantyInfo || '',
        packageContents: data.packageContents || '',
        dimensions: data.dimensions || '',
        weight: data.weight || '',
        shippingInfo: data.shippingInfo || '',
        sourceUrl: job.normalizedUrl,
        importId: job.id,
        categoryId,
        brandId,
        subcategory: data.suggestedSubcategory || 'General',
        mrp: vyraanMrp,
        price: vyraanPrice,
        stock: vyraanStock,
        image: mainImageUrl,
        gallery: galleryUrls,
        videoUrl: (data.videosJson?.[0]?.url) || '',
        variants: variantLabels,
        colors,
        sizes,
        material: data.material || '',
        specs: specList,
        newArrival: true,
        status: params.override?.status || 'Published',
      })
      .returning();

    // Normalized production tables
    if (activeImages.length > 0) {
      await tx.insert(productImages).values(
        activeImages.map((im, idx) => ({
          productId: prod.id,
          mediaAssetId: im.mediaAssetId,
          publicUrl: im.publicUrl || '',
          thumbnailUrl: im.thumbnailUrl || '',
          sourceUrl: im.sourceUrl || '',
          altText: im.altText || title,
          imageType: idx === 0 ? 'main' : im.imageType || 'gallery',
          variantLabel: im.variantLabel || '',
          sortOrder: idx,
          isMain: idx === 0,
        }))
      );
    }

    if (variantList.length > 0) {
      await tx.insert(productVariants).values(
        variantList.map((v, idx) => ({
          productId: prod.id,
          sku: v.sku || `${finalSku}-V${idx + 1}`,
          label: v.label,
          color: v.color || '',
          size: v.size || '',
          model: v.model || '',
          material: v.material || '',
          dimensions: v.dimensions || '',
          weight: v.weight || '',
          imageUrl: v.imageUrl || '',
          specs: [],
          priceDelta: 0,
          stock: Math.floor(vyraanStock / Math.max(1, variantList.length)),
          sortOrder: idx,
        }))
      );
    }

    if (Array.isArray(data.specifications) && data.specifications.length > 0) {
      await tx.insert(productSpecifications).values(
        data.specifications.map((s, idx) => ({
          productId: prod.id,
          groupName: s.group || 'General',
          label: s.label,
          value: s.value,
          sortOrder: idx,
        }))
      );
    }

    await tx.insert(inventory).values({
      productId: prod.id,
      quantity: vyraanStock,
      reserved: 0,
      lowStockThreshold: 10,
    });

    await tx.insert(productCategories).values({
      productId: prod.id,
      categoryId,
      subcategory: data.suggestedSubcategory || 'General',
      isPrimary: true,
    });

    await tx.insert(stockMovements).values({
      productId: prod.id,
      delta: vyraanStock,
      reason: `Initial stock from URL import ${job.id}`,
      adminUid: params.adminUid,
    });

    await tx
      .update(importedProductData)
      .set({ vyraanMrp, vyraanPrice, vyraanStock, updatedAt: new Date() })
      .where(eq(importedProductData.importId, job.id));

    await tx
      .update(productImports)
      .set({
        status: 'published',
        currentStage: 'Published to storefront',
        progressPercent: 100,
        rightsConfirmed: true,
        publishedProductId: prod.id,
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(productImports.id, job.id));

    await tx.insert(productImportApprovals).values({
      importId: job.id,
      productId: prod.id,
      adminUid: params.adminUid,
      adminEmail: params.adminEmail,
      vyraanMrp,
      vyraanPrice,
      vyraanStock,
      rightsConfirmed: true,
      notes: params.override?.notes || '',
    });

    await tx.insert(productImportHistory).values({
      importId: job.id,
      stage: 'Published',
      status: 'success',
      message: `Approved & published as ${prod.id} (${prod.sku}) — MRP ₹${vyraanMrp}, Price ₹${vyraanPrice}, Stock ${vyraanStock}.`,
    });

    return prod;
  });

  await writeAudit(params.adminUid, 'PUBLISH_IMPORTED_PRODUCT', job.id, {
    productId: createdProduct.id,
    sku: createdProduct.sku,
    vyraanMrp,
    vyraanPrice,
    vyraanStock,
  });

  return createdProduct;
}

// 10. Publish approved single import to real VYRAAN catalog
importerAdminRouter.post('/jobs/:id/publish', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const schema = z.object({
      vyraanMrp: z.number().int().positive().max(10_000_000),
      vyraanPrice: z.number().int().positive().max(10_000_000),
      vyraanStock: z.number().int().min(0).max(1_000_000),
      rightsConfirmed: z.boolean(),
      notes: z.string().max(400).optional(),
      status: z.enum(['Published', 'Draft']).optional().default('Published'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter valid VYRAAN MRP, Selling Price, and Stock Quantity.' });
      return;
    }

    const product = await publishImportJob({
      importId: id,
      adminUid: req.dbUser!.uid,
      adminEmail: req.dbUser!.email,
      override: parsed.data,
    });

    res.status(201).json({ product });
  } catch (err) {
    if (err instanceof SafeUrlError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    sendErr(res, 500, 'Failed to publish imported product.', err);
  }
});

// 11. Bulk publish selected approved imports
importerAdminRouter.post('/bulk/publish', async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      importIds: z.array(z.string().min(1)).min(1).max(25),
      rightsConfirmed: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select at least one import job to publish.' });
      return;
    }
    if (!parsed.data.rightsConfirmed) {
      res.status(400).json({ error: 'Confirm usage permission before publishing selected products.' });
      return;
    }

    const results: { importId: string; ok: boolean; productId?: string; error?: string }[] = [];
    for (const impId of parsed.data.importIds) {
      try {
        const prod = await publishImportJob({
          importId: impId,
          adminUid: req.dbUser!.uid,
          adminEmail: req.dbUser!.email,
          override: { rightsConfirmed: true },
        });
        results.push({ importId: impId, ok: true, productId: prod.id });
      } catch (err) {
        results.push({
          importId: impId,
          ok: false,
          error: err instanceof Error ? err.message : 'Publish failed',
        });
      }
    }
    res.json({ results });
  } catch (err) {
    sendErr(res, 500, 'Bulk publish failed.', err);
  }
});

// 12. Delete non-published import job
importerAdminRouter.delete('/jobs/:id', async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id'] || '');
    const [job] = await db.select().from(productImports).where(eq(productImports.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: 'Import job not found.' });
      return;
    }
    await db.delete(productImports).where(eq(productImports.id, id));
    await writeAudit(req.dbUser!.uid, 'DELETE_IMPORT_JOB', id);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, 500, 'Failed to delete import job.', err);
  }
});
