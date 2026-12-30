import crypto from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  categories,
  importedProductData,
  productImportErrors,
  productImportHistory,
  productImportImages,
  productImportSources,
  productImports,
} from '../../db/schema.ts';
import { DEFAULT_IMPORT_SOURCES, extractProductFromUrl, matchSourceAdapter } from './adapters.ts';
import { enrichExtractedProduct } from './aiHelper.ts';
import { downloadAndStoreRemoteImage } from './media.ts';
import { SafeUrlError, validateSafeRemoteUrl } from './security.ts';

export async function ensureImportSourcesSeeded() {
  for (const src of DEFAULT_IMPORT_SOURCES) {
    await db
      .insert(productImportSources)
      .values({
        id: src.id,
        name: src.name,
        domains: src.domains,
        adapterType: src.adapterType,
        priority: src.priority,
        supportStatus: src.supportStatus,
        extractionMethod: src.extractionMethod,
        notes: src.notes,
        requiresEnvKeys: src.requiresEnvKeys,
        enabled: src.enabled,
      })
      .onConflictDoUpdate({
        target: productImportSources.id,
        set: {
          name: src.name,
          domains: src.domains,
          adapterType: src.adapterType,
          priority: src.priority,
          supportStatus: src.supportStatus,
          extractionMethod: src.extractionMethod,
          notes: src.notes,
          requiresEnvKeys: src.requiresEnvKeys,
        },
      });
  }
}

async function logHistory(
  importId: string,
  stage: string,
  status: 'info' | 'success' | 'warning' | 'error',
  message: string,
  metadata: Record<string, unknown> = {}
) {
  await db.insert(productImportHistory).values({
    importId,
    stage,
    status,
    message: message.slice(0, 1000),
    metadata,
  });
}

async function logError(
  importId: string,
  stage: string,
  errorCode: string,
  message: string,
  fieldName = ''
) {
  await db.insert(productImportErrors).values({
    importId,
    stage,
    fieldName,
    errorCode,
    message: message.slice(0, 1000),
  });
}

async function updateStage(
  importId: string,
  stage: string,
  progressPercent: number,
  status: 'queued' | 'processing' | 'completed' | 'partial' | 'failed' = 'processing'
) {
  await db
    .update(productImports)
    .set({
      currentStage: stage,
      progressPercent,
      status,
      updatedAt: new Date(),
    })
    .where(eq(productImports.id, importId));
}

function computeFieldStats(data: {
  title: string;
  brand: string;
  model: string;
  sku: string;
  barcode: string;
  shortDescription: string;
  fullDescription: string;
  highlights: string[];
  specifications: unknown[];
  variants: unknown[];
  imagesCount: number;
  sourceMrp: number | null;
  sourcePrice: number | null;
  manufacturer: string;
  countryOfOrigin: string;
  material: string;
  careInstructions: string;
  warrantyInfo: string;
  packageContents: string;
  dimensions: string;
  weight: string;
}) {
  const checks: [string, boolean][] = [
    ['title', Boolean(data.title)],
    ['brand', Boolean(data.brand)],
    ['model', Boolean(data.model)],
    ['sku', Boolean(data.sku)],
    ['barcode', Boolean(data.barcode)],
    ['shortDescription', Boolean(data.shortDescription)],
    ['fullDescription', Boolean(data.fullDescription)],
    ['highlights', data.highlights.length > 0],
    ['specifications', data.specifications.length > 0],
    ['variants', data.variants.length > 0],
    ['images', data.imagesCount > 0],
    ['sourceMrp', data.sourceMrp !== null],
    ['sourcePrice', data.sourcePrice !== null],
    ['manufacturer', Boolean(data.manufacturer)],
    ['countryOfOrigin', Boolean(data.countryOfOrigin)],
    ['material', Boolean(data.material)],
    ['careInstructions', Boolean(data.careInstructions)],
    ['warrantyInfo', Boolean(data.warrantyInfo)],
    ['packageContents', Boolean(data.packageContents)],
    ['dimensions', Boolean(data.dimensions)],
    ['weight', Boolean(data.weight)],
  ];
  const extractedCount = checks.filter(([, ok]) => ok).length;
  const missingFields = checks.filter(([, ok]) => !ok).map(([k]) => k);
  return { extractedCount, missingFields };
}

