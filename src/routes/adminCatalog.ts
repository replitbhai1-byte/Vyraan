import crypto from 'node:crypto';
import express, { type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  inventory,
  mediaAssets,
  notifications,
  orderItems,
  orders,
  productImages,
  productImportImages,
  products,
  productSpecifications,
  productVariants,
  siteSettings,
  stockMovements,
} from '../db/schema.ts';
import { processAndStoreImageBuffer } from '../lib/importer/media.ts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  checkRateLimit,
  isSafeImageUrl,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_MB,
  SafeUrlError,
  sanitizeText,
} from '../lib/importer/security.ts';
import { requireAdmin, type AuthRequest } from '../middleware/auth.ts';
import { emitSyncEvent } from '../lib/syncBus.ts';

export const DEFAULT_MAX_IMAGES_PER_PRODUCT = 100;
export const HARD_MAX_IMAGES_PER_PRODUCT = 250;

export interface ProductExtendedMeta {
  subtitle: string;
  productType: string;
  scheduledAt: string | null;
  compareAtPrice: number | null;
  scheduledDiscount: {
    percent: number;
    startsAt: string | null;
    endsAt: string | null;
    active: boolean;
  } | null;
  taxInclusive: boolean;
  trackInventory: boolean;
  allowBackorders: boolean;
  outOfStockLabel: string;
  lowStockThreshold: number;
  shippingLength: string;
  shippingWidth: string;
  shippingHeight: string;
  shippingClass: string;
  freeShipping: boolean;
  processingTime: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  socialImageUrl: string;
  relatedProductIds: string[];
  upsellProductIds: string[];
  crossSellProductIds: string[];
  bundleProductIds: string[];
  customBadges: string[];
  rawPastedInfo?: string;
  aiOrganizedAt?: string | null;
  aiReviewNotes?: string[];
  designColors?: string[];
  sizeChart?: {
    unit?: string;
    columns: string[];
    rows: { size: string; values: Record<string, string> }[];
  } | null;
  formattedSections?: {
    overview?: string;
    highlights?: string[];
    detailedDescription?: string;
    fabricAndMaterial?: string;
    colorInfo?: string;
    sizeInfo?: string;
    packageContents?: string;
    washCare?: string;
    additionalInfo?: string;
  } | null;
  variantExtra: Record<
    string,
    {
      price?: number | null;
      compareAtPrice?: number | null;
      barcode?: string;
      colorHex?: string;
      fabric?: string;
      style?: string;
      available?: boolean;
      status?: 'Active' | 'Inactive';
    }
  >;
}

export const EMPTY_PRODUCT_META: ProductExtendedMeta = {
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
  variantExtra: {},
};

const PRODUCT_STATS_KEY = 'product_stats_v1';

interface ProductStatsMap {
  [productId: string]: { views: number; cartAdds: number };
}

function sendErr(res: Response, status: number, message: string, err?: unknown) {
  if (err) {
    console.error(`[AdminCatalog ${status}] ${message}:`, err);
  }
  res.status(status).json({ error: message });
}

async function recordCatalogAudit(
  adminUid: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  try {
    await db.insert(auditLogs).values({ adminUid, action, entityType, entityId, details });
  } catch (err) {
    console.error('[Audit]', err);
  }
  if (entityType === 'product' || entityType === 'category' || entityType === 'brand' || entityType === 'media') {
    emitSyncEvent('catalog', action, entityId);
  }
}

async function getProductMeta(productId: string): Promise<ProductExtendedMeta> {
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, `product_meta:${productId}`))
    .limit(1);
  if (!row || !row.value || typeof row.value !== 'object') return { ...EMPTY_PRODUCT_META };
  return { ...EMPTY_PRODUCT_META, ...(row.value as Partial<ProductExtendedMeta>) };
}

async function saveProductMeta(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db,
  productId: string,
  meta: Partial<ProductExtendedMeta>
) {
  const merged: ProductExtendedMeta = {
    ...EMPTY_PRODUCT_META,
    ...meta,
    relatedProductIds: Array.isArray(meta.relatedProductIds) ? meta.relatedProductIds.slice(0, 24) : [],
    upsellProductIds: Array.isArray(meta.upsellProductIds) ? meta.upsellProductIds.slice(0, 24) : [],
    crossSellProductIds: Array.isArray(meta.crossSellProductIds) ? meta.crossSellProductIds.slice(0, 24) : [],
    bundleProductIds: Array.isArray(meta.bundleProductIds) ? meta.bundleProductIds.slice(0, 24) : [],
    customBadges: Array.isArray(meta.customBadges)
      ? meta.customBadges.map((b) => sanitizeText(b, 40)).filter(Boolean).slice(0, 10)
      : [],
    rawPastedInfo: typeof meta.rawPastedInfo === 'string' ? meta.rawPastedInfo.slice(0, 25000) : '',
    aiOrganizedAt: typeof meta.aiOrganizedAt === 'string' ? meta.aiOrganizedAt : null,
    aiReviewNotes: Array.isArray(meta.aiReviewNotes)
      ? meta.aiReviewNotes.map((n) => sanitizeText(n, 240)).filter(Boolean).slice(0, 20)
      : [],
    designColors: Array.isArray(meta.designColors)
      ? meta.designColors.map((c) => sanitizeText(c, 60)).filter(Boolean).slice(0, 30)
      : [],
    sizeChart:
      meta.sizeChart &&
      Array.isArray(meta.sizeChart.columns) &&
      Array.isArray(meta.sizeChart.rows) &&
      meta.sizeChart.rows.length > 0
        ? {
            unit: sanitizeText(meta.sizeChart.unit || 'in', 16),
            columns: meta.sizeChart.columns.map((c) => sanitizeText(c, 40)).filter(Boolean).slice(0, 12),
            rows: meta.sizeChart.rows
              .filter((r) => r && r.size && r.values && typeof r.values === 'object')
              .slice(0, 24)
              .map((r) => ({
                size: sanitizeText(r.size, 30),
                values: Object.fromEntries(
                  Object.entries(r.values)
                    .slice(0, 12)
                    .map(([k, v]) => [sanitizeText(k, 40), sanitizeText(String(v ?? ''), 30)])
                ),
              })),
          }
        : null,
    formattedSections:
      meta.formattedSections && typeof meta.formattedSections === 'object'
        ? {
            overview: sanitizeText(meta.formattedSections.overview || '', 800),
            highlights: Array.isArray(meta.formattedSections.highlights)
              ? meta.formattedSections.highlights.map((h) => sanitizeText(h, 240)).filter(Boolean).slice(0, 20)
              : [],
            detailedDescription: sanitizeText(meta.formattedSections.detailedDescription || '', 12000),
            fabricAndMaterial: sanitizeText(meta.formattedSections.fabricAndMaterial || '', 800),
            colorInfo: sanitizeText(meta.formattedSections.colorInfo || '', 600),
            sizeInfo: sanitizeText(meta.formattedSections.sizeInfo || '', 600),
            packageContents: sanitizeText(meta.formattedSections.packageContents || '', 600),
            washCare: sanitizeText(meta.formattedSections.washCare || '', 600),
            additionalInfo: sanitizeText(meta.formattedSections.additionalInfo || '', 2000),
          }
        : null,
    canonicalUrl: meta.canonicalUrl && isSafeImageUrl(meta.canonicalUrl) ? meta.canonicalUrl : '',
    socialImageUrl: meta.socialImageUrl && isSafeImageUrl(meta.socialImageUrl) ? meta.socialImageUrl : '',
  };
  await tx
    .insert(siteSettings)
    .values({
      key: `product_meta:${productId}`,
      value: merged as unknown as Record<string, unknown>,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        value: merged as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      },
    });
  return merged;
}

async function getAllProductStats(): Promise<ProductStatsMap> {
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, PRODUCT_STATS_KEY))
    .limit(1);
  if (!row || !row.value || typeof row.value !== 'object') return {};
  return row.value as ProductStatsMap;
}

async function getRealSalesMap(): Promise<Map<string, { unitsSold: number; revenue: number }>> {
  const rows = await db
    .select({
      productId: orderItems.productId,
      unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
      revenue: sql<number>`COALESCE(SUM(${orderItems.price} * ${orderItems.quantity}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(sql`${orders.status} != 'Cancelled'`)
    .groupBy(orderItems.productId);

  const map = new Map<string, { unitsSold: number; revenue: number }>();
  for (const r of rows) {
    if (!r.productId) continue;
    map.set(r.productId, { unitsSold: Number(r.unitsSold || 0), revenue: Number(r.revenue || 0) });
  }
  return map;
}

async function emitAdminLowStockAlert(params: {
  adminUserId: number;
  productId: string;
  productName: string;
  sku: string;
  stock: number;
  threshold: number;
}) {
  if (params.stock > params.threshold) return;
  try {
    await db.insert(notifications).values({
      userId: params.adminUserId, // Strictly scoped to Super Admin, never null!
      title: params.stock === 0 ? `Out of stock: ${params.productName}` : `Low stock: ${params.productName}`,
      message: `SKU ${params.sku} currently has ${params.stock} unit(s) remaining (threshold: ${params.threshold}).`,
      category: 'admin_alert',
      read: false,
    });
  } catch (err) {
    console.error('[LowStockAlert]', err);
  }
}

export async function getProductExtendedBundle(productId: string) {
  const [imgRows, varRows, specRows, invRows, meta] = await Promise.all([
    db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(desc(productImages.isMain), asc(productImages.sortOrder), asc(productImages.id)),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, productId))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
    db
      .select()
      .from(productSpecifications)
      .where(eq(productSpecifications.productId, productId))
      .orderBy(asc(productSpecifications.sortOrder), asc(productSpecifications.id)),
    db.select().from(inventory).where(eq(inventory.productId, productId)).limit(1),
    getProductMeta(productId),
  ]);

  const variantRecords = varRows.map((v) => {
    const extra = meta.variantExtra?.[v.sku || v.label] || {};
    return {
      ...v,
      price: extra.price ?? null,
      compareAtPrice: extra.compareAtPrice ?? null,
      barcode: extra.barcode || '',
      colorHex: extra.colorHex || '',
      fabric: extra.fabric || '',
      style: extra.style || '',
      available: extra.available ?? true,
      status: extra.status || 'Active',
    };
  });

  return {
    images: imgRows,
    variantRecords,
    specifications: specRows,
    inventory: invRows[0] || null,
    meta,
  };
}

// =========================================================================
// ADMIN MEDIA UPLOAD ROUTER (Raw binary streaming up to configurable 20 MB)
// =========================================================================
export const adminMediaRouter = express.Router();
adminMediaRouter.use(requireAdmin);

adminMediaRouter.get('/config', (_req, res) => {
  res.json({
    maxFileSizeMB: MAX_IMAGE_UPLOAD_MB,
    maxFileSizeBytes: MAX_IMAGE_UPLOAD_BYTES,
    maxImagesPerProduct: DEFAULT_MAX_IMAGES_PER_PRODUCT,
    hardMaxImagesPerProduct: HARD_MAX_IMAGES_PER_PRODUCT,
    allowedMimeTypes: Array.from(ALLOWED_IMAGE_MIME_TYPES),
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.heic', '.heif'],
  });
});

adminMediaRouter.post(
  '/upload',
  express.raw({
    type: ['image/*', 'application/octet-stream'],
    limit: `${MAX_IMAGE_UPLOAD_MB + 5}mb`,
  }),
  async (req: AuthRequest, res) => {
    try {
      const rateKey = `admin-media-upload:${req.dbUser!.uid}`;
      if (!checkRateLimit(rateKey, 240, 60 * 1000)) {
        res.status(429).json({ error: 'Upload rate limit reached. Please wait a moment and continue.' });
        return;
      }

      let buffer: Buffer | null = null;
      let filename = sanitizeText(req.query['filename'] || req.headers['x-file-name'] || 'image', 180);
      let altText = sanitizeText(req.query['altText'] || req.headers['x-alt-text'] || '', 300);
      let declaredMime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();

      if (Buffer.isBuffer(req.body) && req.body.byteLength > 0) {
        buffer = req.body;
      } else if (req.body && typeof req.body === 'object' && typeof (req.body as Record<string, unknown>)['base64Data'] === 'string') {
        // Backwards-compatible JSON fallback for small files
        const raw = String((req.body as Record<string, unknown>)['base64Data']);
        const commaIdx = raw.indexOf(',');
        const cleanB64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
        buffer = Buffer.from(cleanB64, 'base64');
        filename = sanitizeText((req.body as Record<string, unknown>)['filename'] || filename, 180);
        altText = sanitizeText((req.body as Record<string, unknown>)['altText'] || altText, 300);
      }

      if (!buffer || buffer.byteLength < 64) {
        res.status(400).json({ error: 'No valid image file received.' });
        return;
      }

      const stored = await processAndStoreImageBuffer(buffer, {
        sourceUrl: '',
        altText: altText || filename.replace(/\.[a-z0-9]+$/i, ''),
        uploadedByUid: req.dbUser!.uid,
        declaredMime,
        minDimension: 0,
      });

      await recordCatalogAudit(req.dbUser!.uid, 'UPLOAD_MEDIA', 'media', stored.mediaAssetId, {
        filename,
        originalSizeBytes: stored.originalSizeBytes,
        optimizedSizeBytes: stored.sizeBytes,
        width: stored.width,
        height: stored.height,
        deduplicated: stored.deduplicated,
      });

      res.status(201).json({
        ...stored,
        filename,
        altText: altText || filename.replace(/\.[a-z0-9]+$/i, ''),
      });
    } catch (err) {
      if (err instanceof SafeUrlError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      sendErr(res, 500, 'Failed to process and store uploaded image.', err);
    }
  }
);

adminMediaRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '').trim();
    if (!id || id.length > 60) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }
    const [inProd, inImp] = await Promise.all([
      db.select({ id: productImages.id }).from(productImages).where(eq(productImages.mediaAssetId, id)).limit(1),
      db.select({ id: productImportImages.id }).from(productImportImages).where(eq(productImportImages.mediaAssetId, id)).limit(1),
    ]);
    if (inProd[0] || inImp[0]) {
      res.json({ ok: true, retained: true, message: 'Image is still referenced by another product and was kept safely.' });
      return;
    }
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    await db.delete(mediaAssets).where(eq(mediaAssets.parentAssetId, id));
    res.json({ ok: true, retained: false });
  } catch (err) {
    sendErr(res, 500, 'Failed to delete media asset.', err);
  }
});

// =========================================================================
// ADMIN CATALOG ROUTER (Advanced Products, Variants, Bulk, Real Analytics)
// =========================================================================
export const adminCatalogRouter = express.Router();
adminCatalogRouter.use(requireAdmin);

const imageInputSchema = z.object({
  mediaAssetId: z.string().nullable().optional(),
  publicUrl: z.string().min(1).max(1000).refine(isSafeImageUrl, 'Invalid image URL'),
  thumbnailUrl: z.string().max(1000).optional().default(''),
  sourceUrl: z.string().max(1000).optional().default(''),
  altText: z.string().max(300).optional().default(''),
  imageType: z.string().max(40).optional().default('gallery'),
  variantLabel: z.string().max(120).optional().default(''),
  sortOrder: z.number().int().min(0).optional().default(0),
  isMain: z.boolean().optional().default(false),
});

const variantInputSchema = z.object({
  sku: z.string().max(80).optional().default(''),
  label: z.string().min(1).max(160),
  color: z.string().max(60).optional().default(''),
  colorHex: z.string().max(20).optional().default(''),
  size: z.string().max(60).optional().default(''),
  fabric: z.string().max(80).optional().default(''),
  style: z.string().max(80).optional().default(''),
  model: z.string().max(80).optional().default(''),
  material: z.string().max(100).optional().default(''),
  dimensions: z.string().max(100).optional().default(''),
  weight: z.string().max(60).optional().default(''),
  imageUrl: z.string().max(1000).optional().default(''),
  price: z.number().int().min(0).nullable().optional(),
  compareAtPrice: z.number().int().min(0).nullable().optional(),
  priceDelta: z.number().int().optional().default(0),
  stock: z.number().int().min(0).default(0),
  barcode: z.string().max(80).optional().default(''),
  available: z.boolean().optional().default(true),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
  specs: z.array(z.object({ label: z.string(), value: z.string() })).optional().default([]),
});

const metaInputSchema = z
  .object({
    subtitle: z.string().max(220).optional(),
    productType: z.string().max(60).optional(),
    scheduledAt: z.string().nullable().optional(),
    compareAtPrice: z.number().int().min(0).nullable().optional(),
    scheduledDiscount: z
      .object({
        percent: z.number().min(0).max(95),
        startsAt: z.string().nullable().optional(),
        endsAt: z.string().nullable().optional(),
        active: z.boolean(),
      })
      .nullable()
      .optional(),
    taxInclusive: z.boolean().optional(),
    trackInventory: z.boolean().optional(),
    allowBackorders: z.boolean().optional(),
    outOfStockLabel: z.string().max(60).optional(),
    lowStockThreshold: z.number().int().min(0).max(10000).optional(),
    shippingLength: z.string().max(40).optional(),
    shippingWidth: z.string().max(40).optional(),
    shippingHeight: z.string().max(40).optional(),
    shippingClass: z.string().max(60).optional(),
    freeShipping: z.boolean().optional(),
    processingTime: z.string().max(80).optional(),
    seoTitle: z.string().max(160).optional(),
    seoDescription: z.string().max(360).optional(),
    canonicalUrl: z.string().max(500).optional(),
    socialImageUrl: z.string().max(600).optional(),
    relatedProductIds: z.array(z.string()).max(24).optional(),
    upsellProductIds: z.array(z.string()).max(24).optional(),
    crossSellProductIds: z.array(z.string()).max(24).optional(),
    bundleProductIds: z.array(z.string()).max(24).optional(),
    customBadges: z.array(z.string().max(40)).max(10).optional(),
    rawPastedInfo: z.string().max(25000).optional(),
    aiOrganizedAt: z.string().nullable().optional(),
    aiReviewNotes: z.array(z.string().max(240)).max(20).optional(),
    designColors: z.array(z.string().max(60)).max(30).optional(),
    sizeChart: z
      .object({
        unit: z.string().max(16).optional(),
        columns: z.array(z.string().max(40)).max(12),
        rows: z
          .array(
            z.object({
              size: z.string().max(30),
              values: z.record(z.string(), z.string().max(30)),
            })
          )
          .max(24),
      })
      .nullable()
      .optional(),
    formattedSections: z
      .object({
        overview: z.string().max(800).optional(),
        highlights: z.array(z.string().max(240)).max(20).optional(),
        detailedDescription: z.string().max(12000).optional(),
        fabricAndMaterial: z.string().max(800).optional(),
        colorInfo: z.string().max(600).optional(),
        sizeInfo: z.string().max(600).optional(),
        packageContents: z.string().max(600).optional(),
        washCare: z.string().max(600).optional(),
        additionalInfo: z.string().max(2000).optional(),
      })
      .nullable()
      .optional(),
  })
  .optional();

const richProductSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(180),
  slug: z.string().max(180).optional(),
  sku: z.string().min(2).max(80),
  barcode: z.string().max(80).optional().default(''),
  description: z.string().max(25000).default(''),
  shortDescription: z.string().max(1000).optional().default(''),
  highlights: z.array(z.string().max(300)).max(30).optional().default([]),
  keyFeatures: z.array(z.string().max(300)).max(30).optional().default([]),
  tags: z.array(z.string().max(60)).max(40).optional().default([]),
  keywords: z.array(z.string().max(80)).max(40).optional().default([]),
  model: z.string().max(120).optional().default(''),
  manufacturer: z.string().max(160).optional().default(''),
  countryOfOrigin: z.string().max(80).optional().default(''),
  careInstructions: z.string().max(1000).optional().default(''),
  packageContents: z.string().max(1000).optional().default(''),
  dimensions: z.string().max(120).optional().default(''),
  weight: z.string().max(60).optional().default(''),
  shippingInfo: z.string().max(600).optional().default(''),
  categoryId: z.string().min(1),
  brandId: z.string().nullable().optional(),
  brandName: z.string().max(120).optional(),
  subcategory: z.string().max(100).default('General'),
  mrp: z.number().int().min(1),
  price: z.number().int().min(1),
  costPrice: z.number().int().min(0).optional().default(0),
  taxPercent: z.number().min(0).max(50).optional().default(18),
  stock: z.number().int().min(0).default(0),
  warrantyInfo: z.string().max(600).optional().default(''),
  image: z.string().max(1000).optional().default(''),
  gallery: z.array(z.string().max(1000)).max(HARD_MAX_IMAGES_PER_PRODUCT).optional().default([]),
  videoUrl: z.string().max(600).optional().default(''),
  artworkKey: z.string().max(60).optional().default(''),
  variants: z.array(z.string().max(160)).max(150).optional().default([]),
  colors: z.array(z.string().max(60)).max(60).optional().default([]),
  sizes: z.array(z.string().max(60)).max(60).optional().default([]),
  material: z.string().max(160).optional().default(''),
  specs: z.array(z.object({ label: z.string().max(120), value: z.string().max(500) })).max(80).optional().default([]),
  featured: z.boolean().optional().default(false),
  trending: z.boolean().optional().default(false),
  bestSeller: z.boolean().optional().default(false),
  newArrival: z.boolean().optional().default(false),
  priceDrop: z.boolean().optional().default(false),
  clearance: z.boolean().optional().default(false),
  gender: z.enum(['men', 'women', 'unisex']).optional().default('unisex'),
  status: z.enum(['Published', 'Draft', 'Scheduled', 'Archived']).default('Published'),
  images: z.array(imageInputSchema).max(HARD_MAX_IMAGES_PER_PRODUCT).optional(),
  variantRecords: z.array(variantInputSchema).max(200).optional(),
  stockReason: z.string().max(200).optional(),
  meta: metaInputSchema,
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

adminCatalogRouter.get('/products', async (req, res) => {
  try {
    const q = String(req.query['q'] || '').trim().toLowerCase();
    const categoryId = String(req.query['categoryId'] || '').trim();
    const brandId = String(req.query['brandId'] || '').trim();
    const gender = String(req.query['gender'] || '').trim().toLowerCase();
    const status = String(req.query['status'] || '').trim();
    const stockState = String(req.query['stock'] || '').trim(); // in | low | out
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : null;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : null;
    const dateFrom = req.query['dateFrom'] ? new Date(String(req.query['dateFrom'])) : null;
    const dateTo = req.query['dateTo'] ? new Date(String(req.query['dateTo'])) : null;
    const sort = String(req.query['sort'] || 'newest').trim();
    const page = Math.max(1, Number(req.query['page'] || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 25)));

    const [allProds, catRows, brandRows, imgCounts, varCounts, invRows, salesMap, statsMap, metaRows] =
      await Promise.all([
        db.select().from(products).orderBy(desc(products.createdAt)),
        db.select().from(categories),
        db.select().from(brands),
        db
          .select({ productId: productImages.productId, count: sql<number>`COUNT(*)::int` })
          .from(productImages)
          .groupBy(productImages.productId),
        db
          .select({ productId: productVariants.productId, count: sql<number>`COUNT(*)::int` })
          .from(productVariants)
          .groupBy(productVariants.productId),
        db.select().from(inventory),
        getRealSalesMap(),
        getAllProductStats(),
        db.select().from(siteSettings).where(sql`${siteSettings.key} LIKE 'product_meta:%'`),
      ]);

    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const brandMap = new Map(brandRows.map((b) => [b.id, b]));
    const imgCountMap = new Map(imgCounts.map((r) => [r.productId, Number(r.count || 0)]));
    const varCountMap = new Map(varCounts.map((r) => [r.productId, Number(r.count || 0)]));
    const invMap = new Map(invRows.map((r) => [r.productId, r]));
    const metaMap = new Map(
      metaRows.map((r) => [r.key.replace('product_meta:', ''), { ...EMPTY_PRODUCT_META, ...(r.value as Partial<ProductExtendedMeta>) }])
    );

    let enriched = allProds.map((p) => {
      const cat = catMap.get(p.categoryId);
      const br = p.brandId ? brandMap.get(p.brandId) : undefined;
      const sales = salesMap.get(p.id) || { unitsSold: 0, revenue: 0 };
      const stats = statsMap[p.id] || { views: 0, cartAdds: 0 };
      const inv = invMap.get(p.id);
      const meta = metaMap.get(p.id) || EMPTY_PRODUCT_META;
      const lowStockThreshold = inv?.lowStockThreshold ?? meta.lowStockThreshold ?? 10;
      const imageCount = Math.max(imgCountMap.get(p.id) || 0, p.gallery?.length || (p.image ? 1 : 0));
      const variantCount = Math.max(varCountMap.get(p.id) || 0, p.variants?.length || 0);
      return {
        ...p,
        taxPercent: Number(p.taxPercent),
        rating: Number(p.rating),
        categoryName: cat?.name || '',
        brandName: br?.name || '',
        lowStockThreshold,
        imageCount,
        variantCount,
        unitsSold: sales.unitsSold,
        revenue: sales.revenue,
        views: stats.views,
        cartAdds: stats.cartAdds,
        meta,
      };
    });

    if (q) {
      enriched = enriched.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.brandName.toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    if (categoryId && categoryId !== 'all') enriched = enriched.filter((p) => p.categoryId === categoryId);
    if (brandId && brandId !== 'all') enriched = enriched.filter((p) => p.brandId === brandId);
    if (gender && gender !== 'all') enriched = enriched.filter((p) => (p.gender || 'unisex').toLowerCase() === gender);
    if (status && status !== 'all') enriched = enriched.filter((p) => p.status === status);
    if (stockState === 'out') enriched = enriched.filter((p) => p.stock === 0);
    if (stockState === 'low') enriched = enriched.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold);
    if (stockState === 'in') enriched = enriched.filter((p) => p.stock > p.lowStockThreshold);
    if (minPrice !== null && Number.isFinite(minPrice)) enriched = enriched.filter((p) => p.price >= minPrice);
    if (maxPrice !== null && Number.isFinite(maxPrice)) enriched = enriched.filter((p) => p.price <= maxPrice);
    if (dateFrom && !Number.isNaN(dateFrom.getTime())) {
      enriched = enriched.filter((p) => new Date(p.createdAt) >= dateFrom);
    }
    if (dateTo && !Number.isNaN(dateTo.getTime())) {
      enriched = enriched.filter((p) => new Date(p.createdAt) <= dateTo);
    }

    enriched.sort((a, b) => {
      switch (sort) {
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'price_asc':
          return a.price - b.price;
        case 'price_desc':
          return b.price - a.price;
        case 'stock_asc':
          return a.stock - b.stock;
        case 'stock_desc':
          return b.stock - a.stock;
        case 'popularity':
          return b.unitsSold - a.unitsSold || b.views - a.views;
        case 'revenue':
          return b.revenue - a.revenue;
        case 'name':
          return a.name.localeCompare(b.name);
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    const total = enriched.length;
    const offset = (page - 1) * limit;
    const items = enriched.slice(offset, offset + limit);

    const genderCounts = {
      all: allProds.length,
      men: allProds.filter((p) => (p.gender || 'unisex').toLowerCase() === 'men').length,
      women: allProds.filter((p) => (p.gender || 'unisex').toLowerCase() === 'women').length,
      unisex: allProds.filter((p) => !p.gender || p.gender.toLowerCase() === 'unisex').length,
    };

    res.json({ products: items, total, page, limit, genderCounts });
  } catch (err) {
    sendErr(res, 500, 'Failed to load admin products catalog.', err);
  }
});

adminCatalogRouter.get('/products/analytics', async (_req, res) => {
  try {
    const [allProds, invRows, salesMap, statsMap] = await Promise.all([
      db.select().from(products),
      db.select().from(inventory),
      getRealSalesMap(),
      getAllProductStats(),
    ]);
    const invMap = new Map(invRows.map((r) => [r.productId, r]));

    let totalUnitsSold = 0;
    let totalRevenue = 0;
    let totalViews = 0;
    let totalCartAdds = 0;
    let publishedCount = 0;
    let draftCount = 0;
    let scheduledCount = 0;
    let archivedCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const perfRows = allProds.map((p) => {
      if (p.status === 'Published') publishedCount++;
      else if (p.status === 'Draft') draftCount++;
      else if (p.status === 'Scheduled') scheduledCount++;
      else if (p.status === 'Archived') archivedCount++;

      const threshold = invMap.get(p.id)?.lowStockThreshold ?? 10;
      if (p.stock === 0) outOfStockCount++;
      else if (p.stock <= threshold) lowStockCount++;

      const s = salesMap.get(p.id) || { unitsSold: 0, revenue: 0 };
      const st = statsMap[p.id] || { views: 0, cartAdds: 0 };
      totalUnitsSold += s.unitsSold;
      totalRevenue += s.revenue;
      totalViews += st.views;
      totalCartAdds += st.cartAdds;

      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        image: p.image,
        price: p.price,
        stock: p.stock,
        lowStockThreshold: threshold,
        status: p.status,
        unitsSold: s.unitsSold,
        revenue: s.revenue,
        views: st.views,
        cartAdds: st.cartAdds,
        conversionRate: st.views > 0 ? Number(((s.unitsSold / st.views) * 100).toFixed(1)) : null,
      };
    });

    const bestPerformers = [...perfRows]
      .filter((r) => r.unitsSold > 0 || r.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold)
      .slice(0, 6);

    const lowConverting = [...perfRows]
      .filter((r) => r.status === 'Published' && r.views >= 3 && r.unitsSold === 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    const lowStockItems = [...perfRows]
      .filter((r) => r.status !== 'Archived' && r.stock <= r.lowStockThreshold)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 12);

    res.json({
      totalProducts: allProds.length,
      publishedCount,
      draftCount,
      scheduledCount,
      archivedCount,
      lowStockCount,
      outOfStockCount,
      totalUnitsSold,
      totalRevenue,
      totalViews,
      totalCartAdds,
      bestPerformers,
      lowConverting,
      lowStockItems,
    });
  } catch (err) {
    sendErr(res, 500, 'Failed to compute real product analytics.', err);
  }
});

adminCatalogRouter.get('/products/:id/full', async (req, res) => {
  try {
    const id = String(req.params['id'] || '').trim();
    const [prod] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [bundle, movements, salesMap, statsMap] = await Promise.all([
      getProductExtendedBundle(prod.id),
      db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.productId, prod.id))
        .orderBy(desc(stockMovements.createdAt))
        .limit(40),
      getRealSalesMap(),
      getAllProductStats(),
    ]);

    const sales = salesMap.get(prod.id) || { unitsSold: 0, revenue: 0 };
    const stats = statsMap[prod.id] || { views: 0, cartAdds: 0 };

    res.json({
      product: {
        ...prod,
        taxPercent: Number(prod.taxPercent),
        rating: Number(prod.rating),
      },
      ...bundle,
      stockMovements: movements,
      analytics: {
        unitsSold: sales.unitsSold,
        revenue: sales.revenue,
        views: stats.views,
        cartAdds: stats.cartAdds,
        conversionRate: stats.views > 0 ? Number(((sales.unitsSold / stats.views) * 100).toFixed(1)) : null,
      },
    });
  } catch (err) {
    sendErr(res, 500, 'Failed to load full product details.', err);
  }
});

async function persistProductGraph(params: {
  isEdit: boolean;
  existingId?: string;
  data: z.infer<typeof richProductSchema>;
  adminUser: NonNullable<AuthRequest['dbUser']>;
}) {
  const { data, isEdit, adminUser } = params;

  if (data.price > data.mrp) {
    throw new SafeUrlError('INVALID_PRICE', 'Selling Price cannot exceed MRP.', 400);
  }
  if (data.videoUrl && !isSafeImageUrl(data.videoUrl)) {
    throw new SafeUrlError('INVALID_VIDEO_URL', 'Video URL must use http:// or https://.', 400);
  }

  // Normalize ordered image gallery
  const normalizedImages = Array.isArray(data.images)
    ? data.images
        .filter((im) => im.publicUrl && isSafeImageUrl(im.publicUrl))
        .slice(0, HARD_MAX_IMAGES_PER_PRODUCT)
        .map((im, idx) => ({ ...im, sortOrder: idx }))
    : null;

  if (normalizedImages && normalizedImages.length > 0 && !normalizedImages.some((im) => im.isMain)) {
    normalizedImages[0].isMain = true;
    normalizedImages[0].imageType = 'main';
  }
  const orderedImages = normalizedImages
    ? [...normalizedImages].sort((a, b) => (a.isMain === b.isMain ? a.sortOrder - b.sortOrder : a.isMain ? -1 : 1))
    : null;

  const mainImageUrl =
    orderedImages && orderedImages.length > 0
      ? orderedImages[0].publicUrl
      : data.image && isSafeImageUrl(data.image)
        ? data.image
        : data.gallery?.[0] || '';
  const galleryUrls =
    orderedImages && orderedImages.length > 0
      ? orderedImages.map((im) => im.publicUrl)
      : (data.gallery || []).filter(isSafeImageUrl);

  // Deduplicate variant combinations safely
  const rawVariants = Array.isArray(data.variantRecords) ? data.variantRecords : null;
  const dedupedVariants: z.infer<typeof variantInputSchema>[] | null = rawVariants
    ? (() => {
        const seen = new Set<string>();
        const out: z.infer<typeof variantInputSchema>[] = [];
        for (const v of rawVariants) {
          const key = v.label.trim().toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          out.push({
            ...v,
            label: v.label.trim(),
            imageUrl: v.imageUrl && isSafeImageUrl(v.imageUrl) ? v.imageUrl : '',
          });
        }
        return out;
      })()
    : null;

  const finalProduct = await db.transaction(async (tx) => {
    let brandId = data.brandId || null;
    if (!brandId && data.brandName && data.brandName.trim()) {
      const bName = data.brandName.trim();
      const bSlug = slugify(bName) || `brand-${crypto.randomBytes(3).toString('hex')}`;
      const existingB = await tx.select().from(brands).where(eq(brands.slug, bSlug)).limit(1);
      if (existingB[0]) {
        brandId = existingB[0].id;
      } else {
        const newBId = `brand-${bSlug.slice(0, 48)}`;
        await tx
          .insert(brands)
          .values({ id: newBId, name: bName, slug: bSlug, description: '', active: true })
          .onConflictDoNothing();
        const [recheck] = await tx.select().from(brands).where(eq(brands.slug, bSlug)).limit(1);
        brandId = recheck?.id || null;
      }
    }

    const baseId = isEdit ? params.existingId! : data.id || `prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    let prevStock = 0;

    if (isEdit) {
      const [existing] = await tx.select().from(products).where(eq(products.id, baseId)).limit(1);
      if (!existing) {
        throw new SafeUrlError('NOT_FOUND', 'Product not found.', 404);
      }
      prevStock = existing.stock;
    }

    const baseSlug = slugify(data.slug || data.name) || `product-${Date.now()}`;
    let finalSlug = baseSlug;
    if (!isEdit) {
      const [dupSlug] = await tx.select({ id: products.id }).from(products).where(eq(products.slug, baseSlug)).limit(1);
      if (dupSlug) finalSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const derivedColors =
      dedupedVariants && dedupedVariants.length > 0
        ? Array.from(new Set(dedupedVariants.map((v) => v.color.trim()).filter(Boolean)))
        : data.colors;
    const derivedSizes =
      dedupedVariants && dedupedVariants.length > 0
        ? Array.from(new Set(dedupedVariants.map((v) => v.size.trim()).filter(Boolean)))
        : data.sizes;
    const derivedVariantLabels =
      dedupedVariants && dedupedVariants.length > 0 ? dedupedVariants.map((v) => v.label) : data.variants;

    const totalStock =
      dedupedVariants && dedupedVariants.length > 0 && data.stock === 0
        ? dedupedVariants.reduce((sum, v) => sum + Math.max(0, v.stock), 0)
        : Math.max(0, Math.floor(data.stock));

    const coreFields = {
      name: data.name.trim(),
      slug: finalSlug,
      sku: data.sku.trim(),
      barcode: (data.barcode || '').trim(),
      description: data.description,
      shortDescription: (data.shortDescription || '').trim(),
      highlights: data.highlights,
      keyFeatures: data.keyFeatures,
      tags: data.tags,
      keywords: data.keywords,
      model: (data.model || '').trim(),
      manufacturer: (data.manufacturer || '').trim(),
      countryOfOrigin: (data.countryOfOrigin || '').trim(),
      careInstructions: (data.careInstructions || '').trim(),
      packageContents: (data.packageContents || '').trim(),
      dimensions: (data.dimensions || '').trim(),
      weight: (data.weight || '').trim(),
      shippingInfo: (data.shippingInfo || '').trim(),
      categoryId: data.categoryId,
      brandId,
      subcategory: (data.subcategory || 'General').trim(),
      mrp: data.mrp,
      price: data.price,
      costPrice: data.costPrice,
      taxPercent: data.taxPercent.toFixed(2),
      stock: totalStock,
      warrantyInfo: (data.warrantyInfo || '').trim(),
      image: mainImageUrl,
      gallery: galleryUrls,
      videoUrl: (data.videoUrl || '').trim(),
      artworkKey: (data.artworkKey || '').trim(),
      variants: derivedVariantLabels,
      colors: derivedColors,
      sizes: derivedSizes,
      material: (data.material || '').trim(),
      specs: data.specs,
      featured: data.featured,
      trending: data.trending,
      bestSeller: data.bestSeller,
      newArrival: data.newArrival,
      priceDrop: data.priceDrop,
      clearance: data.clearance,
      gender: data.gender || 'unisex',
      status: data.status,
      updatedAt: new Date(),
    };

    let savedRow;
    if (isEdit) {
      const [updated] = await tx.update(products).set(coreFields).where(eq(products.id, baseId)).returning();
      savedRow = updated;
    } else {
      const [inserted] = await tx
        .insert(products)
        .values({ id: baseId, ...coreFields })
        .returning();
      savedRow = inserted;
    }

    // Sync normalized product_images
    if (orderedImages) {
      await tx.delete(productImages).where(eq(productImages.productId, savedRow.id));
      if (orderedImages.length > 0) {
        await tx.insert(productImages).values(
          orderedImages.map((im, idx) => ({
            productId: savedRow.id,
            mediaAssetId: im.mediaAssetId || null,
            publicUrl: im.publicUrl,
            thumbnailUrl: im.thumbnailUrl || im.publicUrl,
            sourceUrl: im.sourceUrl || '',
            altText: im.altText || savedRow.name,
            imageType: idx === 0 ? 'main' : im.imageType || 'gallery',
            variantLabel: im.variantLabel || '',
            sortOrder: idx,
            isMain: idx === 0,
          }))
        );
      }
    }

    // Sync normalized product_variants + extra metadata map
    const variantExtra: ProductExtendedMeta['variantExtra'] = {};
    if (dedupedVariants) {
      await tx.delete(productVariants).where(eq(productVariants.productId, savedRow.id));
      if (dedupedVariants.length > 0) {
        await tx.insert(productVariants).values(
          dedupedVariants.map((v, idx) => {
            const sku = (v.sku || `${savedRow.sku}-V${idx + 1}`).trim();
            variantExtra[sku] = {
              price: v.price ?? null,
              compareAtPrice: v.compareAtPrice ?? null,
              barcode: v.barcode || '',
              colorHex: v.colorHex || '',
              fabric: v.fabric || '',
              style: v.style || '',
              available: v.available ?? true,
              status: v.status || 'Active',
            };
            return {
              productId: savedRow.id,
              sku,
              label: v.label,
              color: v.color || '',
              size: v.size || '',
              model: v.model || '',
              material: v.material || v.fabric || '',
              dimensions: v.dimensions || '',
              weight: v.weight || '',
              imageUrl: v.imageUrl || '',
              specs: v.specs || [],
              priceDelta: v.price != null ? v.price - savedRow.price : v.priceDelta || 0,
              stock: Math.max(0, v.stock),
              sortOrder: idx,
            };
          })
        );
      }
    }

    // Sync normalized product_specifications
    await tx.delete(productSpecifications).where(eq(productSpecifications.productId, savedRow.id));
    if (data.specs && data.specs.length > 0) {
      await tx.insert(productSpecifications).values(
        data.specs
          .filter((s) => s.label.trim() && s.value.trim())
          .map((s, idx) => ({
            productId: savedRow.id,
            groupName: 'Specifications',
            label: s.label.trim(),
            value: s.value.trim(),
            sortOrder: idx,
          }))
      );
    }

    // Sync inventory table + low-stock threshold
    const threshold = data.meta?.lowStockThreshold ?? 10;
    await tx
      .insert(inventory)
      .values({
        productId: savedRow.id,
        quantity: totalStock,
        reserved: 0,
        lowStockThreshold: threshold,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: inventory.productId,
        set: {
          quantity: totalStock,
          lowStockThreshold: threshold,
          updatedAt: new Date(),
        },
      });

    // Record stock movement delta
    const delta = isEdit ? totalStock - prevStock : totalStock;
    if (delta !== 0 || !isEdit) {
      await tx.insert(stockMovements).values({
        productId: savedRow.id,
        delta,
        reason: data.stockReason || (isEdit ? 'Product editor stock update' : 'Initial product stock'),
        adminUid: adminUser.uid,
      });
    }

    // Persist extended metadata (SEO, shipping dimensions, scheduled discount, links, badges)
    const { scheduledDiscount: rawScheduledDiscount, ...restMeta } = data.meta || {};
    const normalizedScheduledDiscount = rawScheduledDiscount
      ? {
          percent: rawScheduledDiscount.percent,
          startsAt: rawScheduledDiscount.startsAt ?? null,
          endsAt: rawScheduledDiscount.endsAt ?? null,
          active: rawScheduledDiscount.active,
        }
      : rawScheduledDiscount === null
        ? null
        : undefined;
    const metaToSave: Partial<ProductExtendedMeta> = {
      ...restMeta,
      ...(normalizedScheduledDiscount !== undefined
        ? { scheduledDiscount: normalizedScheduledDiscount }
        : {}),
      lowStockThreshold: threshold,
      ...(dedupedVariants ? { variantExtra } : {}),
    };
    const savedMeta = await saveProductMeta(tx, savedRow.id, metaToSave);

    return { savedRow, savedMeta, threshold };
  });

  await recordCatalogAudit(
    adminUser.uid,
    isEdit ? 'UPDATE_PRODUCT_FULL' : 'CREATE_PRODUCT_FULL',
    'product',
    finalProduct.savedRow.id,
    {
      name: finalProduct.savedRow.name,
      sku: finalProduct.savedRow.sku,
      imagesCount: orderedImages?.length ?? galleryUrls.length,
      variantsCount: dedupedVariants?.length ?? data.variants.length,
      status: finalProduct.savedRow.status,
    }
  );

  await emitAdminLowStockAlert({
    adminUserId: adminUser.id,
    productId: finalProduct.savedRow.id,
    productName: finalProduct.savedRow.name,
    sku: finalProduct.savedRow.sku,
    stock: finalProduct.savedRow.stock,
    threshold: finalProduct.threshold,
  });

  const bundle = await getProductExtendedBundle(finalProduct.savedRow.id);
  return {
    product: {
      ...finalProduct.savedRow,
      taxPercent: Number(finalProduct.savedRow.taxPercent),
      rating: Number(finalProduct.savedRow.rating),
    },
    ...bundle,
  };
}

adminCatalogRouter.post('/products', async (req: AuthRequest, res) => {
  try {
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product details.' });
      return;
    }
    const result = await persistProductGraph({
      isEdit: false,
      data: parsed.data,
      adminUser: req.dbUser!,
    });
    emitSyncEvent('catalog', 'created', result.product.id);
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof SafeUrlError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    sendErr(res, 500, 'Failed to create product (SKU or URL slug may already exist).', err);
  }
});