export async function createImportJob(params: {
  sourceUrl: string;
  adminUid: string;
  adminEmail: string;
  batchId?: string;
}): Promise<{ id: string; sourceUrl: string; domain: string; sourceId: string }> {
  const id = `imp_${crypto.randomBytes(8).toString('hex')}`;
  let domain = '';
  try {
    domain = new URL(params.sourceUrl.trim()).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    domain = '';
  }
  const adapter = matchSourceAdapter(params.sourceUrl);
  await db.insert(productImports).values({
    id,
    batchId: params.batchId || '',
    sourceUrl: params.sourceUrl.trim().slice(0, 2048),
    normalizedUrl: params.sourceUrl.trim().slice(0, 2048),
    domain,
    sourceId: adapter.id,
    status: 'queued',
    currentStage: 'Validating URL',
    progressPercent: 5,
    importedByUid: params.adminUid,
    importedByEmail: params.adminEmail,
  });
  await logHistory(id, 'Validating URL', 'info', 'Import job queued.');
  return { id, sourceUrl: params.sourceUrl.trim(), domain, sourceId: adapter.id };
}

export async function executeImportJob(importId: string): Promise<void> {
  const [job] = await db.select().from(productImports).where(eq(productImports.id, importId)).limit(1);
  if (!job) return;

  try {
    // Clear previous staged rows on retry
    await db.delete(productImportImages).where(eq(productImportImages.importId, importId));
    await db.delete(productImportErrors).where(eq(productImportErrors.importId, importId));

    // Stage 1: Validating URL (real SSRF & DNS check)
    await updateStage(importId, 'Validating URL', 10, 'processing');
    let validatedUrl: URL;
    try {
      validatedUrl = await validateSafeRemoteUrl(job.sourceUrl);
    } catch (err) {
      const code = err instanceof SafeUrlError ? err.code : 'INVALID_URL';
      const msg = err instanceof Error ? err.message : 'Invalid URL.';
      await logError(importId, 'Validating URL', code, msg, 'sourceUrl');
      await logHistory(importId, 'Validating URL', 'error', msg);
      await db
        .update(productImports)
        .set({
          status: 'failed',
          currentStage: 'Import failed',
          progressPercent: 100,
          errorSummary: msg,
          updatedAt: new Date(),
        })
        .where(eq(productImports.id, importId));
      return;
    }

    const domain = validatedUrl.hostname.toLowerCase().replace(/^www\./, '');
    await db
      .update(productImports)
      .set({ normalizedUrl: validatedUrl.toString(), domain, updatedAt: new Date() })
      .where(eq(productImports.id, importId));
    await logHistory(importId, 'Validating URL', 'success', `Validated safe public HTTPS/HTTP host: ${domain}`);

    // Stage 2: Checking source support
    await updateStage(importId, 'Checking source support', 22);
    const adapter = matchSourceAdapter(validatedUrl.toString());
    await db.update(productImports).set({ sourceId: adapter.id }).where(eq(productImports.id, importId));
    await logHistory(
      importId,
      'Checking source support',
      adapter.supportStatus === 'active' ? 'success' : 'warning',
      `Matched adapter: ${adapter.name} (${adapter.supportStatus}). ${adapter.extractionMethod}`
    );

    // Stage 3 & 4: Fetching product page + extracting data
    await updateStage(importId, 'Fetching product page', 38);
    const result = await extractProductFromUrl(validatedUrl.toString());

    if (result.blockedReason) {
      await logError(importId, 'Fetching product page', 'SOURCE_BLOCKED', result.blockedReason);
      await logHistory(importId, 'Fetching product page', 'error', result.blockedReason);
      await db
        .update(productImports)
        .set({
          status: 'failed',
          currentStage: 'Import failed',
          progressPercent: 100,
          extractionMethod: result.payload.extractionMethod,
          errorSummary: result.blockedReason,
          updatedAt: new Date(),
        })
        .where(eq(productImports.id, importId));
      return;
    }

    await updateStage(importId, 'Extracting product information', 52);
    const payload = result.payload;
    await db
      .update(productImports)
      .set({ sourceId: result.adapter.id, extractionMethod: payload.extractionMethod })
      .where(eq(productImports.id, importId));
    await logHistory(
      importId,
      'Extracting product information',
      'success',
      `Extracted via ${payload.extractionMethod}: title="${payload.title || '—'}", specs=${payload.specifications.length}, highlights=${payload.highlights.length}`
    );

    for (const w of payload.warnings) {
      await logError(importId, w.stage, w.errorCode, w.message, w.fieldName || '');
    }

    // Stage 5: Extracting variants & category suggestion (optional Gemini formatting)
    await updateStage(importId, 'Extracting variants', 64);
    const allCats = await db.select().from(categories).where(eq(categories.active, true)).orderBy(asc(categories.sortOrder));
    const enriched = await enrichExtractedProduct(payload, allCats);
    await logHistory(
      importId,
      'Extracting variants',
      'success',
      `Found ${payload.variants.length} variant(s). Suggested category: ${enriched.suggestedCategoryName} / ${enriched.suggestedSubcategory}${enriched.aiFormatted ? ' (AI formatted)' : ''}.`
    );

    // Stage 6 & 7: Retrieving and processing product images concurrently into permanent PostgreSQL storage
    await updateStage(importId, 'Retrieving product images', 75);
    const maxImages = 16;
    const candidates = payload.images.slice(0, maxImages);
    type DownloadOutcome =
      | { ok: true; index: number; cand: (typeof candidates)[number]; stored: Awaited<ReturnType<typeof downloadAndStoreRemoteImage>> }
      | { ok: false; index: number; cand: (typeof candidates)[number]; errorMsg: string };

    const outcomes: DownloadOutcome[] = new Array(candidates.length);
    const imgConcurrency = Math.min(4, Math.max(1, candidates.length));
    let nextIdx = 0;
    const downloadWorker = async () => {
      while (true) {
        const i = nextIdx++;
        if (i >= candidates.length) break;
        const cand = candidates[i];
        try {
          const stored = await downloadAndStoreRemoteImage(cand.sourceUrl, {
            altText: cand.altText || payload.title,
            uploadedByUid: job.importedByUid,
            minDimension: candidates.length === 1 ? 40 : 120,
          });
          outcomes[i] = { ok: true, index: i, cand, stored };
        } catch (err) {
          outcomes[i] = {
            ok: false,
            index: i,
            cand,
            errorMsg: err instanceof Error ? err.message : 'Failed to download image.',
          };
        }
      }
    };
    await Promise.all(Array.from({ length: imgConcurrency }, () => downloadWorker()));

    await updateStage(importId, 'Processing images', 86);
    let storedCount = 0;
    let failedImgCount = 0;
    const seenHashes = new Set<string>();
    const imageUrlMap = new Map<string, string>(); // sourceUrl -> permanent /api/media/...

    for (const outcome of outcomes) {
      if (!outcome) continue;
      if (!outcome.ok) {
        failedImgCount++;
        await db.insert(productImportImages).values({
          importId,
          sourceUrl: outcome.cand.sourceUrl,
          altText: outcome.cand.altText || payload.title,
          imageType: outcome.cand.imageType || 'gallery',
          sortOrder: outcome.index,
          isMain: false,
          removed: true,
          downloadStatus: 'failed',
          errorMessage: outcome.errorMsg.slice(0, 300),
        });
        await logError(
          importId,
          'Processing images',
          'IMAGE_DOWNLOAD_FAILED',
          `${outcome.errorMsg} (${outcome.cand.sourceUrl.slice(0, 120)})`,
          'images'
        );
        continue;
      }

      const { cand, stored, index } = outcome;
      imageUrlMap.set(cand.sourceUrl, stored.publicUrl);
      if (seenHashes.has(stored.sha256)) {
        await db.insert(productImportImages).values({
          importId,
          sourceUrl: cand.sourceUrl,
          mediaAssetId: stored.mediaAssetId,
          thumbnailAssetId: stored.thumbnailAssetId,
          publicUrl: stored.publicUrl,
          thumbnailUrl: stored.thumbnailUrl,
          altText: cand.altText || payload.title,
          imageType: 'gallery',
          variantLabel: cand.variantLabel || '',
          sha256: stored.sha256,
          width: stored.width,
          height: stored.height,
          sizeBytes: stored.sizeBytes,
          mimeType: stored.mimeType,
          sortOrder: index,
          isMain: false,
          removed: true,
          downloadStatus: 'duplicate',
          errorMessage: 'Duplicate image skipped automatically.',
        });
        continue;
      }
      seenHashes.add(stored.sha256);
      await db.insert(productImportImages).values({
        importId,
        sourceUrl: cand.sourceUrl,
        mediaAssetId: stored.mediaAssetId,
        thumbnailAssetId: stored.thumbnailAssetId,
        publicUrl: stored.publicUrl,
        thumbnailUrl: stored.thumbnailUrl,
        altText: cand.altText || payload.title,
        imageType: storedCount === 0 ? 'main' : cand.imageType || 'gallery',
        variantLabel: cand.variantLabel || '',
        sha256: stored.sha256,
        width: stored.width,
        height: stored.height,
        sizeBytes: stored.sizeBytes,
        mimeType: stored.mimeType,
        sortOrder: storedCount,
        isMain: storedCount === 0,
        removed: false,
        downloadStatus: 'stored',
      });
      storedCount++;
    }

    await logHistory(
      importId,
      'Processing images',
      storedCount > 0 ? 'success' : candidates.length > 0 ? 'warning' : 'info',
      `Stored ${storedCount} unique image(s) permanently in PostgreSQL (${failedImgCount} failed, ${candidates.length} attempted).`
    );

    // Map variant image URLs to permanent /api/media/... URLs where downloaded
    const mappedVariants = payload.variants.map((v) => ({
      ...v,
      imageUrl: v.imageUrl && imageUrlMap.has(v.imageUrl) ? imageUrlMap.get(v.imageUrl) : v.imageUrl || '',
    }));

    // Stage 8: Preparing preview (NEVER copy source pricing into vyraanMrp/vyraanPrice!)
    await updateStage(importId, 'Preparing preview', 95);

    const stats = computeFieldStats({
      title: payload.title,
      brand: payload.brand,
      model: payload.model,
      sku: payload.sku,
      barcode: payload.barcode,
      shortDescription: enriched.shortDescription,
      fullDescription: enriched.fullDescription,
      highlights: enriched.highlights,
      specifications: payload.specifications,
      variants: mappedVariants,
      imagesCount: storedCount,
      sourceMrp: payload.sourceMrp,
      sourcePrice: payload.sourcePrice,
      manufacturer: payload.manufacturer,
      countryOfOrigin: payload.countryOfOrigin,
      material: payload.material,
      careInstructions: payload.careInstructions,
      warrantyInfo: payload.warrantyInfo,
      packageContents: payload.packageContents,
      dimensions: payload.dimensions,
      weight: payload.weight,
    });

    await db
      .insert(importedProductData)
      .values({
        importId,
        title: payload.title,
        brand: payload.brand,
        model: payload.model,
        sku: payload.sku,
        barcode: payload.barcode,
        shortDescription: enriched.shortDescription,
        fullDescription: enriched.fullDescription,
        highlights: enriched.highlights,
        keyFeatures: enriched.keyFeatures,
        specifications: payload.specifications,
        suggestedCategoryId: enriched.suggestedCategoryId,
        suggestedCategoryName: enriched.suggestedCategoryName,
        suggestedSubcategory: enriched.suggestedSubcategory,
        tags: enriched.tags,
        keywords: enriched.keywords,
        sourceMrp: payload.sourceMrp !== null ? payload.sourceMrp.toFixed(2) : null,
        sourcePrice: payload.sourcePrice !== null ? payload.sourcePrice.toFixed(2) : null,
        sourceDiscount: payload.sourceDiscount,
        sourceCurrency: payload.sourceCurrency,
        // Strictly leave VYRAAN pricing & stock empty for manual Admin entry
        vyraanMrp: null,
        vyraanPrice: null,
        vyraanStock: null,
        variantsJson: mappedVariants,
        videosJson: payload.videos,
        manufacturer: payload.manufacturer,
        countryOfOrigin: payload.countryOfOrigin,
        material: payload.material,
        careInstructions: payload.careInstructions,
        warrantyInfo: payload.warrantyInfo,
        packageContents: payload.packageContents,
        dimensions: payload.dimensions,
        weight: payload.weight,
        shippingInfo: payload.shippingInfo,
        rawExtractedJson: payload.rawMeta,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: importedProductData.importId,
        set: {
          title: payload.title,
          brand: payload.brand,
          model: payload.model,
          sku: payload.sku,
          barcode: payload.barcode,
          shortDescription: enriched.shortDescription,
          fullDescription: enriched.fullDescription,
          highlights: enriched.highlights,
          keyFeatures: enriched.keyFeatures,
          specifications: payload.specifications,
          suggestedCategoryId: enriched.suggestedCategoryId,
          suggestedCategoryName: enriched.suggestedCategoryName,
          suggestedSubcategory: enriched.suggestedSubcategory,
          tags: enriched.tags,
          keywords: enriched.keywords,
          sourceMrp: payload.sourceMrp !== null ? payload.sourceMrp.toFixed(2) : null,
          sourcePrice: payload.sourcePrice !== null ? payload.sourcePrice.toFixed(2) : null,
          sourceDiscount: payload.sourceDiscount,
          sourceCurrency: payload.sourceCurrency,
          vyraanMrp: null,
          vyraanPrice: null,
          vyraanStock: null,
          variantsJson: mappedVariants,
          videosJson: payload.videos,
          manufacturer: payload.manufacturer,
          countryOfOrigin: payload.countryOfOrigin,
          material: payload.material,
          careInstructions: payload.careInstructions,
          warrantyInfo: payload.warrantyInfo,
          packageContents: payload.packageContents,
          dimensions: payload.dimensions,
          weight: payload.weight,
          shippingInfo: payload.shippingInfo,
          rawExtractedJson: payload.rawMeta,
          updatedAt: new Date(),
        },
      });

    const isPartial = !payload.title || storedCount === 0 || failedImgCount > 0 || !payload.fullDescription;
    const finalStatus = payload.title ? (isPartial ? 'partial' : 'completed') : 'failed';
    const finalStage =
      finalStatus === 'completed'
        ? 'Import completed'
        : finalStatus === 'partial'
          ? 'Partial import'
          : 'Import failed';

    await db
      .update(productImports)
      .set({
        status: finalStatus,
        currentStage: finalStage,
        progressPercent: 100,
        extractedFieldsCount: stats.extractedCount,
        missingFields: stats.missingFields,
        imageCount: storedCount,
        failedImageCount: failedImgCount,
        aiFormatted: enriched.aiFormatted,
        errorSummary:
          finalStatus === 'partial'
            ? `Imported with ${stats.missingFields.length} missing field(s) and ${failedImgCount} failed image(s).`
            : finalStatus === 'failed'
              ? 'Could not extract a product title from this page.'
              : '',
        updatedAt: new Date(),
      })
      .where(eq(productImports.id, importId));

    await logHistory(
      importId,
      finalStage,
      finalStatus === 'completed' ? 'success' : finalStatus === 'partial' ? 'warning' : 'error',
      `Preview ready: ${stats.extractedCount} field(s) extracted, ${storedCount} image(s) stored. Enter VYRAAN MRP, Selling Price, and Stock to publish.`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected extraction error.';
    console.error(`[Importer ${importId}]`, err);
    await logError(importId, 'Extracting product information', 'UNEXPECTED_ERROR', msg);
    await logHistory(importId, 'Import failed', 'error', msg);
    await db
      .update(productImports)
      .set({
        status: 'failed',
        currentStage: 'Import failed',
        progressPercent: 100,
        errorSummary: msg,
        updatedAt: new Date(),
      })
      .where(eq(productImports.id, importId));
  }
}

export async function runBulkQueue(importIds: string[], concurrency = 2) {
  let idx = 0;
  const worker = async () => {
    while (idx < importIds.length) {
      const current = importIds[idx++];
      await executeImportJob(current);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, importIds.length) }, () => worker()));
}

export async function getFullImportJob(importId: string) {
  const [job] = await db.select().from(productImports).where(eq(productImports.id, importId)).limit(1);
  if (!job) return null;
  const [dataRows, images, errors, history] = await Promise.all([
    db.select().from(importedProductData).where(eq(importedProductData.importId, importId)).limit(1),
    db
      .select()
      .from(productImportImages)
      .where(eq(productImportImages.importId, importId))
      .orderBy(asc(productImportImages.sortOrder), asc(productImportImages.id)),
    db
      .select()
      .from(productImportErrors)
      .where(eq(productImportErrors.importId, importId))
      .orderBy(asc(productImportErrors.id)),
    db
      .select()
      .from(productImportHistory)
      .where(eq(productImportHistory.importId, importId))
      .orderBy(desc(productImportHistory.id)),
  ]);
  return { job, data: dataRows[0] || null, images, errors, history };
}