adminCatalogRouter.put('/products/:id', async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '').trim();
    const parsed = richProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update.' });
      return;
    }
    const result = await persistProductGraph({
      isEdit: true,
      existingId: id,
      data: parsed.data,
      adminUser: req.dbUser!,
    });
    emitSyncEvent('catalog', 'updated', result.product.id);
    res.json(result);
  } catch (err) {
    if (err instanceof SafeUrlError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    sendErr(res, 500, 'Failed to update product (check SKU or slug uniqueness).', err);
  }
});

const bulkActionSchema = z.object({
  productIds: z.array(z.string().min(1)).min(1).max(200),
  action: z.enum(['publish', 'unpublish', 'archive', 'delete', 'set_category', 'set_gender', 'set_discount', 'set_stock']),
  categoryId: z.string().optional(),
  gender: z.enum(['men', 'women', 'unisex']).optional(),
  discountPercent: z.number().min(0).max(90).optional(),
  stock: z.number().int().min(0).optional(),
  reason: z.string().max(180).optional(),
});

adminCatalogRouter.post('/products/bulk', async (req: AuthRequest, res) => {
  try {
    const parsed = bulkActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bulk action request.' });
      return;
    }
    const { productIds, action, categoryId, gender, discountPercent, stock, reason } = parsed.data;
    let affected = 0;
    const skipped: string[] = [];

    if (action === 'publish' || action === 'unpublish' || action === 'archive') {
      const nextStatus = action === 'publish' ? 'Published' : action === 'unpublish' ? 'Draft' : 'Archived';
      const updated = await db
        .update(products)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(inArray(products.id, productIds))
        .returning({ id: products.id });
      affected = updated.length;
      if (affected > 0) emitSyncEvent('catalog', 'updated', 'bulk');
    } else if (action === 'set_category') {
      if (!categoryId) {
        res.status(400).json({ error: 'Select a target category.' });
        return;
      }
      const updated = await db
        .update(products)
        .set({ categoryId, updatedAt: new Date() })
        .where(inArray(products.id, productIds))
        .returning({ id: products.id });
      affected = updated.length;
    } else if (action === 'set_gender') {
      if (!gender) {
        res.status(400).json({ error: 'Select a target gender assignment.' });
        return;
      }
      const updated = await db
        .update(products)
        .set({ gender, updatedAt: new Date() })
        .where(inArray(products.id, productIds))
        .returning({ id: products.id });
      affected = updated.length;
    } else if (action === 'set_discount') {
      const pct = Math.min(90, Math.max(0, Number(discountPercent ?? 0)));
      const rows = await db.select().from(products).where(inArray(products.id, productIds));
      await db.transaction(async (tx) => {
        for (const row of rows) {
          const newPrice = Math.max(1, Math.round(row.mrp * (1 - pct / 100)));
          await tx
            .update(products)
            .set({ price: newPrice, priceDrop: pct >= 10, updatedAt: new Date() })
            .where(eq(products.id, row.id));
          affected++;
        }
      });
    } else if (action === 'set_stock') {
      const qty = Math.max(0, Math.floor(Number(stock ?? 0)));
      const rows = await db.select().from(products).where(inArray(products.id, productIds));
      await db.transaction(async (tx) => {
        for (const row of rows) {
          await tx.update(products).set({ stock: qty, updatedAt: new Date() }).where(eq(products.id, row.id));
          await tx
            .insert(inventory)
            .values({ productId: row.id, quantity: qty, reserved: 0, lowStockThreshold: 10, updatedAt: new Date() })
            .onConflictDoUpdate({
              target: inventory.productId,
              set: { quantity: qty, updatedAt: new Date() },
            });
          await tx.insert(stockMovements).values({
            productId: row.id,
            delta: qty - row.stock,
            reason: reason || 'Bulk stock update',
            adminUid: req.dbUser!.uid,
          });
          affected++;
        }
      });
    } else if (action === 'delete') {
      for (const pid of productIds) {
        try {
          await db.transaction(async (tx) => {
            await tx.update(orderItems).set({ productId: null }).where(eq(orderItems.productId, pid));
            await tx.execute(sql`UPDATE product_imports SET published_product_id = NULL WHERE published_product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_import_approvals WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_categories WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_images WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_specifications WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_variants WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM product_questions WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM reviews WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM stock_movements WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM inventory WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM cart_items WHERE product_id = ${pid}`);
            await tx.execute(sql`DELETE FROM wishlist_items WHERE product_id = ${pid}`);
            await tx.delete(products).where(eq(products.id, pid));
          });
          affected++;
        } catch (delErr) {
          console.error('[bulk-delete] failed for', pid, delErr);
          skipped.push(pid);
        }
      }
      if (affected > 0) emitSyncEvent('catalog', 'deleted', 'bulk');
    }

    await recordCatalogAudit(req.dbUser!.uid, 'BULK_PRODUCT_ACTION', 'product', action, {
      count: affected,
      skippedCount: skipped.length,
    });

    res.json({
      ok: true,
      affected,
      skipped,
      message:
        action === 'delete'
          ? skipped.length > 0
            ? `Deleted ${affected} product(s). ${skipped.length} product(s) could not be deleted — check server logs for details.`
            : `Deleted ${affected} product(s). Past order records remain preserved.`
          : `Successfully applied "${action}" to ${affected} product(s).`,
    });
  } catch (err) {
    sendErr(res, 500, 'Bulk action failed.', err);
  }
});

adminCatalogRouter.post('/products/:id/stock-adjust', async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '').trim();
    const schema = z.object({
      mode: z.enum(['set', 'delta']).default('set'),
      value: z.number().int().min(-100000).max(100000),
      reason: z.string().min(2).max(200).default('Manual inventory adjustment'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid stock adjustment.' });
      return;
    }
    const [orig] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!orig) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const nextStock = parsed.data.mode === 'delta' ? orig.stock + parsed.data.value : parsed.data.value;
    if (nextStock < 0) {
      res.status(400).json({ error: 'Stock cannot become negative.' });
      return;
    }
    await db.transaction(async (tx) => {
      await tx.update(products).set({ stock: nextStock, updatedAt: new Date() }).where(eq(products.id, id));
      await tx
        .insert(inventory)
        .values({ productId: id, quantity: nextStock, reserved: 0, lowStockThreshold: 10, updatedAt: new Date() })
        .onConflictDoUpdate({ target: inventory.productId, set: { quantity: nextStock, updatedAt: new Date() } });
      await tx.insert(stockMovements).values({
        productId: id,
        delta: nextStock - orig.stock,
        reason: parsed.data.reason,
        adminUid: req.dbUser!.uid,
      });
    });

    const [inv] = await db.select().from(inventory).where(eq(inventory.productId, id)).limit(1);
    await emitAdminLowStockAlert({
      adminUserId: req.dbUser!.id,
      productId: id,
      productName: orig.name,
      sku: orig.sku,
      stock: nextStock,
      threshold: inv?.lowStockThreshold ?? 10,
    });

    res.json({ ok: true, stock: nextStock, delta: nextStock - orig.stock });
  } catch (err) {
    sendErr(res, 500, 'Failed to adjust inventory.', err);
  }
});

// =========================================================================
// REAL GEMINI AI PRODUCT ORGANIZER (Meesho / Raw Copy -> Structured Catalog Data)
// =========================================================================
const aiOrganizeSchema = z.object({
  rawText: z.string().trim().min(10, 'Paste at least 10 characters of product information.').max(25000),
  currentTitle: z.string().max(200).optional().default(''),
});

adminCatalogRouter.post('/ai-organize', async (req: AuthRequest, res) => {
  try {
    const ipKey = `ai-organize:${req.dbUser?.uid || req.ip || 'admin'}`;
    if (!checkRateLimit(ipKey, 25, 60 * 1000)) {
      res.status(429).json({ error: 'Too many AI organization requests. Please wait a minute and retry.' });
      return;
    }

    const parsed = aiOrganizeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product text.' });
      return;
    }

    const apiKey = (process.env['GEMINI_API_KEY'] || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini AI is not configured on this server (missing GEMINI_API_KEY). Your pasted text is safely preserved — please retry once the key is added in Settings > Secrets.',
      });
      return;
    }

    const allCats = await db.select().from(categories);
    const allowedCats = allCats.map((c) => ({
      id: c.id,
      name: c.name,
      subcategories: Array.isArray(c.subcategories) ? c.subcategories : [],
    }));

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = `You are VYRAAN's senior luxury fashion catalog editor.
Your job is to read messy pasted product text (commonly copied from Meesho, mixed Hindi/Hinglish/English, unstructured paragraphs, repeated lines, bullet points, specifications, inline size charts) and extract ONLY factual information explicitly present in the input text.

CRITICAL RULES:
1. NEVER invent, guess, or fabricate missing facts (fabric, price, MRP, colour variants, sizes, measurements, country of origin, wash care, warranty, manufacturer, weight).
2. If a field is missing or uncertain, return empty string "", empty array [], or null, and add a short note in "reviewNotes" telling the admin what to verify or fill manually.
3. COLOUR SEPARATION:
   - "purchasableColors": actual selectable product/garment colours the customer buys (e.g. "White", "Black", "Navy Blue", "Aqua Blue").
   - "designColors": colours mentioned ONLY as part of print, embroidery, motif, or pattern (e.g. "dusty rose", "sage green" inside "floral motifs in shades of dusty rose and sage green").
   - Never create fake colour variants.
4. SIZES & SIZE CHART:
   - "sizes": ONLY actual purchasable sizes explicitly listed (e.g. ["S","M","L","XL","XXL"]).
   - "sizeChart": If measurements exist (like "S (Bust Size: 36 in, Shoulder Size: 13 in, Kurta Length Size: 32 in)"), return a clean tabular object with "unit" ("in" or "cm"), ordered "columns" (e.g. ["Bust", "Shoulder", "Kurta Length", "Waist", "Hip"]), and "rows" where each row has "size" and "values" (string array of { column, value } pairs — DO NOT drop any measurement!).
5. SPECIFICATIONS:
   - Include clean key-value pairs in "specs" for every factual detail found (Color, Fabric, Bottomwear Fabric, Fit/Shape, Length, Neck, Sleeve Length, Sleeve Styling, Pattern, Print or Pattern Type, Occasion, Style, Ornamentation, Stitch Type, Combo of, Net Quantity, Generic Name, Brand, Country of Origin, Weight, Manufacturer, etc.). No duplicates!
6. FORMATTED CUSTOMER-FACING DESCRIPTION (in clean, polished English while keeping original factual meaning; if the source is in Hindi/Hinglish, translate accurately to refined English without losing any detail):
   - "formattedSections.overview": 1–2 crisp luxury sentences summarizing the product (NO raw "Name:" / "Fabric:" dumps!).
   - "formattedSections.highlights": 4–8 crisp bullet points of key selling attributes.
   - "formattedSections.detailedDescription": well-structured multi-paragraph editorial description (NO repeated title, NO inline size chart dump).
   - "formattedSections.fabricAndMaterial": clean sentence/line about fabric & material if stated.
   - "formattedSections.colorInfo": clean sentence distinguishing garment colour from print/design colours if stated.
   - "formattedSections.sizeInfo": brief summary of available sizes & fit if stated.
   - "formattedSections.packageContents": what is included (e.g. "1 Kurta, 1 Pant" or "Single" if stated).
   - "formattedSections.washCare": wash/care instructions if stated.
   - "formattedSections.additionalInfo": manufacturer/importer/packer/weight/origin details if stated.
7. Match "suggestedCategoryId" and "suggestedSubcategory" ONLY from the provided VYRAAN Categories list (return "" if list is empty or no match).
8. Infer "gender" strictly from text ("men", "women", or "unisex").`;

    const promptInput = `VYRAAN Existing Categories:
${JSON.stringify(allowedCats)}

Current Draft Title (optional hint): ${parsed.data.currentTitle || '(none)'}

Raw Pasted Product Information:
"""
${parsed.data.rawText}
"""`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptInput,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            brand: { type: 'string' },
            gender: { type: 'string', enum: ['men', 'women', 'unisex'] },
            suggestedCategoryId: { type: 'string' },
            suggestedSubcategory: { type: 'string' },
            productType: { type: 'string' },
            mrp: { type: 'number' },
            price: { type: 'number' },
            shortDescription: { type: 'string' },
            purchasableColors: { type: 'array', items: { type: 'string' } },
            designColors: { type: 'array', items: { type: 'string' } },
            sizes: { type: 'array', items: { type: 'string' } },
            sizeChartUnit: { type: 'string' },
            sizeChartColumns: { type: 'array', items: { type: 'string' } },
            sizeChartRows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  size: { type: 'string' },
                  measurements: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        column: { type: 'string' },
                        value: { type: 'string' },
                      },
                      required: ['column', 'value'],
                    },
                  },
                },
                required: ['size', 'measurements'],
              },
            },
            fabric: { type: 'string' },
            material: { type: 'string' },
            pattern: { type: 'string' },
            fitType: { type: 'string' },
            sleeveType: { type: 'string' },
            neckType: { type: 'string' },
            occasion: { type: 'string' },
            style: { type: 'string' },
            design: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            keyFeatures: { type: 'array', items: { type: 'string' } },
            specs: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  value: { type: 'string' },
                },
                required: ['label', 'value'],
              },
            },
            packageContents: { type: 'string' },
            washCare: { type: 'string' },
            countryOfOrigin: { type: 'string' },
            manufacturer: { type: 'string' },
            manufacturerAddress: { type: 'string' },
            weight: { type: 'string' },
            formattedSections: {
              type: 'object',
              properties: {
                overview: { type: 'string' },
                highlights: { type: 'array', items: { type: 'string' } },
                detailedDescription: { type: 'string' },
                fabricAndMaterial: { type: 'string' },
                colorInfo: { type: 'string' },
                sizeInfo: { type: 'string' },
                packageContents: { type: 'string' },
                washCare: { type: 'string' },
                additionalInfo: { type: 'string' },
              },
              required: ['overview', 'detailedDescription'],
            },
            tags: { type: 'array', items: { type: 'string' } },
            keywords: { type: 'array', items: { type: 'string' } },
            reviewNotes: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'name',
            'gender',
            'shortDescription',
            'purchasableColors',
            'designColors',
            'sizes',
            'highlights',
            'specs',
            'formattedSections',
            'reviewNotes',
          ],
        },
      },
    });

    const outText = interaction.output_text?.trim();
    if (!outText) {
      res.status(502).json({
        error: 'Gemini AI returned an empty response. Your original pasted text is preserved — please retry.',
      });
      return;
    }

    let rawParsed: Record<string, unknown>;
    try {
      rawParsed = JSON.parse(outText) as Record<string, unknown>;
    } catch {
      res.status(502).json({
        error: 'Could not parse AI structured response. Your original pasted text is preserved — please retry.',
      });
      return;
    }

    const str = (v: unknown, max = 500) => sanitizeText(String(v ?? ''), max);
    const strArr = (v: unknown, maxItems = 30, maxLen = 200) =>
      Array.isArray(v)
        ? Array.from(new Set(v.map((x) => str(x, maxLen)).filter(Boolean))).slice(0, maxItems)
        : [];

    const matchedCat = allCats.find((c) => c.id === rawParsed['suggestedCategoryId']);

    const scCols = strArr(rawParsed['sizeChartColumns'], 12, 40);
    const scRowsRaw = Array.isArray(rawParsed['sizeChartRows']) ? rawParsed['sizeChartRows'] : [];
    const scRows = scRowsRaw
      .map((r) => {
        const obj = r as { size?: unknown; measurements?: { column?: unknown; value?: unknown }[] };
        const sizeLabel = str(obj?.size, 30);
        if (!sizeLabel || !Array.isArray(obj?.measurements)) return null;
        const values: Record<string, string> = {};
        for (const m of obj.measurements) {
          const col = str(m?.column, 40);
          const val = str(m?.value, 30);
          if (col && val) {
            values[col] = val;
            if (!scCols.includes(col)) scCols.push(col);
          }
        }
        return Object.keys(values).length > 0 ? { size: sizeLabel, values } : null;
      })
      .filter((x): x is { size: string; values: Record<string, string> } => Boolean(x));

    const sizeChart =
      scRows.length > 0 && scCols.length > 0
        ? {
            unit: str(rawParsed['sizeChartUnit'] || 'in', 16),
            columns: scCols,
            rows: scRows,
          }
        : null;

    const rawSpecs = Array.isArray(rawParsed['specs']) ? rawParsed['specs'] : [];
    const seenSpecLabels = new Set<string>();
    const specs: { label: string; value: string }[] = [];
    for (const item of rawSpecs) {
      const s = item as { label?: unknown; value?: unknown };
      const label = str(s?.label, 120);
      const value = str(s?.value, 400);
      if (!label || !value) continue;
      const key = label.toLowerCase();
      if (seenSpecLabels.has(key)) continue;
      seenSpecLabels.add(key);
      specs.push({ label, value });
    }

    const fsRaw = (rawParsed['formattedSections'] || {}) as Record<string, unknown>;
    const mrpNum = Number(rawParsed['mrp']);
    const priceNum = Number(rawParsed['price']);
    const genderVal = rawParsed['gender'];

    const result = {
      name: str(rawParsed['name'], 180),
      brand: str(rawParsed['brand'], 120),
      gender: (genderVal === 'men' || genderVal === 'women' || genderVal === 'unisex' ? genderVal : 'unisex') as 'men' | 'women' | 'unisex',
      suggestedCategoryId: matchedCat?.id || '',
      suggestedCategoryName: matchedCat?.name || '',
      suggestedSubcategory: str(rawParsed['suggestedSubcategory'], 100),
      productType: str(rawParsed['productType'], 80),
      mrp: Number.isFinite(mrpNum) && mrpNum > 0 ? Math.round(mrpNum) : null,
      price: Number.isFinite(priceNum) && priceNum > 0 ? Math.round(priceNum) : null,
      shortDescription: str(rawParsed['shortDescription'], 600),
      purchasableColors: strArr(rawParsed['purchasableColors'], 30, 50),
      designColors: strArr(rawParsed['designColors'], 30, 50),
      sizes: strArr(rawParsed['sizes'], 24, 30),
      sizeChart,
      fabric: str(rawParsed['fabric'], 160),
      material: str(rawParsed['material'] || rawParsed['fabric'], 160),
      pattern: str(rawParsed['pattern'], 120),
      fitType: str(rawParsed['fitType'], 120),
      sleeveType: str(rawParsed['sleeveType'], 120),
      neckType: str(rawParsed['neckType'], 120),
      occasion: str(rawParsed['occasion'], 120),
      style: str(rawParsed['style'], 120),
      design: str(rawParsed['design'], 160),
      highlights: strArr(rawParsed['highlights'], 20, 240),
      keyFeatures: strArr(rawParsed['keyFeatures'], 20, 240),
      specs,
      packageContents: str(rawParsed['packageContents'], 600),
      washCare: str(rawParsed['washCare'], 600),
      countryOfOrigin: str(rawParsed['countryOfOrigin'], 80),
      manufacturer: str(rawParsed['manufacturer'], 180),
      manufacturerAddress: str(rawParsed['manufacturerAddress'], 400),
      weight: str(rawParsed['weight'], 60),
      formattedSections: {
        overview: str(fsRaw['overview'], 800),
        highlights: strArr(fsRaw['highlights'], 20, 240),
        detailedDescription: str(fsRaw['detailedDescription'], 12000),
        fabricAndMaterial: str(fsRaw['fabricAndMaterial'], 800),
        colorInfo: str(fsRaw['colorInfo'], 600),
        sizeInfo: str(fsRaw['sizeInfo'], 600),
        packageContents: str(fsRaw['packageContents'], 600),
        washCare: str(fsRaw['washCare'], 600),
        additionalInfo: str(fsRaw['additionalInfo'], 2000),
      },
      tags: strArr(rawParsed['tags'], 20, 60),
      keywords: strArr(rawParsed['keywords'], 24, 80),
      reviewNotes: strArr(rawParsed['reviewNotes'], 20, 240),
      organizedAt: new Date().toISOString(),
    };

    res.json({ ok: true, organized: result });
  } catch (err) {
    const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 500;
    const rawMsg = err instanceof Error ? err.message : 'AI organization failed.';
    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
      res.status(429).json({ error: 'Gemini AI rate limit/quota reached. Wait briefly or check your key quota. Your pasted text is preserved.' });
      return;
    }
    if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
      res.status(502).json({ error: 'Gemini API key error. Please check your GEMINI_API_KEY in Settings > Secrets. Your pasted text is preserved.' });
      return;
    }
    sendErr(res, 502, `AI organization failed: ${rawMsg}. Your original pasted text is preserved — please retry.`, err);
  }
});

// =========================================================================
// PUBLIC REAL EVENT TRACKER (Views & Add-to-Cart for Real Conversion Analytics)
// =========================================================================
export const publicProductStatsRouter = express.Router();

publicProductStatsRouter.post('/api/products/:id/track', async (req, res) => {
  try {
    const id = String(req.params['id'] || '').trim();
    const event = String(req.body?.event || '').trim();
    if (!id || (event !== 'view' && event !== 'cart_add')) {
      res.status(400).json({ error: 'Invalid event.' });
      return;
    }
    const ipKey = `track:${req.ip || 'anon'}:${event}`;
    if (!checkRateLimit(ipKey, 60, 60 * 1000)) {
      res.status(204).end();
      return;
    }
    const [exists] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
    if (!exists) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const map = await getAllProductStats();
    const curr = map[id] || { views: 0, cartAdds: 0 };
    if (event === 'view') curr.views += 1;
    else curr.cartAdds += 1;
    map[id] = curr;
    await db
      .insert(siteSettings)
      .values({ key: PRODUCT_STATS_KEY, value: map, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value: map, updatedAt: new Date() },
      });
    res.json({ ok: true });
  } catch {
    res.status(204).end();
  }
});
