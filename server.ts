import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { and, asc, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  addresses,
  auditLogs,
  banners,
  brands,
  cartItems,
  categories,
  complaints,
  notifications,
  orderItems,
  orders,
  productQuestions,
  products,
  referrals,
  reviews,
  searchLogs,
  siteSettings,
  stockMovements,
  suppliers,
  supportTickets,
  users,
  wishlistItems,
  wishlists,
} from './src/db/schema.ts';
import { seedDatabase } from './src/db/seed.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  clearSessionCookie,
  createSignedSessionToken,
  guardAdminPageRoute,
  isGoogleSignIn,
  isSuperAdminUser,
  optionalAuth,
  parseCookies,
  requireAdmin,
  requireAuth,
  revokeSignedSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  syncFirebaseUser,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { ensureImportSourcesSeeded } from './src/lib/importer/engine.ts';
import { importerAdminRouter, mediaRouter } from './src/routes/importer.ts';
import {
  adminCatalogRouter,
  adminMediaRouter,
  getProductExtendedBundle,
  publicProductStatsRouter,
} from './src/routes/adminCatalog.ts';
import {
  createUpiTransactionForOrder,
  directUpiAdminRouter,
  directUpiPublicRouter,
  ensureDirectUpiTables,
  getDirectUpiSettings,
  getPublicUpiConfig,
  isValidUpiId,
} from './src/routes/directUpi.ts';
import { aiShopperRouter } from './src/routes/aiShopper.ts';
import {
  ensureVyraanAiTables,
  recordServerErrorForAi,
  vyraanAdminAiRouter,
  vyraanCustomerAiRouter,
} from './src/routes/vyraanAi.ts';
import { attachSseClient, emitSyncEvent, getCurrentSyncState, type SyncScope } from './src/lib/syncBus.ts';
import { createBrandLogoHandler, embeddedLogoUrl } from './src/lib/brandLogoDelivery.ts';

const app = express();
const PORT = Number(process.env['PORT'] || 3000);
const isProd = process.env['NODE_ENV'] === 'production';

// Trust proxy for accurate rate/IP handling behind Cloud Run
app.set('trust proxy', 1);

interface RawBodyRequest extends express.Request {
  rawBody?: Buffer;
}

app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = buf;
    },
  })
);

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Prevent stale caching of all dynamic API responses across mobile browsers, CDN, and proxies
app.use('/api', (req, res, next) => {
  if (req.path !== '/sync/stream') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }
  next();
});

// Optional explicit CORS allowlist for direct frontend -> backend deployments
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (allowedOrigins.length > 0) {
  app.use((req, res, next) => {
    const reqOrigin = String(req.headers.origin || '').replace(/\/+$/, '');
    if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
}

// Helper: sanitize unexpected errors so SQL internals never leak
function sendError(res: Response, status: number, message: string, err?: unknown) {
  if (err) {
    console.error(`[API ${status}] ${message}:`, err);
    if (status >= 500) {
      recordServerErrorForAi(message, status, err);
    }
  }
  res.status(status).json({ error: message });
}

// =========================================================================
// HARDENED RAZORPAY CONFIGURATION, MODE DETECTION & ERROR CLASSIFICATION
// =========================================================================
type RazorpayMode = 'test' | 'live' | 'unset';

function detectKeyMode(keyId: string): RazorpayMode {
  const k = keyId.trim();
  if (k.startsWith('rzp_live_')) return 'live';
  if (k.startsWith('rzp_test_')) return 'test';
  return 'unset';
}

function getRazorpayConfig() {
  const keyId = (process.env['RAZORPAY_KEY_ID'] || '').trim();
  const keySecret = (process.env['RAZORPAY_KEY_SECRET'] || '').trim();
  const webhookSecret = (process.env['RAZORPAY_WEBHOOK_SECRET'] || '').trim();
  const viteKeyId = (process.env['VITE_RAZORPAY_KEY_ID'] || '').trim();

  const backendMode = detectKeyMode(keyId);
  const viteMode = viteKeyId ? detectKeyMode(viteKeyId) : 'unset';
  const keyMismatch = Boolean(
    keyId &&
      viteKeyId &&
      (keyId !== viteKeyId || (backendMode !== 'unset' && viteMode !== 'unset' && backendMode !== viteMode))
  );
  const keyMismatchMessage = keyMismatch
    ? 'RAZORPAY_KEY_ID (server) and VITE_RAZORPAY_KEY_ID (frontend) do not match or mix Test/Live modes. Align both keys before accepting payments.'
    : '';

  const enabled = Boolean(keyId && keySecret && backendMode !== 'unset' && !keyMismatch);
  const keyIdPrefix = keyId ? keyId.slice(0, 14) : '';
  const testModeWarning =
    backendMode === 'test'
      ? 'TEST MODE is active (rzp_test_*). Do NOT scan Test Mode QR codes with real PhonePe, Google Pay, or Paytm apps — they will show "Technical Issue". Use Razorpay Standard Checkout with success@razorpay or failure@razorpay instead.'
      : '';

  return {
    keyId,
    keySecret,
    webhookSecret,
    keyIdPrefix,
    mode: backendMode,
    enabled,
    keyMismatch,
    keyMismatchMessage,
    webhookConfigured: Boolean(webhookSecret),
    testModeWarning,
  };
}

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

interface RazorpayStructuredError {
  code?: string;
  description?: string;
  source?: string;
  step?: string;
  reason?: string;
  paymentId?: string;
  orderId?: string;
  method?: string;
  amount?: number;
  status?: string;
}

type RazorpayFailureCategory =
  | 'test_mode_upi_app'
  | 'credential_mismatch'
  | 'customer_bank'
  | 'customer_upi_app'
  | 'partner_bank'
  | 'gateway'
  | 'merchant_config'
  | 'invalid_qr_request'
  | 'expired_qr'
  | 'unknown';

function classifyRazorpayError(
  raw: RazorpayStructuredError,
  currentMode: RazorpayMode
): {
  category: RazorpayFailureCategory;
  userMessage: string;
  recommendedActions: string[];
} {
  const code = String(raw.code || '').toUpperCase();
  const desc = String(raw.description || '').toLowerCase();
  const source = String(raw.source || '').toLowerCase();
  const reason = String(raw.reason || '').toLowerCase();
  const step = String(raw.step || '').toLowerCase();

  if (
    desc.includes('key mismatch') ||
    desc.includes('authentication failed') ||
    code === 'UNAUTHORIZED' ||
    (reason.includes('mode') && desc.includes('mismatch'))
  ) {
    return {
      category: 'credential_mismatch',
      userMessage:
        'Razorpay rejected the request due to a credential or Test/Live mode mismatch. Please contact support while our team aligns the payment keys.',
      recommendedActions: ['Switch to Cash on Delivery (COD)', 'Check Payment Status'],
    };
  }

  if (currentMode === 'test' && (raw.method === 'upi' || desc.includes('technical issue') || reason.includes('upi'))) {
    return {
      category: 'test_mode_upi_app',
      userMessage:
        'This store is in Razorpay TEST MODE. Real UPI apps (PhonePe/GPay/Paytm) cannot pay simulated Test Mode QRs and display "Technical Issue". Use Standard Checkout with success@razorpay to test.',
      recommendedActions: ['Open Standard Checkout', 'Try another UPI app', 'Switch to COD'],
    };
  }

  if (desc.includes('expired') || reason.includes('expired') || code.includes('EXPIRED')) {
    return {
      category: 'expired_qr',
      userMessage: 'This payment QR or session expired before completion. Check status first, then generate a fresh payment attempt.',
      recommendedActions: ['Check Payment Status', 'Retry', 'Open Standard Checkout'],
    };
  }

  if (
    desc.includes('qr_code') ||
    desc.includes('not enabled') ||
    desc.includes('feature is not enabled') ||
    desc.includes('not allowed') ||
    desc.includes('unsupported')
  ) {
    return {
      category: 'merchant_config',
      userMessage:
        'Razorpay QR Codes API is not enabled or configured for this merchant account yet. You can still pay securely using Razorpay Standard Checkout.',
      recommendedActions: ['Open Standard Checkout', 'Switch to COD'],
    };
  }

  if (code === 'BAD_REQUEST_ERROR' && (step.includes('qr') || desc.includes('close_by') || desc.includes('payment_amount'))) {
    return {
      category: 'invalid_qr_request',
      userMessage: 'The QR payment request parameters were rejected by Razorpay. Please open Standard Checkout instead.',
      recommendedActions: ['Open Standard Checkout', 'Retry'],
    };
  }

  if (source === 'bank' && (desc.includes('partner') || desc.includes('issuer') || reason.includes('npci'))) {
    return {
      category: 'partner_bank',
      userMessage: 'The partner bank or NPCI network returned a temporary error. Please wait a moment and try another UPI app or Standard Checkout.',
      recommendedActions: ['Check Payment Status', 'Try another UPI app', 'Open Standard Checkout', 'Switch to COD'],
    };
  }

  if (source === 'bank' || reason.includes('insufficient') || reason.includes('pin') || reason.includes('limit') || desc.includes('declined by the bank')) {
    return {
      category: 'customer_bank',
      userMessage:
        raw.description || 'Your bank declined this payment. Try another UPI app, card, netbanking, or Cash on Delivery.',
      recommendedActions: ['Try another UPI app', 'Open Standard Checkout', 'Switch to COD'],
    };
  }

  if (source === 'customer' || reason.includes('cancelled') || reason.includes('dismissed') || desc.includes('technical issue')) {
    return {
      category: 'customer_upi_app',
      userMessage:
        'Your UPI app could not complete the request (cancelled or reported a technical issue). Check status before retrying to avoid duplicate debit.',
      recommendedActions: ['Check Payment Status', 'Try another UPI app', 'Open Standard Checkout', 'Switch to COD'],
    };
  }

  if (source === 'gateway' || code === 'GATEWAY_ERROR' || code === 'SERVER_ERROR') {
    return {
      category: 'gateway',
      userMessage: 'Razorpay gateway reported a temporary interruption. Please check payment status before trying again.',
      recommendedActions: ['Check Payment Status', 'Retry', 'Switch to COD'],
    };
  }

  return {
    category: 'unknown',
    userMessage:
      raw.description || 'Payment could not be completed. Check payment status before retrying or switch to Cash on Delivery.',
    recommendedActions: ['Check Payment Status', 'Retry', 'Open Standard Checkout', 'Switch to COD'],
  };
}

async function razorpayFetch(
  apiPath: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const cfg = getRazorpayConfig();
  if (!cfg.keyId || !cfg.keySecret) {
    return {
      ok: false,
      status: 503,
      data: {
        error: {
          code: 'MISSING_CREDENTIALS',
          description: 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured on the server.',
          source: 'merchant_config',
          step: 'server_auth',
          reason: 'missing_credentials',
        },
      },
    };
  }
  const auth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${RAZORPAY_API_BASE}${apiPath}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = { error: { code: 'INVALID_JSON', description: text.slice(0, 300) || `HTTP ${res.status}` } };
    }
    return { ok: res.ok, status: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: {
        error: {
          code: 'NETWORK_ERROR',
          description: err instanceof Error ? err.message : 'Unable to reach Razorpay API.',
          source: 'gateway',
          step: 'api_request',
          reason: 'network_failure',
        },
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractRazorpayApiError(
  data: Record<string, unknown>,
  fallback: Partial<RazorpayStructuredError> = {}
): RazorpayStructuredError {
  const errObj = (data['error'] && typeof data['error'] === 'object' ? data['error'] : {}) as Record<string, unknown>;
  const metadata = (errObj['metadata'] && typeof errObj['metadata'] === 'object'
    ? errObj['metadata']
    : {}) as Record<string, unknown>;
  return {
    code: String(errObj['code'] || fallback.code || '') || undefined,
    description: String(errObj['description'] || fallback.description || 'Razorpay API request failed.'),
    source: String(errObj['source'] || fallback.source || '') || undefined,
    step: String(errObj['step'] || fallback.step || '') || undefined,
    reason: String(errObj['reason'] || fallback.reason || '') || undefined,
    paymentId: String(metadata['payment_id'] || errObj['payment_id'] || fallback.paymentId || '') || undefined,
    orderId: String(metadata['order_id'] || errObj['order_id'] || fallback.orderId || '') || undefined,
    method: String(errObj['method'] || fallback.method || '') || undefined,
    amount: fallback.amount,
    status: String(errObj['status'] || fallback.status || 'failed'),
  };
}

// Simple bounded in-memory rate limiter for payment endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (rateBuckets.size > 5000) rateBuckets.clear();
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

async function buildIntegrationFlags() {
  const rzp = getRazorpayConfig();
  const upiCfg = await getPublicUpiConfig().catch(() => ({
    enabled: false,
    configured: false,
    displayName: 'VYRAAN',
    verificationMode: 'manual_admin_verification' as const,
  }));
  return {
    googleAuthEnabled: true,
    upiEnabled: upiCfg.enabled,
    upiConfigured: upiCfg.configured,
    upiDisplayName: upiCfg.displayName,
    upiVerificationMode: upiCfg.verificationMode,
    // Razorpay removed from active checkout; historical order IDs preserved read-only.
    razorpayEnabled: false,
    razorpayMode: rzp.mode,
    razorpayKeyPrefix: rzp.keyIdPrefix,
    razorpayKeyMismatch: rzp.keyMismatch,
    razorpayWebhookConfigured: rzp.webhookConfigured,
    smsOtpConfigured: Boolean(process.env['MSG91_AUTH_KEY']),
    emailOtpConfigured: Boolean(process.env['RESEND_API_KEY']),
    shiprocketConfigured: Boolean(process.env['SHIPROCKET_EMAIL'] && process.env['SHIPROCKET_PASSWORD']),
  };
}

function mapOrderForClient(o: typeof orders.$inferSelect, items: (typeof orderItems.$inferSelect)[]) {
  return {
    ...o,
    address: o.addressJson,
    items,
    razorpayOrderId: o.razorpayOrderId || undefined,
    razorpayPaymentId: o.razorpayPaymentId || undefined,
  };
}

async function getSetting<T extends Record<string, unknown>>(key: string, fallback: T): Promise<T> {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.key, key)).limit(1);
  if (!rows[0]) return fallback;
  return { ...fallback, ...(rows[0].value as T) };
}

async function recordAudit(
  adminUid: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  try {
    await db.insert(auditLogs).values({
      adminUid,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
  const scopeMap: Record<string, SyncScope> = {
    product: 'catalog',
    category: 'catalog',
    brand: 'catalog',
    banner: 'catalog',
    supplier: 'catalog',
    settings: 'settings',
    order: 'orders',
    complaint: 'orders',
    razorpay_order: 'orders',
    review: 'reviews',
    question: 'reviews',
    user: 'customers',
    system: 'all',
  };
  const scope = scopeMap[entityType];
  if (scope) {
    emitSyncEvent(scope, action, entityId);
  }
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const escaped = s.replace(/"/g, '""');
  return `"${escaped}"`;
}

// ---------- Default settings fallbacks ----------
const DEFAULT_BRAND = {
  name: 'VYRAAN',
  tagline: 'Refined Fashion & Accessories.',
  logoUrl: '',
  faviconUrl: '',
  contactEmail: 'velaroux11@gmail.com',
  contactPhone: '9934434820',
  address: 'VYRAAN Luxury Fashion, India',
  instagram: '',
  facebook: '',
  twitter: '',
  youtube: '',
};

const DEFAULT_HOMEPAGE = {
  announcementText: 'Free delivery above ₹999 · Complimentary styling curation · Pan-India dispatch',
  showAnnouncement: true,
  heroEyebrow: 'VYRAAN 2027 Edit',
  heroHeading: 'Architectural Silhouettes. Timeless Accessories.',
  heroSubheading:
    'Discover refined menswear, womenswear, and considered fashion accessories crafted for the modern wardrobe.',
  heroCtaLabel: 'Explore Collection',
  heroImage: '/src/assets/images/fashion_hero_banner_1798726781917.jpg',
  showCategories: true,
  showTrending: true,
  showBestSellers: true,
  showNewArrivals: true,
  showOffers: true,
  showFeaturedCollections: true,
  showWhyVyraan: true,
  showNewsletter: true,
};

const DEFAULT_WEBSITE = {
  freeShippingThreshold: 999,
  flatShippingFee: 79,
  platformFeeEnabled: true,
  platformFeeAmount: 10,
  returnPolicyHeadline: 'Transparent Consumer Protection Policy',
  returnPolicySummary:
    'Change-of-mind returns are restricted on select hygiene and final-sale items. In accordance with Indian consumer protection laws, defective, damaged, wrong, counterfeit, or materially misrepresented products remain eligible for inspection and full remedy.',
  enableCOD: true,
  gstNote: 'All displayed prices are inclusive of applicable GST.',
  defaultTaxPercent: 18,
  footerCopyright: '© 2027 VYRAAN. All rights reserved.',
  footerDescription:
    'An exclusive house for refined menswear, womenswear, and considered fashion accessories crafted with lasting materiality and quiet poise.',
  footerPaymentNote:
    'Direct UPI QR (GPay, PhonePe, Paytm, BHIM) · Cash on Delivery · Flat ₹10 Platform Fee · GST Inclusive',
  askAiEnabled: true,
  askAiTitle: 'Ask VYRAAN AI',
  askAiGreeting:
    'Ask me in English or Hinglish for Men & Women outfits, accessories, prices, UPI/COD, shipping, returns, or order tracking.',
  askAiPlaceholder: 'Ask in English or Hinglish...',
  mobileBottomNavEnabled: true,
  supportWidgetEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: '',
  dashboardDisplayZero: false,
  dashboardReportingStartAt: null,
};

function mapProduct(
  p: typeof products.$inferSelect,
  catMap: Map<string, typeof categories.$inferSelect>,
  brandMap: Map<string, typeof brands.$inferSelect>
) {
  const cat = catMap.get(p.categoryId);
  const br = p.brandId ? brandMap.get(p.brandId) : undefined;
  return {
    ...p,
    taxPercent: Number(p.taxPercent),
    rating: Number(p.rating),
    categoryName: cat?.name || '',
    categorySlug: cat?.slug || '',
    brandName: br?.name || '',
    brandSlug: br?.slug || '',
  };
}

// ---------- SEO endpoints & Private Admin Headers ----------
app.use('/admin', guardAdminPageRoute);

app.use('/vyraan-control', (_req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.redirect(302, '/admin');
});

const CANONICAL_SITE_URL = 'https://vyraan.shop';

app.get('/robots.txt', (_req, res) => {
  res
    .type('text/plain')
    .send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin/\nDisallow: /vyraan-control\nDisallow: /vyraan-control/\nDisallow: /api/admin/\nSitemap: ${CANONICAL_SITE_URL}/sitemap.xml\n`
    );
});

app.get('/sitemap.xml', (_req, res) => {
  // Only include valid, publicly accessible, canonical non-hash routes.
  // Storefront sub-views (shop, products, info pages) currently use hash routing
  // in src/App.tsx, so only the root URL is a distinct canonical HTTP page.
  const urls = [`${CANONICAL_SITE_URL}/`];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((loc) => `  <url><loc>${loc}</loc></url>`)
    .join('\n')}\n</urlset>`;
  res.type('application/xml').send(xml);
});

// ---------- Public Health & Bootstrap ----------
app.get('/api/health', async (_req, res) => {
  let dbOk = false;
  try {
    await db.execute(sql`SELECT 1`);
    dbOk = true;
  } catch (err) {
    console.error('[Health] Database ping failed:', err instanceof Error ? err.message : err);
  }
  const integrations = await buildIntegrationFlags();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    dbOk,
    syncVersion: getCurrentSyncState().version,
    integrations,
  });
});

// Live Cross-Device Synchronization: canonical DB signature + SSE stream
app.get('/api/sync/version', async (_req, res) => {
  try {
    const result = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM products) AS product_count,
        (SELECT COALESCE(MAX(EXTRACT(EPOCH FROM updated_at))::bigint, 0) FROM products) AS product_ts,
        (SELECT COUNT(*)::int FROM products WHERE status = 'Published') AS published_count,
        (SELECT COALESCE(SUM(stock)::bigint, 0) FROM products) AS stock_sum,
        (SELECT COALESCE(SUM(price)::bigint, 0) FROM products) AS price_sum,
        (SELECT COUNT(*)::int FROM categories) AS category_count,
        (SELECT COUNT(*)::int FROM brands) AS brand_count,
        (SELECT COUNT(*)::int FROM banners) AS banner_count,
        (SELECT COALESCE(MAX(EXTRACT(EPOCH FROM updated_at))::bigint, 0) FROM site_settings WHERE key IN ('brand', 'homepage', 'website')) AS settings_ts
    `);
    const row = (Array.isArray(result.rows) ? result.rows[0] : undefined) as Record<string, unknown> | undefined;
    const dbSignature = row
      ? `${row.product_count}:${row.published_count}:${row.product_ts}:${row.stock_sum}:${row.price_sum}:${row.category_count}:${row.brand_count}:${row.banner_count}:${row.settings_ts}`
      : 'empty';
    const state = getCurrentSyncState();
    res.json({
      version: state.version,
      dbSignature,
      scope: state.scope,
      reason: state.reason,
      updatedAt: state.updatedAt,
      publishedCount: Number(row?.published_count || 0),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to read sync version.', err);
  }
});

app.get('/api/sync/stream', (req, res) => {
  const detach = attachSseClient(res);
  req.on('close', detach);
  res.on('close', detach);
});

// Serve embedded brand artwork separately from the storefront bootstrap JSON.
app.get('/media/brand-logo/:version', createBrandLogoHandler(async () => {
  const brand = await getSetting('brand', DEFAULT_BRAND);
  return brand.logoUrl;
}));

app.get('/api/bootstrap', async (req, res) => {
  try {
    const [catRows, brandRows, bannerRows, brandSet, homepageSet, websiteSet, flags] =
      await Promise.all([
        db.select().from(categories).where(eq(categories.active, true)).orderBy(asc(categories.sortOrder), asc(categories.name)),
        db.select().from(brands).where(eq(brands.active, true)).orderBy(asc(brands.name)),
        db.select().from(banners).where(eq(banners.active, true)).orderBy(asc(banners.sortOrder)),
        getSetting('brand', DEFAULT_BRAND),
        getSetting('homepage', DEFAULT_HOMEPAGE),
        getSetting('website', DEFAULT_WEBSITE),
        buildIntegrationFlags(),
      ]);

    const logoUrl = req.query['compact'] === '1' ? embeddedLogoUrl(brandSet.logoUrl) : null;
    res.json({
      categories: catRows,
      brands: brandRows,
      banners: bannerRows,
      coupons: [],
      settings: {
        brand: logoUrl ? { ...brandSet, logoUrl } : brandSet,
        homepage: homepageSet,
        website: websiteSet,
      },
      integrations: flags,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load storefront data.', err);
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name));
    res.json({ categories: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load categories.', err);
  }
});

app.get('/api/brands', async (_req, res) => {
  try {
    const rows = await db.select().from(brands).orderBy(asc(brands.name));
    res.json({ brands: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load brands.', err);
  }
});

// ---------- Public Products & Discovery ----------
app.get('/api/products', async (req, res) => {
  try {
    const q = String(req.query['q'] || '').trim();
    const categorySlug = String(req.query['category'] || '').trim();
    const subcategory = String(req.query['subcategory'] || '').trim();
    const brandSlug = String(req.query['brand'] || '').trim();
    const collection = String(req.query['collection'] || '').trim();
    const gender = String(req.query['gender'] || '').trim().toLowerCase();
    const sort = String(req.query['sort'] || 'featured').trim();
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : undefined;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : undefined;
    const minRating = req.query['minRating'] ? Number(req.query['minRating']) : undefined;
    const minDiscount = req.query['minDiscount'] ? Number(req.query['minDiscount']) : undefined;
    const inStock = req.query['inStock'] === 'true';
    const color = String(req.query['color'] || '').trim().toLowerCase();
    const size = String(req.query['size'] || '').trim().toLowerCase();
    const material = String(req.query['material'] || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query['page'] || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 48)));

    const [catRows, brandRows] = await Promise.all([
      db.select().from(categories),
      db.select().from(brands),
    ]);
    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const activeCatIds = new Set(catRows.filter((c) => c.active).map((c) => c.id));
    const brandMap = new Map(brandRows.map((b) => [b.id, b]));

    const conds = [eq(products.status, 'Published')];
    if (categorySlug && categorySlug !== 'all') {
      const matchedCat = catRows.find((c) => c.active && (c.slug === categorySlug || c.id === categorySlug));
      if (!matchedCat) {
        res.json({ products: [], total: 0, page, limit });
        return;
      }
      conds.push(eq(products.categoryId, matchedCat.id));
    }
    if (brandSlug && brandSlug !== 'all') {
      const matchedBrand = brandRows.find((b) => b.slug === brandSlug || b.id === brandSlug);
      if (!matchedBrand) {
        res.json({ products: [], total: 0, page, limit });
        return;
      }
      conds.push(eq(products.brandId, matchedBrand.id));
    }
    if (subcategory && subcategory !== 'all') {
      conds.push(ilike(products.subcategory, subcategory));
    }
    if (gender === 'men' || gender === 'women') {
      conds.push(or(eq(products.gender, gender), eq(products.gender, 'unisex'))!);
    } else if (gender === 'unisex') {
      conds.push(eq(products.gender, 'unisex'));
    }
    if (Number.isFinite(minPrice)) conds.push(gte(products.price, Math.floor(minPrice!)));
    if (Number.isFinite(maxPrice)) conds.push(lte(products.price, Math.ceil(maxPrice!)));
    if (inStock) conds.push(gte(products.stock, 1));
    if (collection === 'featured') conds.push(eq(products.featured, true));
    if (collection === 'trending') conds.push(eq(products.trending, true));
    if (collection === 'bestsellers') conds.push(eq(products.bestSeller, true));
    if (collection === 'new') conds.push(eq(products.newArrival, true));
    if (collection === 'price-drop' || collection === 'sale') {
      conds.push(or(eq(products.priceDrop, true), eq(products.clearance, true), sql`${products.mrp} > ${products.price}`)!);
    }
    if (collection === 'clearance') conds.push(eq(products.clearance, true));

    if (q) {
      const pattern = `%${q}%`;
      const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
      const orClauses = [
        ilike(products.name, pattern),
        ilike(products.description, pattern),
        ilike(products.subcategory, pattern),
        ilike(products.sku, pattern),
        ilike(products.material, pattern),
      ];
      if (tokens.length > 1) {
        for (const t of tokens.slice(0, 4)) {
          orClauses.push(ilike(products.name, `%${t}%`));
        }
      }
      conds.push(or(...orClauses)!);
    }

    const orderByClause =
      sort === 'price-asc'
        ? asc(products.price)
        : sort === 'price-desc'
          ? desc(products.price)
          : sort === 'rating'
            ? desc(products.rating)
            : sort === 'newest'
              ? desc(products.createdAt)
              : sort === 'popularity'
                ? desc(products.reviewCount)
                : desc(products.featured);

    const rows = await db
      .select()
      .from(products)
      .where(and(...conds))
      .orderBy(orderByClause, desc(products.createdAt));

    let mapped = rows
      .filter((p) => activeCatIds.has(p.categoryId))
      .map((p) => mapProduct(p, catMap, brandMap));

    // Apply JSON array / computed filters cleanly
    if (Number.isFinite(minRating) && minRating! > 0) {
      mapped = mapped.filter((p) => p.rating >= minRating!);
    }
    if (Number.isFinite(minDiscount) && minDiscount! > 0) {
      mapped = mapped.filter((p) => {
        const disc = p.mrp > 0 ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
        return disc >= minDiscount!;
      });
    }
    if (color) {
      mapped = mapped.filter((p) => (p.colors || []).some((c) => c.toLowerCase() === color));
    }
    if (size) {
      mapped = mapped.filter((p) => (p.sizes || []).some((s) => s.toLowerCase() === size));
    }
    if (material) {
      mapped = mapped.filter((p) => (p.material || '').toLowerCase().includes(material));
    }
    if (sort === 'discount') {
      mapped.sort((a, b) => {
        const da = a.mrp > 0 ? (a.mrp - a.price) / a.mrp : 0;
        const dbv = b.mrp > 0 ? (b.mrp - b.price) / b.mrp : 0;
        return dbv - da;
      });
    }

    const total = mapped.length;
    const offset = (page - 1) * limit;
    const pageRows = mapped.slice(offset, offset + limit);

    res.json({ products: pageRows, total, page, limit });
  } catch (err) {
    sendError(res, 500, 'Failed to fetch products.', err);
  }
});

app.get('/api/products/:idOrSlug', async (req, res) => {
  try {
    const key = String(req.params['idOrSlug'] || '').trim();
    const [prod] = await db
      .select()
      .from(products)
      .where(or(eq(products.id, key), eq(products.slug, key)))
      .limit(1);
    if (!prod || prod.status !== 'Published') {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [catRows, brandRows, revRows, qRows, relatedRows] = await Promise.all([
      db.select().from(categories),
      db.select().from(brands),
      db
        .select()
        .from(reviews)
        .where(and(eq(reviews.productId, prod.id), eq(reviews.status, 'Approved')))
        .orderBy(desc(reviews.createdAt)),
      db
        .select()
        .from(productQuestions)
        .where(eq(productQuestions.productId, prod.id))
        .orderBy(desc(productQuestions.createdAt)),
      db
        .select()
        .from(products)
        .where(and(eq(products.status, 'Published'), eq(products.categoryId, prod.categoryId)))
        .limit(8),
    ]);
    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const brandMap = new Map(brandRows.map((b) => [b.id, b]));
    const similar = relatedRows.filter((r) => r.id !== prod.id).slice(0, 4).map((p) => mapProduct(p, catMap, brandMap));
    const fbtRows = await db
      .select()
      .from(products)
      .where(and(eq(products.status, 'Published'), sql`${products.id} != ${prod.id}`))
      .orderBy(desc(products.bestSeller))
      .limit(2);

    const extBundle = await getProductExtendedBundle(prod.id);
    const mappedProduct = mapProduct(prod, catMap, brandMap);
    const galleryFromNormalized = extBundle.images.map((im) => im.publicUrl).filter(Boolean);
    res.json({
      product: {
        ...mappedProduct,
        gallery: galleryFromNormalized.length > 0 ? galleryFromNormalized : mappedProduct.gallery,
        image: galleryFromNormalized[0] || mappedProduct.image,
      },
      images: extBundle.images,
      variantRecords: extBundle.variantRecords,
      meta: extBundle.meta,
      reviews: revRows,
      questions: qRows,
      similar,
      frequentlyBoughtTogether: fbtRows.map((p) => mapProduct(p, catMap, brandMap)),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load product.', err);
  }
});

// Search suggest + logging
app.get('/api/search/suggest', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const q = String(req.query['q'] || '').trim();
    if (!q) {
      res.json({ products: [], categories: [], brands: [] });
      return;
    }
    const pattern = `%${q}%`;
    const [matchedProds, matchedCats, matchedBrands] = await Promise.all([
      db
        .select()
        .from(products)
        .where(
          and(
            eq(products.status, 'Published'),
            or(ilike(products.name, pattern), ilike(products.subcategory, pattern), ilike(products.sku, pattern))
          )
        )
        .limit(6),
      db.select().from(categories).where(and(eq(categories.active, true), ilike(categories.name, pattern))).limit(3),
      db.select().from(brands).where(and(eq(brands.active, true), ilike(brands.name, pattern))).limit(3),
    ]);

    const activeCatsAll = await db.select().from(categories).where(eq(categories.active, true));
    const activeCatSet = new Set(activeCatsAll.map((c) => c.id));
    const visibleMatchedProds = matchedProds.filter((p) => activeCatSet.has(p.categoryId));

    if (q.length >= 2) {
      await db.insert(searchLogs).values({
        userId: req.dbUser?.id ?? null,
        query: q.toLowerCase().slice(0, 120),
        resultsCount: visibleMatchedProds.length,
      });
    }

    res.json({
      products: visibleMatchedProds.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        mrp: p.mrp,
        image: p.image,
        subcategory: p.subcategory,
        gender: p.gender,
        artworkKey: p.artworkKey,
      })),
      categories: matchedCats,
      brands: matchedBrands,
    });
  } catch (err) {
    sendError(res, 500, 'Search suggestion failed.', err);
  }
});

app.get('/api/search/trending', async (_req, res) => {
  try {
    const rows = await db
      .select({
        query: searchLogs.query,
        count: sql<number>`count(*)::int`,
      })
      .from(searchLogs)
      .groupBy(searchLogs.query)
      .orderBy(sql`count(*) desc`)
      .limit(6);
    res.json({ trending: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load trending searches.', err);
  }
});

// Honest pincode serviceability check (no fake live courier ETA!)
app.get('/api/pincode/:pin', (req, res) => {
  const pin = String(req.params['pin'] || '').replace(/\D/g, '');
  if (!/^[1-9][0-9]{5}$/.test(pin)) {
    res.status(400).json({ serviceable: false, message: 'Enter a valid 6-digit Indian pincode.' });
    return;
  }
  const shiprocketReady = Boolean(process.env['SHIPROCKET_EMAIL'] && process.env['SHIPROCKET_PASSWORD']);
  res.json({
    serviceable: true,
    pincode: pin,
    codAvailable: true,
    liveCourierCheck: shiprocketReady,
    message: shiprocketReady
      ? 'Serviceable pincode. Final courier ETA shown on dispatch confirmation.'
      : 'Valid Indian pincode. Live courier SLA check awaits Shiprocket API configuration; dispatch estimates are confirmed after order placement.',
  });
});

// Public shared wishlist viewer
app.get('/api/wishlists/shared/:token', async (req, res) => {
  try {
    const token = String(req.params['token'] || '');
    const [wl] = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.shareToken, token), eq(wishlists.isPublic, true)))
      .limit(1);
    if (!wl) {
      res.status(404).json({ error: 'Shared wishlist not found or private.' });
      return;
    }
    const items = await db
      .select()
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wl.id));
    const prodIds = items.map((i) => i.productId);
    const prodRows = prodIds.length
      ? await db.select().from(products).where(inArray(products.id, prodIds))
      : [];
    res.json({ name: wl.name, items: prodRows });
  } catch (err) {
    sendError(res, 500, 'Failed to load shared wishlist.', err);
  }
});

// Public privacy-safe order tracking lookup (requires matching email or mobile)
app.get('/api/orders/track/:orderId', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = String(req.params['orderId'] || '').trim().toUpperCase();
    const contact = String(req.query['contact'] || '').trim().toLowerCase();
    const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'No order found with that ID.' });
      return;
    }
    const isOwner = req.dbUser && (req.dbUser.id === ord.userId || isSuperAdminUser(req.dbUser));
    const cleanContactDigits = contact.replace(/\D/g, '');
    const contactMatches =
      Boolean(contact) &&
      (ord.email.toLowerCase() === contact ||
        (cleanContactDigits.length >= 6 && ord.mobile.replace(/\D/g, '').endsWith(cleanContactDigits.slice(-6))));
    if (!isOwner && !contactMatches) {
      res.status(403).json({
        error: 'Please enter the matching email or mobile number used when placing this order.',
      });
      return;
    }
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    res.json({
      order: {
        id: ord.id,
        status: ord.status,
        paymentMethod: ord.paymentMethod,
        paymentStatus: ord.paymentStatus,
        subtotal: ord.subtotal,
        discount: ord.discount,
        shipping: ord.shipping,
        platformFee: ord.platformFee,
        total: ord.total,
        courier: ord.courier,
        trackingId: ord.trackingId,
        estimatedDelivery: ord.estimatedDelivery,
        city: ord.addressJson.city,
        state: ord.addressJson.state,
        createdAt: ord.createdAt,
        updatedAt: ord.updatedAt,
        items,
      },
      liveTrackingAvailable: Boolean(process.env['SHIPROCKET_EMAIL'] && process.env['SHIPROCKET_PASSWORD']),
    });
  } catch (err) {
    sendError(res, 500, 'Order tracking lookup failed.', err);
  }
});

// ---------- Server-Side Session Endpoints (HttpOnly Firebase Session Cookie) ----------
app.post('/api/auth/session', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const authHeader = req.headers.authorization;
  const headerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
  const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const idToken = headerToken || bodyToken;

  if (!idToken) {
    res.status(400).json({ error: 'Verified Google ID token required.' });
    return;
  }

  try {
    // Verify Google RS256 ID token locally against Google public certs (avoids disabled identitytoolkit API 403)
    const decoded = await adminAuth.verifyIdToken(idToken, false);
    if (!isGoogleSignIn(decoded)) {
      clearSessionCookie(res, req);
      res.status(403).json({
        error: 'Only Google Sign-In is supported. Please click Continue with Google.',
      });
      return;
    }
    const dbUser = await syncFirebaseUser(decoded);
    if (dbUser.status === 'Suspended') {
      res.status(403).json({ error: 'Your account has been suspended. Contact support.' });
      return;
    }
    const sessionToken = createSignedSessionToken(decoded);
    setSessionCookie(res, req, sessionToken);

    const redirectTo = isSuperAdminUser(dbUser) ? '/admin' : '/account';
    res.json({
      ok: true,
      redirectTo,
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.name,
        phone: dbUser.phone,
        avatarUrl: dbUser.avatarUrl,
        role: dbUser.role,
        emailVerified: dbUser.emailVerified,
        phoneVerified: dbUser.phoneVerified,
        rewardPoints: dbUser.rewardPoints,
        loyaltyTier: dbUser.loyaltyTier,
        referralCode: dbUser.referralCode,
        referredByCode: dbUser.referredByCode,
        marketingOptIn: dbUser.marketingOptIn,
        stylePreference: dbUser.stylePreference ?? null,
        status: dbUser.status,
        createdAt: dbUser.createdAt,
      },
    });
  } catch (err) {
    clearSessionCookie(res, req);
    sendError(res, 401, 'Invalid or expired OAuth token. Please sign in again.', err);
  }
});

app.post('/api/auth/logout', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const cookies = parseCookies(req.headers.cookie);
  revokeSignedSessionToken(cookies[SESSION_COOKIE_NAME]);
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

// ---------- Authenticated Customer Endpoints ----------
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.dbUser!;
    const addrRows = await db.select().from(addresses).where(eq(addresses.userId, u.id)).orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({
      user: {
        id: u.id,
        uid: u.uid,
        email: u.email,
        name: u.name,
        phone: u.phone,
        avatarUrl: u.avatarUrl,
        role: u.role,
        emailVerified: u.emailVerified,
        phoneVerified: u.phoneVerified,
        rewardPoints: u.rewardPoints,
        loyaltyTier: u.loyaltyTier,
        referralCode: u.referralCode,
        referredByCode: u.referredByCode,
        marketingOptIn: u.marketingOptIn,
        stylePreference: u.stylePreference ?? null,
        status: u.status,
        createdAt: u.createdAt,
      },
      addresses: addrRows,
      integrations: await buildIntegrationFlags(),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load profile.', err);
  }
});

const profilePatchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  phone: z.string().max(20).optional(),
  marketingOptIn: z.boolean().optional(),
  stylePreference: z.enum(['men', 'women']).nullable().optional(),
});

const FORBIDDEN_PROFILE_FIELDS = ['role', 'status', 'email', 'emailVerified', 'phoneVerified', 'rewardPoints', 'loyaltyTier', 'uid', 'id'];

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bodyObj = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const attemptedForbidden = FORBIDDEN_PROFILE_FIELDS.filter((f) => f in bodyObj);
    if (attemptedForbidden.length > 0) {
      await recordAudit(req.dbUser!.uid, 'ROLE_ESCALATION_ATTEMPT', 'user', String(req.dbUser!.id), {
        email: req.dbUser!.email,
        attemptedFields: attemptedForbidden,
      });
      res.status(403).json({ error: 'You are not allowed to modify account role, status, or privileges.' });
      return;
    }
    const parsed = profilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile fields.' });
      return;
    }
    const patch: {
      name?: string;
      phone?: string;
      marketingOptIn?: boolean;
      stylePreference?: string | null;
      updatedAt: Date;
    } = {
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name.trim();
    if (parsed.data.phone !== undefined) patch.phone = parsed.data.phone.trim();
    if (parsed.data.marketingOptIn !== undefined) patch.marketingOptIn = parsed.data.marketingOptIn;
    if (parsed.data.stylePreference !== undefined) patch.stylePreference = parsed.data.stylePreference;
    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, req.dbUser!.id))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        name: users.name,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
        role: users.role,
        emailVerified: users.emailVerified,
        phoneVerified: users.phoneVerified,
        rewardPoints: users.rewardPoints,
        loyaltyTier: users.loyaltyTier,
        referralCode: users.referralCode,
        referredByCode: users.referredByCode,
        marketingOptIn: users.marketingOptIn,
        stylePreference: users.stylePreference,
        status: users.status,
        createdAt: users.createdAt,
      });
    res.json({ user: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update profile.', err);
  }
});

app.patch('/api/account/style-preference', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ stylePreference: z.enum(['men', 'women']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select either Men or Women.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ stylePreference: parsed.data.stylePreference, updatedAt: new Date() })
      .where(eq(users.id, req.dbUser!.id))
      .returning({
        id: users.id,
        stylePreference: users.stylePreference,
      });
    res.json({ ok: true, stylePreference: updated?.stylePreference ?? parsed.data.stylePreference });
  } catch (err) {
    sendError(res, 500, 'Failed to save style preference.', err);
  }
});

app.post('/api/me/delete-request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.dbUser!;
    const ticketId = `DEL-${Date.now().toString().slice(-6)}`;
    await db.insert(supportTickets).values({
      id: ticketId,
      userId: u.id,
      name: u.name,
      email: u.email,
      topic: 'Account Deletion & Privacy Request',
      message: `User requested account data export/deletion. Reason: ${String(req.body?.reason || 'Not specified').slice(0, 400)}`,
      status: 'Open',
    });
    res.json({ ticketId, message: 'Privacy & account deletion request logged for review.' });
  } catch (err) {
    sendError(res, 500, 'Failed to submit request.', err);
  }
});

// Addresses
const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  name: z.string().min(2).max(120),
  mobile: z.string().min(8).max(20),
  email: z.string().email().max(150),
  street: z.string().min(4).max(300),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian pincode required'),
  isDefault: z.boolean().optional(),
});

app.get('/api/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.dbUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({ addresses: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load addresses.', err);
  }
});

app.post('/api/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.dbUser!.id));
    }
    const [created] = await db
      .insert(addresses)
      .values({ ...parsed.data, userId: req.dbUser!.id, isDefault: Boolean(parsed.data.isDefault) })
      .returning();
    res.status(201).json({ address: created });
  } catch (err) {
    sendError(res, 500, 'Failed to save address.', err);
  }
});

app.patch('/api/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid address ID.' });
      return;
    }
    const parsed = addressSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid address update.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.dbUser!.id));
    }
    const [updated] = await db
      .update(addresses)
      .set(parsed.data)
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.dbUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Address not found.' });
      return;
    }
    res.json({ address: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update address.', err);
  }
});

app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid address ID.' });
      return;
    }
    await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete address.', err);
  }
});

// Cart
app.get('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(cartItems)
      .where(eq(cartItems.userId, req.dbUser!.id))
      .orderBy(desc(cartItems.updatedAt));
    res.json({ items: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load cart.', err);
  }
});

const cartAddSchema = z.object({
  productId: z.string().min(1),
  variant: z.string().max(100).optional().default(''),
  quantity: z.number().int().min(1).max(25).default(1),
});

app.post('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = cartAddSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart item.' });
      return;
    }
    const [prod] = await db.select().from(products).where(eq(products.id, parsed.data.productId)).limit(1);
    if (!prod || prod.status !== 'Published' || prod.stock <= 0) {
      res.status(400).json({ error: 'Product unavailable or out of stock.' });
      return;
    }
    const variant = parsed.data.variant || '';
    const existing = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, req.dbUser!.id),
          eq(cartItems.productId, prod.id),
          eq(cartItems.variant, variant),
          eq(cartItems.savedForLater, false)
        )
      )
      .limit(1);

    if (existing[0]) {
      const nextQty = Math.min(prod.stock, existing[0].quantity + parsed.data.quantity);
      const [updated] = await db
        .update(cartItems)
        .set({ quantity: nextQty, updatedAt: new Date() })
        .where(eq(cartItems.id, existing[0].id))
        .returning();
      res.json({ item: updated });
      return;
    }

    const [inserted] = await db
      .insert(cartItems)
      .values({
        userId: req.dbUser!.id,
        productId: prod.id,
        variant,
        quantity: Math.min(prod.stock, parsed.data.quantity),
        savedForLater: false,
      })
      .returning();
    res.status(201).json({ item: inserted });
  } catch (err) {
    sendError(res, 500, 'Failed to add item to cart.', err);
  }
});

app.patch('/api/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
      res.status(400).json({ error: 'Invalid quantity.' });
      return;
    }
    if (quantity === 0) {
      await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
      res.json({ ok: true, deleted: true });
      return;
    }
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }
    const [prod] = await db.select().from(products).where(eq(products.id, existing.productId)).limit(1);
    const maxQty = prod ? Math.max(1, prod.stock) : quantity;
    const [updated] = await db
      .update(cartItems)
      .set({ quantity: Math.min(maxQty, quantity), updatedAt: new Date() })
      .where(eq(cartItems.id, id))
      .returning();
    res.json({ item: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update cart item.', err);
  }
});

app.delete('/api/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid cart item ID.' });
      return;
    }
    await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to remove cart item.', err);
  }
});

app.post('/api/cart/:id/save-for-later', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const savedForLater = Boolean(req.body?.savedForLater ?? true);
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }
    // Check if an entry already exists in destination state
    const dup = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, req.dbUser!.id),
          eq(cartItems.productId, existing.productId),
          eq(cartItems.variant, existing.variant),
          eq(cartItems.savedForLater, savedForLater)
        )
      )
      .limit(1);
    if (dup[0] && dup[0].id !== existing.id) {
      await db.delete(cartItems).where(eq(cartItems.id, existing.id));
      res.json({ item: dup[0] });
      return;
    }
    const [updated] = await db
      .update(cartItems)
      .set({ savedForLater, updatedAt: new Date() })
      .where(eq(cartItems.id, existing.id))
      .returning();
    res.json({ item: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update saved-for-later state.', err);
  }
});

app.post('/api/cart/merge', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      items: z.array(cartAddSchema).max(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid merge payload.' });
      return;
    }
    for (const incoming of parsed.data.items) {
      const [prod] = await db.select().from(products).where(eq(products.id, incoming.productId)).limit(1);
      if (!prod || prod.stock <= 0 || prod.status !== 'Published') continue;
      const variant = incoming.variant || '';
      const existing = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.userId, req.dbUser!.id),
            eq(cartItems.productId, prod.id),
            eq(cartItems.variant, variant),
            eq(cartItems.savedForLater, false)
          )
        )
        .limit(1);
      if (existing[0]) {
        await db
          .update(cartItems)
          .set({ quantity: Math.min(prod.stock, Math.max(existing[0].quantity, incoming.quantity)), updatedAt: new Date() })
          .where(eq(cartItems.id, existing[0].id));
      } else {
        await db.insert(cartItems).values({
          userId: req.dbUser!.id,
          productId: prod.id,
          variant,
          quantity: Math.min(prod.stock, incoming.quantity),
          savedForLater: false,
        });
      }
    }
    const merged = await db.select().from(cartItems).where(eq(cartItems.userId, req.dbUser!.id));
    res.json({ items: merged });
  } catch (err) {
    sendError(res, 500, 'Failed to merge cart.', err);
  }
});

// Multiple Wishlists
async function ensureDefaultWishlist(userId: number) {
  const existing = await db.select().from(wishlists).where(eq(wishlists.userId, userId)).orderBy(asc(wishlists.id));
  if (existing.length > 0) return existing;
  const [created] = await db
    .insert(wishlists)
    .values({
      userId,
      name: 'Saved Essentials',
      shareToken: crypto.randomBytes(6).toString('hex'),
      isPublic: false,
    })
    .returning();
  return [created];
}

app.get('/api/wishlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const lists = await ensureDefaultWishlist(req.dbUser!.id);
    const listIds = lists.map((l) => l.id);
    const items = listIds.length
      ? await db.select().from(wishlistItems).where(inArray(wishlistItems.wishlistId, listIds))
      : [];
    res.json({
      wishlists: lists.map((l) => ({
        ...l,
        items: items.filter((i) => i.wishlistId === l.id),
      })),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load wishlists.', err);
  }
});

app.post('/api/wishlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 60);
    if (!name) {
      res.status(400).json({ error: 'Wishlist name required.' });
      return;
    }
    const [created] = await db
      .insert(wishlists)
      .values({
        userId: req.dbUser!.id,
        name,
        shareToken: crypto.randomBytes(6).toString('hex'),
        isPublic: Boolean(req.body?.isPublic),
      })
      .returning();
    res.status(201).json({ wishlist: { ...created, items: [] } });
  } catch (err) {
    sendError(res, 500, 'Failed to create wishlist.', err);
  }
});

app.patch('/api/wishlists/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const patch: Partial<typeof wishlists.$inferInsert> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) patch.name = req.body.name.trim().slice(0, 60);
    if (typeof req.body?.isPublic === 'boolean') patch.isPublic = req.body.isPublic;
    const [updated] = await db
      .update(wishlists)
      .set(patch)
      .where(and(eq(wishlists.id, id), eq(wishlists.userId, req.dbUser!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Wishlist not found.' });
      return;
    }
    res.json({ wishlist: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update wishlist.', err);
  }
});

app.delete('/api/wishlists/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(wishlists).where(and(eq(wishlists.id, id), eq(wishlists.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete wishlist.', err);
  }
});

app.post('/api/wishlists/:id/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const productId = String(req.body?.productId || '').trim();
    const [wl] = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.id, id), eq(wishlists.userId, req.dbUser!.id)))
      .limit(1);
    if (!wl) {
      res.status(404).json({ error: 'Wishlist not found.' });
      return;
    }
    const [inserted] = await db
      .insert(wishlistItems)
      .values({
        wishlistId: wl.id,
        productId,
        notifyPriceDrop: Boolean(req.body?.notifyPriceDrop),
        notifyBackInStock: Boolean(req.body?.notifyBackInStock),
      })
      .onConflictDoNothing()
      .returning();
    res.status(201).json({ item: inserted ?? { wishlistId: wl.id, productId } });
  } catch (err) {
    sendError(res, 500, 'Failed to add wishlist item.', err);
  }
});

app.delete('/api/wishlists/:id/items/:productId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const productId = String(req.params['productId'] || '');
    const [wl] = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.id, id), eq(wishlists.userId, req.dbUser!.id)))
      .limit(1);
    if (!wl) {
      res.status(404).json({ error: 'Wishlist not found.' });
      return;
    }
    await db
      .delete(wishlistItems)
      .where(and(eq(wishlistItems.wishlistId, wl.id), eq(wishlistItems.productId, productId)));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to remove wishlist item.', err);
  }
});

// Coupon system disabled — preserve historical order records only
app.post('/api/coupons/validate', (_req, res) => {
  res.status(410).json({ valid: false, error: 'Coupons have been disabled and cannot be applied.' });
});

// Orders & Server-Side Checkout Transaction
const createOrderSchema = z.object({
  customerName: z.string().min(2).max(120),
  mobile: z.string().min(8).max(20),
  email: z.string().email().max(150),
  street: z.string().min(4).max(300),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Valid 6-digit Indian pincode required'),
  paymentMethod: z.enum(['COD', 'UPI']),
  couponCode: z.string().max(40).optional(),
  redeemPoints: z.number().int().min(0).max(50000).optional().default(0),
  policyAcknowledged: z.literal(true, { message: 'Please acknowledge the return & consumer remedy policy before checkout.' }),
  note: z.string().max(400).optional(),
  idempotencyKey: z.string().max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(25),
        variant: z.string().max(100).optional().default(''),
      })
    )
    .optional(),
});

app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout data.' });
      return;
    }
    const payload = parsed.data;
    if (payload.couponCode && payload.couponCode.trim().length > 0) {
      res.status(400).json({ error: 'Coupons are disabled and cannot be applied to orders.' });
      return;
    }
    if (payload.redeemPoints && payload.redeemPoints > 0) {
      res.status(400).json({ error: 'Reward points redemption is disabled and cannot be applied to orders.' });
      return;
    }
    const website = await getSetting('website', DEFAULT_WEBSITE);

    if (payload.paymentMethod === 'COD' && !website.enableCOD) {
      res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
      return;
    }
    let activeUpiSettings = null;
    if (payload.paymentMethod === 'UPI') {
      activeUpiSettings = await getDirectUpiSettings();
      if (!activeUpiSettings.enabled || !isValidUpiId(activeUpiSettings.upiId)) {
        res.status(503).json({
          error:
            'Direct UPI QR payments are currently unavailable. Please ask the store administrator to configure a valid Merchant UPI ID in Super Admin → Settings → Payment Settings → Direct UPI QR.',
        });
        return;
      }
    }

    // Idempotency guard
    if (payload.idempotencyKey) {
      const existingOrd = await db
        .select()
        .from(orders)
        .where(and(eq(orders.idempotencyKey, payload.idempotencyKey), eq(orders.userId, req.dbUser!.id)))
        .limit(1);
      if (existingOrd[0]) {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, existingOrd[0].id));
        res.json({
          order: { ...existingOrd[0], address: existingOrd[0].addressJson, items },
          earnedPoints: 0,
          pointsUsed: 0,
        });
        return;
      }
    }

    const result = await db.transaction(async (tx) => {
      // Source line items from DB cart if not explicitly passed
      let requested = payload.items;
      if (!requested || requested.length === 0) {
        const dbCart = await tx
          .select()
          .from(cartItems)
          .where(and(eq(cartItems.userId, req.dbUser!.id), eq(cartItems.savedForLater, false)));
        requested = dbCart.map((c) => ({ productId: c.productId, quantity: c.quantity, variant: c.variant }));
      }
      if (requested.length === 0) {
        throw new Error('EMPTY_CART');
      }

      const lineItems: {
        productId: string;
        name: string;
        sku: string;
        price: number;
        quantity: number;
        variant: string;
        image: string;
        taxPercent: number;
      }[] = [];

      let subtotal = 0;
      let taxIncluded = 0;

      for (const reqItem of requested) {
        const [prod] = await tx.select().from(products).where(eq(products.id, reqItem.productId)).limit(1);
        if (!prod || prod.status !== 'Published') {
          throw new Error(`PRODUCT_UNAVAILABLE:${reqItem.productId}`);
        }
        if (prod.stock < reqItem.quantity) {
          throw new Error(`OUT_OF_STOCK:${prod.name}`);
        }
        const unitPrice = prod.price;
        subtotal += unitPrice * reqItem.quantity;
        const tPct = Number(prod.taxPercent || 18);
        taxIncluded += Math.round((unitPrice * reqItem.quantity * tPct) / (100 + tPct));

        lineItems.push({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          price: unitPrice,
          quantity: reqItem.quantity,
          variant: reqItem.variant || '',
          image: prod.image,
          taxPercent: tPct,
        });

        await tx
          .update(products)
          .set({ stock: prod.stock - reqItem.quantity, updatedAt: new Date() })
          .where(eq(products.id, prod.id));

        await tx.insert(stockMovements).values({
          productId: prod.id,
          delta: -reqItem.quantity,
          reason: 'Customer order placed',
          adminUid: 'system',
        });
      }

      // No coupon discounts and no reward points redemption permitted.
      const totalDiscount = 0;
      const shipping = subtotal >= website.freeShippingThreshold ? 0 : website.flatShippingFee;
      const platformFee = website.platformFeeEnabled ? Number(website.platformFeeAmount ?? 10) : 0;
      const total = Math.max(0, subtotal + shipping + platformFee);

      const orderId = `VYR-${crypto.randomInt(100000, 999999)}`;
      const [createdOrder] = await tx
        .insert(orders)
        .values({
          id: orderId,
          userId: req.dbUser!.id,
          customerName: payload.customerName.trim(),
          mobile: payload.mobile.trim(),
          email: payload.email.trim().toLowerCase(),
          addressJson: {
            street: payload.street.trim(),
            city: payload.city.trim(),
            state: payload.state.trim(),
            pincode: payload.pincode.trim(),
          },
          subtotal,
          discount: totalDiscount,
          couponCode: null,
          shipping,
          platformFee,
          taxAmount: taxIncluded,
          total,
          paymentMethod: payload.paymentMethod,
          paymentStatus: payload.paymentMethod === 'UPI' ? 'AWAITING_PAYMENT' : 'Pending',
          status: payload.paymentMethod === 'COD' ? 'Confirmed' : 'PAYMENT_PENDING',
          policyAcknowledged: true,
          note: payload.note || '',
          idempotencyKey: payload.idempotencyKey || null,
        })
        .returning();

      for (const li of lineItems) {
        await tx.insert(orderItems).values({
          orderId: createdOrder.id,
          productId: li.productId,
          name: li.name,
          sku: li.sku,
          price: li.price,
          quantity: li.quantity,
          variant: li.variant,
          image: li.image,
        });
      }

      // Clear active cart (keep saved-for-later items!)
      await tx
        .delete(cartItems)
        .where(and(eq(cartItems.userId, req.dbUser!.id), eq(cartItems.savedForLater, false)));

      // Notification
      await tx.insert(notifications).values({
        userId: req.dbUser!.id,
        title: `Order ${createdOrder.id} ${createdOrder.status}`,
        message: `Total ₹${createdOrder.total} (includes ₹${createdOrder.platformFee} platform fee).`,
        category: 'order',
      });

      return { order: createdOrder, items: lineItems, earnedPoints: 0, pointsUsed: 0 };
    });

    let upiTransaction = null;
    if (payload.paymentMethod === 'UPI' && activeUpiSettings) {
      upiTransaction = await createUpiTransactionForOrder({
        orderId: result.order.id,
        userId: req.dbUser!.id,
        customerName: result.order.customerName,
        customerEmail: result.order.email,
        customerPhone: result.order.mobile,
        amount: result.order.total,
        actorUid: req.dbUser!.uid,
        actorRole: 'customer',
        settings: activeUpiSettings,
      });
    }

    res.status(201).json({
      order: { ...result.order, address: result.order.addressJson, items: result.items },
      upiTransaction,
      earnedPoints: 0,
      pointsUsed: 0,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'EMPTY_CART') {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }
    if (msg.startsWith('OUT_OF_STOCK:')) {
      res.status(409).json({ error: `Insufficient stock for ${msg.replace('OUT_OF_STOCK:', '')}.` });
      return;
    }
    if (msg.startsWith('PRODUCT_UNAVAILABLE:')) {
      res.status(400).json({ error: 'One or more products in your bag are no longer available.' });
      return;
    }
    sendError(res, 500, 'Order placement failed.', err);
  }
});

app.get('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.dbUser!.id))
      .orderBy(desc(orders.createdAt));
    const ids = userOrders.map((o) => o.id);
    const items = ids.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
    res.json({
      orders: userOrders.map((o) =>
        mapOrderForClient(o, items.filter((i) => i.orderId === o.id))
      ),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to fetch orders.', err);
  }
});

app.get('/api/orders/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '');
    const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.userId !== req.dbUser!.id && !isSuperAdminUser(req.dbUser)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    res.json({ order: mapOrderForClient(ord, items) });
  } catch (err) {
    sendError(res, 500, 'Failed to load order.', err);
  }
});

app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '');
    const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.userId !== req.dbUser!.id && !isSuperAdminUser(req.dbUser)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (
      ![
        'Pending',
        'Confirmed',
        'Processing',
        'PAYMENT_PENDING',
        'PAYMENT_REVIEW',
        'CONFIRMED',
        'PROCESSING',
      ].includes(ord.status)
    ) {
      res.status(400).json({ error: 'Orders already shipped or delivered cannot be cancelled directly.' });
      return;
    }
    await db.transaction(async (tx) => {
      await tx.update(orders).set({ status: 'Cancelled', updatedAt: new Date() }).where(eq(orders.id, ord.id));
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      for (const item of items) {
        if (!item.productId) continue;
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId));
        await tx.insert(stockMovements).values({
          productId: item.productId,
          delta: item.quantity,
          reason: `Order ${ord.id} cancelled`,
          adminUid: req.dbUser!.uid,
        });
      }
    });
    res.json({ ok: true, status: 'Cancelled' });
  } catch (err) {
    sendError(res, 500, 'Failed to cancel order.', err);
  }
});

app.get('/api/orders/:id/invoice', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id'] || '');
    const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!ord || (ord.userId !== req.dbUser!.id && !isSuperAdminUser(req.dbUser))) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    const brandSet = await getSetting('brand', DEFAULT_BRAND);
    res.json({
      invoiceNumber: `INV-${ord.id}`,
      issuedAt: ord.createdAt,
      seller: {
        name: brandSet.name,
        address: brandSet.address,
        email: brandSet.contactEmail,
        phone: brandSet.contactPhone,
      },
      order: { ...ord, address: ord.addressJson, items },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to generate invoice.', err);
  }
});

// =========================================================================
// HARDENED RAZORPAY PAYMENT ENGINE (Orders, QR Codes, Verify, Webhook)
// =========================================================================
function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  if (!expectedHex || !actualHex) return false;
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(actualHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function getOrderRazorpayMode(orderId: string): Promise<'test' | 'live' | 'unknown'> {
  const logs = await db
    .select({ details: auditLogs.details })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.entityId, orderId),
        inArray(auditLogs.action, ['RAZORPAY_ORDER_CREATED', 'RAZORPAY_QR_CREATED', 'RAZORPAY_PAYMENT_CONFIRMED'])
      )
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(5);
  for (const row of logs) {
    const d = (row.details || {}) as Record<string, unknown>;
    const m = String(d['mode'] || '');
    if (m === 'test' || m === 'live') return m;
  }
  return 'unknown';
}

async function isWebhookEventAlreadyProcessed(eventId: string): Promise<boolean> {
  if (!eventId) return false;
  const rows = await db
    .select({ id: auditLogs.id, details: auditLogs.details })
    .from(auditLogs)
    .where(
      inArray(auditLogs.action, [
        'RAZORPAY_PAYMENT_CONFIRMED',
        'RAZORPAY_PAYMENT_FAILED',
        'RAZORPAY_WEBHOOK_PROCESSED',
      ])
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(300);
  return rows.some((r) => String((r.details || {})['eventId'] || '') === eventId);
}

async function markRazorpayOrderPaidAtomic(params: {
  orderId: string;
  userId: number;
  razorpayOrderId: string;
  paymentId: string;
  amountPaise: number;
  source: string;
  mode: RazorpayMode;
  eventId?: string;
  method?: string;
  actorUid: string;
}): Promise<{ ok: true; transitioned: boolean }> {
  const updated = await db
    .update(orders)
    .set({
      paymentStatus: 'Paid',
      status: 'Confirmed',
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.paymentId,
      updatedAt: new Date(),
    })
    .where(and(eq(orders.id, params.orderId), ne(orders.paymentStatus, 'Paid')))
    .returning({ id: orders.id, total: orders.total });

  if (updated.length === 0) {
    return { ok: true, transitioned: false };
  }

  await db
    .insert(notifications)
    .values({
      userId: params.userId,
      title: `Payment confirmed for ${params.orderId}`,
      message: `₹${updated[0]!.total} received via Razorpay${params.mode === 'test' ? ' (TEST MODE)' : ''} (Payment ID: ${params.paymentId}).`,
      category: 'payment',
    })
    .catch((err) => console.error('Razorpay confirmation notification failed:', err));

  await recordAudit(params.actorUid, 'RAZORPAY_PAYMENT_CONFIRMED', 'razorpay_order', params.orderId, {
    orderId: params.orderId,
    razorpayOrderId: params.razorpayOrderId,
    paymentId: params.paymentId,
    amount: params.amountPaise,
    amountInr: updated[0]!.total,
    method: params.method || 'razorpay',
    source: params.source,
    mode: params.mode,
    status: 'captured',
    eventId: params.eventId || undefined,
    verifiedAt: new Date().toISOString(),
  });

  return { ok: true, transitioned: true };
}

async function recordRazorpayFailure(params: {
  actorUid: string;
  vyraanOrderId: string;
  action?: string;
  mode: RazorpayMode;
  sourceTag: string;
  error: RazorpayStructuredError;
  markOrderFailed?: boolean;
  eventId?: string;
}) {
  const classified = classifyRazorpayError(params.error, params.mode);
  if (params.markOrderFailed) {
    await db
      .update(orders)
      .set({ paymentStatus: 'Failed', updatedAt: new Date() })
      .where(and(eq(orders.id, params.vyraanOrderId), ne(orders.paymentStatus, 'Paid')));
  }
  await recordAudit(
    params.actorUid,
    params.action || 'RAZORPAY_PAYMENT_FAILED',
    'razorpay_order',
    params.vyraanOrderId,
    {
      vyraanOrderId: params.vyraanOrderId,
      orderId: params.error.orderId || undefined,
      paymentId: params.error.paymentId || undefined,
      code: params.error.code || undefined,
      description: params.error.description || undefined,
      source: params.error.source || params.sourceTag,
      step: params.error.step || undefined,
      reason: params.error.reason || undefined,
      method: params.error.method || undefined,
      amount: params.error.amount,
      status: params.error.status || 'failed',
      mode: params.mode,
      category: classified.category,
      userMessage: classified.userMessage,
      recommendedActions: classified.recommendedActions,
      eventId: params.eventId || undefined,
    }
  );
  return classified;
}

// Razorpay removed from active checkout — retire payment initiation endpoints cleanly.
app.all(
  [
    '/api/payments/razorpay/order',
    '/api/payments/razorpay/qr',
    '/api/payments/razorpay/verify',
    '/api/payments/razorpay/failed',
    '/api/payments/razorpay/webhook',
  ],
  (_req, res) => {
    res.status(410).json({
      error:
        'Razorpay checkout has been retired and replaced by Direct UPI QR payments. Historical Razorpay order records remain preserved.',
      code: 'RAZORPAY_RETIRED',
    });
  }
);

// 1. Legacy Razorpay order route (unreachable — retired with 410 Gone above)
app.post('/api/payments/razorpay/order', requireAuth, async (req: AuthRequest, res) => {
  if (!checkRateLimit(`rzp-order:${req.dbUser!.id}`, 15, 60_000)) {
    res.status(429).json({ error: 'Too many payment initialization requests. Please wait a minute.' });
    return;
  }
  const cfg = getRazorpayConfig();
  if (cfg.keyMismatch) {
    res.status(503).json({ error: cfg.keyMismatchMessage, code: 'KEY_MISMATCH' });
    return;
  }
  if (!cfg.enabled) {
    res.status(503).json({
      error:
        'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server yet.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const orderId = String(req.body?.orderId || '').trim();
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.status === 'Cancelled') {
      res.status(400).json({ error: 'This order is cancelled and cannot be paid.' });
      return;
    }
    if (ord.paymentStatus === 'Paid') {
      res.json({
        alreadyPaid: true,
        orderId: ord.id,
        razorpayOrderId: ord.razorpayOrderId || '',
        keyId: cfg.keyId,
        amountPaise: Math.round(ord.total * 100),
        amountInr: ord.total,
        currency: 'INR',
        mode: cfg.mode,
      });
      return;
    }
    if (ord.paymentMethod !== 'Razorpay') {
      res.status(400).json({ error: 'This order is not set to Razorpay online payment.' });
      return;
    }

    const amountPaise = Math.round(ord.total * 100);
    if (amountPaise < 100) {
      res.status(400).json({ error: 'Order payable amount must be at least ₹1.00.' });
      return;
    }

    // Never reuse a Test Mode order in Live Mode (or vice-versa)!
    const prevMode = await getOrderRazorpayMode(ord.id);
    let razorpayOrderId = '';
    let reused = false;

    if (
      ord.razorpayOrderId &&
      ord.razorpayOrderId.startsWith('order_') &&
      prevMode === cfg.mode
    ) {
      const existingCheck = await razorpayFetch(`/orders/${encodeURIComponent(ord.razorpayOrderId)}`, {
        method: 'GET',
      });
      if (
        existingCheck.ok &&
        String(existingCheck.data['status'] || '') !== 'paid' &&
        Number(existingCheck.data['amount'] || 0) === amountPaise &&
        String(existingCheck.data['currency'] || '') === 'INR'
      ) {
        razorpayOrderId = ord.razorpayOrderId;
        reused = true;
      }
    }

    if (!razorpayOrderId) {
      const createRes = await razorpayFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: ord.id.slice(0, 40),
          notes: {
            vyraanOrderId: ord.id,
            mode: cfg.mode,
            customerId: String(ord.userId),
          },
        }),
      });
      if (!createRes.ok || !createRes.data['id']) {
        const structured = extractRazorpayApiError(createRes.data, {
          amount: amountPaise,
          step: 'create_order',
        });
        const classified = await recordRazorpayFailure({
          actorUid: req.dbUser!.uid,
          vyraanOrderId: ord.id,
          action: 'RAZORPAY_ORDER_ERROR',
          mode: cfg.mode,
          sourceTag: 'create_order',
          error: structured,
          markOrderFailed: false,
        });
        res.status(createRes.status >= 400 && createRes.status < 600 ? createRes.status : 502).json({
          error: classified.userMessage,
          category: classified.category,
          details: structured,
        });
        return;
      }
      razorpayOrderId = String(createRes.data['id']);
      await db
        .update(orders)
        .set({ razorpayOrderId, paymentStatus: 'Pending', updatedAt: new Date() })
        .where(and(eq(orders.id, ord.id), eq(orders.userId, ord.userId), ne(orders.paymentStatus, 'Paid')));

      await recordAudit(req.dbUser!.uid, 'RAZORPAY_ORDER_CREATED', 'razorpay_order', ord.id, {
        orderId: razorpayOrderId,
        vyraanOrderId: ord.id,
        amount: amountPaise,
        currency: 'INR',
        mode: cfg.mode,
        previousOrderMode: prevMode,
        replacedMismatchedOrder: Boolean(ord.razorpayOrderId && prevMode !== cfg.mode),
        status: 'created',
      });
    }

    res.json({
      orderId: ord.id,
      razorpayOrderId,
      keyId: cfg.keyId,
      amountPaise,
      amountInr: ord.total,
      currency: 'INR',
      mode: cfg.mode,
      customerName: ord.customerName,
      customerEmail: ord.email,
      customerPhone: ord.mobile,
      reused,
      testModeWarning: cfg.testModeWarning || undefined,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to initialize Razorpay order.', err);
  }
});

// 2. Generate genuine Razorpay single-use fixed-amount UPI QR Code (POST /v1/payments/qr_codes)
app.post('/api/payments/razorpay/qr', requireAuth, async (req: AuthRequest, res) => {
  if (!checkRateLimit(`rzp-qr:${req.dbUser!.id}`, 10, 60_000)) {
    res.status(429).json({ error: 'Too many QR requests. Please wait a minute and try again.' });
    return;
  }
  const cfg = getRazorpayConfig();
  if (cfg.keyMismatch) {
    res.status(503).json({ error: cfg.keyMismatchMessage, code: 'KEY_MISMATCH' });
    return;
  }
  if (!cfg.enabled) {
    res.status(503).json({
      error:
        'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server yet.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const orderId = String(req.body?.orderId || '').trim();
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.status === 'Cancelled' || ord.paymentMethod !== 'Razorpay') {
      res.status(400).json({ error: 'This order is not eligible for Razorpay UPI QR payment.' });
      return;
    }
    if (ord.paymentStatus === 'Paid') {
      res.status(409).json({ error: 'Order is already paid.', alreadyPaid: true });
      return;
    }

    const amountPaise = Math.round(ord.total * 100);
    if (amountPaise < 100) {
      res.status(400).json({ error: 'Order payable amount must be at least ₹1.00.' });
      return;
    }

    // Reuse an active unexpired same-mode QR for this order if available
    const nowSec = Math.floor(Date.now() / 1000);
    const recentQrLogs = await db
      .select({ details: auditLogs.details })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityId, ord.id), eq(auditLogs.action, 'RAZORPAY_QR_CREATED')))
      .orderBy(desc(auditLogs.createdAt))
      .limit(5);
    for (const row of recentQrLogs) {
      const d = (row.details || {}) as Record<string, unknown>;
      const existingQrId = String(d['qrId'] || '');
      const existingMode = String(d['mode'] || '');
      const existingCloseBy = Number(d['closeBy'] || 0);
      if (existingQrId.startsWith('qr_') && existingMode === cfg.mode && existingCloseBy > nowSec + 60) {
        const checkQr = await razorpayFetch(`/payments/qr_codes/${encodeURIComponent(existingQrId)}`, {
          method: 'GET',
        });
        if (
          checkQr.ok &&
          String(checkQr.data['status'] || '') === 'active' &&
          Number(checkQr.data['payment_amount'] || 0) === amountPaise &&
          String(checkQr.data['image_url'] || '')
        ) {
          res.json({
            qrId: existingQrId,
            orderId: ord.id,
            razorpayOrderId: ord.razorpayOrderId || undefined,
            imageUrl: String(checkQr.data['image_url']),
            imageContent: checkQr.data['image_content'] ? String(checkQr.data['image_content']) : undefined,
            amountPaise,
            amountInr: ord.total,
            currency: 'INR',
            status: 'active',
            usage: String(checkQr.data['usage'] || 'single_use'),
            type: String(checkQr.data['type'] || 'upi_qr'),
            fixedAmount: Boolean(checkQr.data['fixed_amount']),
            mode: cfg.mode,
            expiresAt: new Date(Number(checkQr.data['close_by'] || existingCloseBy) * 1000).toISOString(),
            expiresAtEpochSec: Number(checkQr.data['close_by'] || existingCloseBy),
            reused: true,
            testModeWarning: cfg.testModeWarning || undefined,
          });
          return;
        }
      }
    }

    const closeBy = nowSec + 15 * 60; // 15 min expiry
    const qrRes = await razorpayFetch('/payments/qr_codes', {
      method: 'POST',
      body: JSON.stringify({
        type: 'upi_qr',
        name: 'VYRAAN',
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: amountPaise,
        description: `Order ${ord.id}`,
        close_by: closeBy,
        notes: {
          vyraanOrderId: ord.id,
          mode: cfg.mode,
          customerId: String(ord.userId),
        },
      }),
    });

    if (!qrRes.ok || !qrRes.data['id'] || !qrRes.data['image_url']) {
      const structured = extractRazorpayApiError(qrRes.data, {
        amount: amountPaise,
        method: 'upi',
        step: 'create_qr_code',
      });
      const classified = await recordRazorpayFailure({
        actorUid: req.dbUser!.uid,
        vyraanOrderId: ord.id,
        action: 'RAZORPAY_QR_ERROR',
        mode: cfg.mode,
        sourceTag: 'qr_code_api',
        error: structured,
        markOrderFailed: false,
      });
      res.status(qrRes.status >= 400 && qrRes.status < 600 ? qrRes.status : 502).json({
        error: classified.userMessage,
        code: structured.code,
        category: classified.category,
        details: structured,
      });
      return;
    }

    const qrId = String(qrRes.data['id']);
    const actualCloseBy = Number(qrRes.data['close_by'] || closeBy);

    await recordAudit(req.dbUser!.uid, 'RAZORPAY_QR_CREATED', 'razorpay_order', ord.id, {
      qrId,
      vyraanOrderId: ord.id,
      orderId: ord.razorpayOrderId || undefined,
      amount: amountPaise,
      type: 'upi_qr',
      usage: 'single_use',
      fixedAmount: true,
      mode: cfg.mode,
      closeBy: actualCloseBy,
      expiresAt: new Date(actualCloseBy * 1000).toISOString(),
      status: String(qrRes.data['status'] || 'active'),
    });

    res.json({
      qrId,
      orderId: ord.id,
      razorpayOrderId: ord.razorpayOrderId || undefined,
      imageUrl: String(qrRes.data['image_url']),
      imageContent: qrRes.data['image_content'] ? String(qrRes.data['image_content']) : undefined,
      amountPaise,
      amountInr: ord.total,
      currency: 'INR',
      status: String(qrRes.data['status'] || 'active'),
      usage: 'single_use',
      type: 'upi_qr',
      fixedAmount: true,
      mode: cfg.mode,
      expiresAt: new Date(actualCloseBy * 1000).toISOString(),
      expiresAtEpochSec: actualCloseBy,
      reused: false,
      testModeWarning: cfg.testModeWarning || undefined,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to generate Razorpay UPI QR code.', err);
  }
});

// 3. Authoritative payment verification: HMAC signature + GET /v1/payments/:id capture check
app.post('/api/payments/razorpay/verify', requireAuth, async (req: AuthRequest, res) => {
  if (!checkRateLimit(`rzp-verify:${req.dbUser!.id}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many verification requests. Please wait briefly.' });
    return;
  }
  const cfg = getRazorpayConfig();
  if (!cfg.enabled) {
    res.status(503).json({ error: 'Razorpay is not configured on the server.' });
    return;
  }

  const schema = z.object({
    orderId: z.string().min(1).max(80),
    razorpay_order_id: z.string().min(1).max(100),
    razorpay_payment_id: z.string().min(1).max(100),
    razorpay_signature: z.string().min(1).max(256),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification payload.' });
    return;
  }

  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (ord.paymentStatus === 'Paid') {
      res.json({
        ok: true,
        verified: true,
        paymentStatus: 'Paid',
        paymentId: ord.razorpayPaymentId || razorpay_payment_id,
        orderId: ord.id,
        mode: cfg.mode,
      });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', cfg.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (!timingSafeEqualHex(expectedSig, razorpay_signature.trim())) {
      await recordRazorpayFailure({
        actorUid: req.dbUser!.uid,
        vyraanOrderId: ord.id,
        action: 'RAZORPAY_VERIFY_REJECTED',
        mode: cfg.mode,
        sourceTag: 'signature_verify',
        error: {
          code: 'SIGNATURE_MISMATCH',
          description: 'HMAC-SHA256 payment signature did not match.',
          source: 'merchant_config',
          step: 'signature_verification',
          reason: 'invalid_signature',
          orderId: razorpay_order_id,
          paymentId: razorpay_payment_id,
          amount: Math.round(ord.total * 100),
          status: 'rejected',
        },
        markOrderFailed: false,
      });
      res.status(401).json({ error: 'Payment signature verification failed.' });
      return;
    }

    // Authoritative server-to-server capture check via Razorpay API
    const pmtRes = await razorpayFetch(`/payments/${encodeURIComponent(razorpay_payment_id)}`, {
      method: 'GET',
    });
    if (!pmtRes.ok) {
      const structured = extractRazorpayApiError(pmtRes.data, {
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        amount: Math.round(ord.total * 100),
        step: 'fetch_payment',
      });
      const classified = await recordRazorpayFailure({
        actorUid: req.dbUser!.uid,
        vyraanOrderId: ord.id,
        action: 'RAZORPAY_VERIFY_REJECTED',
        mode: cfg.mode,
        sourceTag: 'fetch_payment',
        error: structured,
        markOrderFailed: false,
      });
      res.status(502).json({ error: classified.userMessage });
      return;
    }

    const expectedPaise = Math.round(ord.total * 100);
    const pmtStatus = String(pmtRes.data['status'] || '').toLowerCase();
    const pmtAmount = Number(pmtRes.data['amount'] || 0);
    const pmtCurrency = String(pmtRes.data['currency'] || '').toUpperCase();
    const pmtOrderId = String(pmtRes.data['order_id'] || '');
    const pmtMethod = String(pmtRes.data['method'] || 'razorpay');

    if (
      pmtStatus !== 'captured' ||
      pmtAmount !== expectedPaise ||
      pmtCurrency !== 'INR' ||
      pmtOrderId !== razorpay_order_id
    ) {
      const errDetail: RazorpayStructuredError = {
        code: pmtRes.data['error_code'] ? String(pmtRes.data['error_code']) : 'PAYMENT_NOT_CAPTURED',
        description:
          pmtRes.data['error_description']
            ? String(pmtRes.data['error_description'])
            : `Payment verification mismatch (status=${pmtStatus}, amount=${pmtAmount}, currency=${pmtCurrency}).`,
        source: pmtRes.data['error_source'] ? String(pmtRes.data['error_source']) : 'gateway',
        step: pmtRes.data['error_step'] ? String(pmtRes.data['error_step']) : 'payment_capture',
        reason: pmtRes.data['error_reason'] ? String(pmtRes.data['error_reason']) : pmtStatus,
        orderId: pmtOrderId || razorpay_order_id,
        paymentId: razorpay_payment_id,
        method: pmtMethod,
        amount: pmtAmount,
        status: pmtStatus,
      };
      const classified = await recordRazorpayFailure({
        actorUid: req.dbUser!.uid,
        vyraanOrderId: ord.id,
        action: 'RAZORPAY_VERIFY_REJECTED',
        mode: cfg.mode,
        sourceTag: 'capture_check',
        error: errDetail,
        markOrderFailed: pmtStatus === 'failed',
      });
      res.status(pmtStatus === 'authorized' ? 202 : 422).json({
        error: classified.userMessage,
        status: pmtStatus,
        category: classified.category,
      });
      return;
    }

    await markRazorpayOrderPaidAtomic({
      orderId: ord.id,
      userId: ord.userId,
      razorpayOrderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      amountPaise: expectedPaise,
      source: 'client_verify_and_api_capture',
      mode: cfg.mode,
      method: pmtMethod,
      actorUid: req.dbUser!.uid,
    });

    res.json({
      ok: true,
      verified: true,
      paymentStatus: 'Paid',
      paymentId: razorpay_payment_id,
      orderId: ord.id,
      mode: cfg.mode,
    });
  } catch (err) {
    sendError(res, 500, 'Payment verification failed.', err);
  }
});

// 4. Record structured payment failure (10 fields + root-cause classification)
app.post('/api/payments/razorpay/failed', requireAuth, async (req: AuthRequest, res) => {
  if (!checkRateLimit(`rzp-failed:${req.dbUser!.id}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many requests.' });
    return;
  }
  const cfg = getRazorpayConfig();
  try {
    const schema = z.object({
      orderId: z.string().min(1).max(80),
      razorpayOrderId: z.string().max(100).optional(),
      paymentId: z.string().max(100).optional(),
      error: z.object({
        code: z.string().max(120).optional(),
        description: z.string().max(500).optional(),
        source: z.string().max(120).optional(),
        step: z.string().max(120).optional(),
        reason: z.string().max(200).optional(),
        method: z.string().max(60).optional(),
        amount: z.number().optional(),
        status: z.string().max(60).optional(),
      }),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid failure payload.' });
      return;
    }
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, parsed.data.orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const classified = await recordRazorpayFailure({
      actorUid: req.dbUser!.uid,
      vyraanOrderId: ord.id,
      action: 'RAZORPAY_PAYMENT_FAILED',
      mode: cfg.mode,
      sourceTag: 'checkout_failed_event',
      error: {
        ...parsed.data.error,
        orderId: parsed.data.razorpayOrderId || ord.razorpayOrderId || undefined,
        paymentId: parsed.data.paymentId || undefined,
        amount: parsed.data.error.amount ?? Math.round(ord.total * 100),
      },
      markOrderFailed: ord.paymentStatus !== 'Paid',
    });
    res.json({
      ok: true,
      paymentStatus: ord.paymentStatus === 'Paid' ? 'Paid' : 'Failed',
      category: classified.category,
      userMessage: classified.userMessage,
      recommendedActions: classified.recommendedActions,
    });
  } catch (err) {
    sendError(res, 500, 'Unable to record payment failure.', err);
  }
});

// 5. Reconcile & check authoritative Razorpay status before creating any retry attempt
app.get('/api/payments/razorpay/status/:orderId', requireAuth, async (req: AuthRequest, res) => {
  if (!checkRateLimit(`rzp-status:${req.dbUser!.id}`, 30, 60_000)) {
    res.status(429).json({ error: 'Too many status checks. Please wait briefly.' });
    return;
  }
  const cfg = getRazorpayConfig();
  try {
    const orderId = String(req.params['orderId'] || '').trim();
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const orderMode = await getOrderRazorpayMode(ord.id);
    const modeMismatch = Boolean(
      cfg.mode !== 'unset' && orderMode !== 'unknown' && orderMode !== cfg.mode
    );

    // Fetch latest QR log if any
    const qrLogs = await db
      .select({ details: auditLogs.details })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityId, ord.id), eq(auditLogs.action, 'RAZORPAY_QR_CREATED')))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    const latestQrDetail = (qrLogs[0]?.details || {}) as Record<string, unknown>;
    const latestQrId = String(latestQrDetail['qrId'] || '');
    const latestQrMode = String(latestQrDetail['mode'] || '');
    let qrStatus: string | undefined = latestQrDetail['status'] ? String(latestQrDetail['status']) : undefined;
    const qrExpiresAt: string | undefined = latestQrDetail['expiresAt']
      ? String(latestQrDetail['expiresAt'])
      : undefined;

    // Live reconciliation if still Pending/Failed and credentials match order mode
    if (
      cfg.enabled &&
      !modeMismatch &&
      ord.paymentMethod === 'Razorpay' &&
      ord.paymentStatus !== 'Paid' &&
      ord.paymentStatus !== 'Refunded'
    ) {
      const expectedPaise = Math.round(ord.total * 100);
      // Check Razorpay Order payments
      if (ord.razorpayOrderId && ord.razorpayOrderId.startsWith('order_')) {
        const pmts = await razorpayFetch(
          `/orders/${encodeURIComponent(ord.razorpayOrderId)}/payments`,
          { method: 'GET' }
        );
        const items = Array.isArray(pmts.data['items'])
          ? (pmts.data['items'] as Record<string, unknown>[])
          : [];
        const captured = items.find(
          (p) =>
            String(p['status'] || '') === 'captured' &&
            Number(p['amount'] || 0) === expectedPaise &&
            String(p['currency'] || '').toUpperCase() === 'INR'
        );
        if (captured && captured['id']) {
          await markRazorpayOrderPaidAtomic({
            orderId: ord.id,
            userId: ord.userId,
            razorpayOrderId: ord.razorpayOrderId,
            paymentId: String(captured['id']),
            amountPaise: expectedPaise,
            source: 'status_reconcile_order_api',
            mode: cfg.mode,
            method: String(captured['method'] || 'razorpay'),
            actorUid: 'system',
          });
        }
      }

      // Check Razorpay QR payments if QR exists and same mode
      if (latestQrId.startsWith('qr_') && latestQrMode === cfg.mode) {
        const qrInfo = await razorpayFetch(`/payments/qr_codes/${encodeURIComponent(latestQrId)}`, {
          method: 'GET',
        });
        if (qrInfo.ok && qrInfo.data['status']) {
          qrStatus = String(qrInfo.data['status']);
        }
        const qrPmts = await razorpayFetch(
          `/payments/qr_codes/${encodeURIComponent(latestQrId)}/payments`,
          { method: 'GET' }
        );
        const qItems = Array.isArray(qrPmts.data['items'])
          ? (qrPmts.data['items'] as Record<string, unknown>[])
          : [];
        const qCaptured = qItems.find(
          (p) =>
            String(p['status'] || '') === 'captured' &&
            Number(p['amount'] || 0) === expectedPaise &&
            String(p['currency'] || '').toUpperCase() === 'INR'
        );
        if (qCaptured && qCaptured['id']) {
          await markRazorpayOrderPaidAtomic({
            orderId: ord.id,
            userId: ord.userId,
            razorpayOrderId: String(qCaptured['order_id'] || ord.razorpayOrderId || latestQrId),
            paymentId: String(qCaptured['id']),
            amountPaise: expectedPaise,
            source: 'status_reconcile_qr_api',
            mode: cfg.mode,
            method: String(qCaptured['method'] || 'upi'),
            actorUid: 'system',
          });
        }
      }
    }

    const [fresh] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, ord.id), eq(orders.userId, req.dbUser!.id)))
      .limit(1);

    const lastFailRows = await db
      .select({ details: auditLogs.details })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.entityId, ord.id),
          inArray(auditLogs.action, [
            'RAZORPAY_PAYMENT_FAILED',
            'RAZORPAY_QR_ERROR',
            'RAZORPAY_ORDER_ERROR',
            'RAZORPAY_VERIFY_REJECTED',
          ])
        )
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    const lastError = lastFailRows[0]
      ? ((lastFailRows[0].details || {}) as Record<string, unknown>)
      : null;

    res.json({
      orderId: fresh!.id,
      status: fresh!.status,
      paymentMethod: fresh!.paymentMethod,
      paymentStatus: fresh!.paymentStatus,
      total: fresh!.total,
      razorpayOrderId: fresh!.razorpayOrderId || undefined,
      razorpayPaymentId: fresh!.razorpayPaymentId || undefined,
      mode: cfg.mode,
      orderMode,
      modeMismatch,
      qrId: latestQrId || undefined,
      qrStatus,
      qrExpiresAt,
      lastError,
      testModeWarning: cfg.testModeWarning || undefined,
    });
  } catch (err) {
    sendError(res, 500, 'Unable to check Razorpay payment status.', err);
  }
});

// 6. Hardened Razorpay Webhook (raw-body HMAC-SHA256 + duplicate event guard)
app.post('/api/payments/razorpay/webhook', async (req: RawBodyRequest, res) => {
  if (!checkRateLimit(`rzp-webhook:${req.ip}`, 60, 60_000)) {
    res.status(429).json({ error: 'Rate limit exceeded.' });
    return;
  }
  const cfg = getRazorpayConfig();
  if (!cfg.webhookSecret) {
    res.status(503).json({
      error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server. Webhook verification unavailable.',
    });
    return;
  }
  const signature = String(req.headers['x-razorpay-signature'] || '').trim();
  const eventId = String(req.headers['x-razorpay-event-id'] || '').trim();
  const rawBody = req.rawBody;
  if (!signature || !rawBody || rawBody.length === 0) {
    res.status(400).json({ error: 'Missing webhook signature or body.' });
    return;
  }
  const expected = crypto.createHmac('sha256', cfg.webhookSecret).update(rawBody).digest('hex');
  if (!timingSafeEqualHex(expected, signature)) {
    await recordAudit('system', 'RAZORPAY_WEBHOOK_INVALID_SIG', 'razorpay_webhook', eventId || 'unknown', {
      eventId: eventId || undefined,
      mode: cfg.mode,
    });
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  try {
    if (eventId && (await isWebhookEventAlreadyProcessed(eventId))) {
      await recordAudit('system', 'RAZORPAY_DUPLICATE_WEBHOOK', 'razorpay_webhook', eventId, {
        eventId,
        mode: cfg.mode,
      });
      res.json({ ok: true, duplicate: true });
      return;
    }

    const body = req.body as {
      event?: string;
      payload?: {
        payment?: { entity?: Record<string, unknown> };
        order?: { entity?: Record<string, unknown> };
        qr_code?: { entity?: Record<string, unknown> };
      };
    };
    const eventName = String(body.event || '');
    const pmt = body.payload?.payment?.entity;
    const ordEntity = body.payload?.order?.entity;
    const qrEntity = body.payload?.qr_code?.entity;

    const rzpOrderId = String(pmt?.['order_id'] || ordEntity?.['id'] || '');
    const notesObj = ((pmt?.['notes'] || qrEntity?.['notes'] || ordEntity?.['notes'] || {}) as Record<
      string,
      unknown
    >);
    const vyraanOrderIdFromNotes = String(notesObj['vyraanOrderId'] || '');

    let ord: (typeof orders.$inferSelect) | undefined;
    if (vyraanOrderIdFromNotes) {
      [ord] = await db.select().from(orders).where(eq(orders.id, vyraanOrderIdFromNotes)).limit(1);
    }
    if (!ord && rzpOrderId) {
      [ord] = await db.select().from(orders).where(eq(orders.razorpayOrderId, rzpOrderId)).limit(1);
    }
    if (!ord) {
      res.json({ ok: true, ignored: true, reason: 'No matching order found.' });
      return;
    }

    const expectedPaise = Math.round(ord.total * 100);

    if (eventName === 'payment.failed') {
      await recordRazorpayFailure({
        actorUid: 'system',
        vyraanOrderId: ord.id,
        action: 'RAZORPAY_PAYMENT_FAILED',
        mode: cfg.mode,
        sourceTag: 'webhook_payment_failed',
        eventId: eventId || undefined,
        error: {
          code: pmt?.['error_code'] ? String(pmt['error_code']) : undefined,
          description: pmt?.['error_description'] ? String(pmt['error_description']) : 'Payment failed.',
          source: pmt?.['error_source'] ? String(pmt['error_source']) : 'webhook',
          step: pmt?.['error_step'] ? String(pmt['error_step']) : undefined,
          reason: pmt?.['error_reason'] ? String(pmt['error_reason']) : undefined,
          paymentId: pmt?.['id'] ? String(pmt['id']) : undefined,
          orderId: rzpOrderId || undefined,
          method: pmt?.['method'] ? String(pmt['method']) : undefined,
          amount: Number(pmt?.['amount'] || expectedPaise),
          status: String(pmt?.['status'] || 'failed'),
        },
        markOrderFailed: ord.paymentStatus !== 'Paid',
      });
      res.json({ ok: true, event: eventName });
      return;
    }

    if (eventName === 'payment.captured' || eventName === 'qr_code.credited' || eventName === 'order.paid') {
      const paymentId = String(pmt?.['id'] || '');
      const amount = Number(pmt?.['amount'] ?? qrEntity?.['payments_amount_received'] ?? 0);
      const currency = String(pmt?.['currency'] || 'INR').toUpperCase();
      if (currency !== 'INR' || amount !== expectedPaise || !paymentId) {
        await recordRazorpayFailure({
          actorUid: 'system',
          vyraanOrderId: ord.id,
          action: 'RAZORPAY_WEBHOOK_REJECTED',
          mode: cfg.mode,
          sourceTag: `webhook_${eventName}`,
          eventId: eventId || undefined,
          error: {
            code: 'WEBHOOK_PAYLOAD_MISMATCH',
            description: `Webhook amount (${amount}) or currency (${currency}) did not match expected ${expectedPaise} INR.`,
            source: 'webhook',
            step: eventName,
            reason: 'amount_or_currency_mismatch',
            paymentId: paymentId || undefined,
            orderId: rzpOrderId || undefined,
            amount,
            status: 'rejected',
          },
          markOrderFailed: false,
        });
        res.status(422).json({ error: 'Webhook payload did not match order amount or currency.' });
        return;
      }

      const result = await markRazorpayOrderPaidAtomic({
        orderId: ord.id,
        userId: ord.userId,
        razorpayOrderId: rzpOrderId || ord.razorpayOrderId || String(qrEntity?.['id'] || ''),
        paymentId,
        amountPaise: expectedPaise,
        source: `webhook_${eventName}`,
        mode: cfg.mode,
        method: String(pmt?.['method'] || (eventName === 'qr_code.credited' ? 'upi' : 'razorpay')),
        eventId: eventId || undefined,
        actorUid: 'system',
      });
      res.json({ ok: true, verified: true, transitioned: result.transitioned, event: eventName });
      return;
    }

    await recordAudit('system', 'RAZORPAY_WEBHOOK_PROCESSED', 'razorpay_webhook', eventId || ord.id, {
      event: eventName,
      eventId: eventId || undefined,
      vyraanOrderId: ord.id,
      mode: cfg.mode,
    });
    res.json({ ok: true, ignored: true, event: eventName });
  } catch (err) {
    sendError(res, 500, 'Razorpay webhook processing failed.', err);
  }
});

// Reviews (strictly sets verifiedPurchase based on real DB order history!)
app.post('/api/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      productId: z.string().min(1),
      rating: z.number().int().min(1).max(5),
      title: z.string().max(120).optional().default(''),
      comment: z.string().min(5).max(1500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review.' });
      return;
    }
    const userOrderIds = await db.select({ id: orders.id }).from(orders).where(eq(orders.userId, req.dbUser!.id));
    let verifiedPurchase = false;
    if (userOrderIds.length > 0) {
      const bought = await db
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(
          and(
            inArray(orderItems.orderId, userOrderIds.map((o) => o.id)),
            eq(orderItems.productId, parsed.data.productId)
          )
        )
        .limit(1);
      verifiedPurchase = bought.length > 0;
    }

    const [created] = await db
      .insert(reviews)
      .values({
        productId: parsed.data.productId,
        userId: req.dbUser!.id,
        customerName: req.dbUser!.name,
        rating: parsed.data.rating,
        title: parsed.data.title,
        comment: parsed.data.comment.trim(),
        verifiedPurchase,
        status: 'Approved',
      })
      .returning();

    // Recompute product aggregate rating honestly from Approved reviews
    const agg = await db
      .select({
        count: sql<number>`count(*)::int`,
        avg: sql<string>`coalesce(round(avg(${reviews.rating})::numeric, 2), 0.00)::text`,
      })
      .from(reviews)
      .where(and(eq(reviews.productId, parsed.data.productId), eq(reviews.status, 'Approved')));
    await db
      .update(products)
      .set({
        reviewCount: agg[0]?.count ?? 0,
        rating: agg[0]?.avg ?? '0.00',
      })
      .where(eq(products.id, parsed.data.productId));

    res.status(201).json({ review: created });
  } catch (err) {
    sendError(res, 500, 'Failed to submit review.', err);
  }
});

app.post('/api/reviews/:id/helpful', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [updated] = await db
      .update(reviews)
      .set({ helpfulCount: sql`${reviews.helpfulCount} + 1` })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ review: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to mark review helpful.', err);
  }
});

// Product Questions
app.post('/api/questions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      productId: z.string().min(1),
      customerName: z.string().min(2).max(100).optional(),
      question: z.string().min(5).max(600),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please write a clear question (min 5 characters).' });
      return;
    }
    const [created] = await db
      .insert(productQuestions)
      .values({
        productId: parsed.data.productId,
        userId: req.dbUser?.id ?? null,
        customerName: req.dbUser?.name || parsed.data.customerName || 'Shopper',
        question: parsed.data.question.trim(),
      })
      .returning();
    res.status(201).json({ question: created });
  } catch (err) {
    sendError(res, 500, 'Failed to submit question.', err);
  }
});

// Complaints (consumer remedy workflow)
app.get('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(complaints)
      .where(eq(complaints.userId, req.dbUser!.id))
      .orderBy(desc(complaints.createdAt));
    res.json({ complaints: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load complaints.', err);
  }
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      orderId: z.string().min(1),
      reason: z.enum(['Defective', 'Damaged', 'Wrong Item', 'Counterfeit', 'Materially Different']),
      details: z.string().min(10).max(1500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid complaint.' });
      return;
    }
    const [ord] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, parsed.data.orderId), eq(orders.userId, req.dbUser!.id)))
      .limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found in your account.' });
      return;
    }
    const id = `CMP-${crypto.randomInt(10000, 99999)}`;
    const [created] = await db
      .insert(complaints)
      .values({
        id,
        orderId: ord.id,
        userId: req.dbUser!.id,
        reason: parsed.data.reason,
        details: parsed.data.details.trim(),
        status: 'Requested',
      })
      .returning();
    res.status(201).json({ complaint: created });
  } catch (err) {
    sendError(res, 500, 'Failed to submit complaint.', err);
  }
});

// Support Tickets
app.get('/api/support', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, req.dbUser!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load support tickets.', err);
  }
});

app.post('/api/support', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(120),
      email: z.string().email().max(150),
      topic: z.string().min(2).max(120),
      message: z.string().min(5).max(2000),
      orderId: z.string().max(40).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid support request.' });
      return;
    }
    const id = `SUP-${crypto.randomInt(10000, 99999)}`;
    const [created] = await db
      .insert(supportTickets)
      .values({
        id,
        userId: req.dbUser?.id ?? null,
        name: parsed.data.name.trim(),
        email: parsed.data.email.trim().toLowerCase(),
        topic: parsed.data.topic.trim(),
        message: parsed.data.message.trim(),
        orderId: parsed.data.orderId || null,
        status: 'Open',
      })
      .returning();
    res.status(201).json({ ticket: created });
  } catch (err) {
    sendError(res, 500, 'Failed to submit support ticket.', err);
  }
});

// Newsletter subscription (persisted in site_settings JSON array with dedupe)
app.post('/api/newsletter', async (req, res) => {
  try {
    const schema = z.object({ email: z.string().email().max(180) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const existing = await getSetting<{ emails: string[]; subscribedAt: Record<string, string> }>('newsletter_subscribers', {
      emails: [],
      subscribedAt: {},
    });
    const emails = Array.isArray(existing.emails) ? existing.emails : [];
    const alreadySubscribed = emails.includes(email);
    if (!alreadySubscribed) {
      const next = {
        emails: [...emails, email].slice(-5000),
        subscribedAt: { ...(existing.subscribedAt || {}), [email]: new Date().toISOString() },
      };
      await db
        .insert(siteSettings)
        .values({ key: 'newsletter_subscribers', value: next, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: next, updatedAt: new Date() },
        });
    }
    res.status(alreadySubscribed ? 200 : 201).json({
      ok: true,
      alreadySubscribed,
      message: alreadySubscribed ? 'You are already subscribed to VYRAAN updates.' : 'Thank you for subscribing to VYRAAN updates.',
    });
  } catch (err) {
    sendError(res, 500, 'Failed to subscribe to newsletter.', err);
  }
});

// Customer's own reviews & active coupons
app.get('/api/me/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const myReviews = await db
      .select()
      .from(reviews)
      .where(eq(reviews.userId, req.dbUser!.id))
      .orderBy(desc(reviews.createdAt));
    const pIds = Array.from(new Set(myReviews.map((r) => r.productId)));
    const prodRows = pIds.length
      ? await db.select({ id: products.id, name: products.name, image: products.image }).from(products).where(inArray(products.id, pIds))
      : [];
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    res.json({
      reviews: myReviews.map((r) => ({
        ...r,
        productName: prodMap.get(r.productId)?.name || 'Product',
        productImage: prodMap.get(r.productId)?.image || '',
      })),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load your reviews.', err);
  }
});

// Coupon & Reward Redemption APIs are permanently disabled (historical DB records preserved)
app.get('/api/me/coupons', requireAuth, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Coupons have been disabled.' });
});

app.get('/api/rewards', requireAuth, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Reward points redemption has been discontinued.' });
});

app.post('/api/rewards/redeem', requireAuth, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Reward points redemption has been discontinued.' });
});

app.get('/api/referrals', requireAuth, async (req: AuthRequest, res) => {
  try {
    const made = await db
      .select()
      .from(referrals)
      .where(eq(referrals.referrerUserId, req.dbUser!.id))
      .orderBy(desc(referrals.createdAt));
    res.json({
      referralCode: req.dbUser!.referralCode,
      referredByCode: req.dbUser!.referredByCode,
      referrals: made,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load referrals.', err);
  }
});

app.post('/api/referrals/apply', requireAuth, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Referral reward points have been discontinued.' });
});

// Notifications (strictly isolate admin_alert rows from customer portal)
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const isAdmin = isSuperAdminUser(req.dbUser);
    const rows = await db
      .select()
      .from(notifications)
      .where(
        isAdmin
          ? or(eq(notifications.userId, req.dbUser!.id), sql`${notifications.userId} IS NULL`)
          : and(
              or(eq(notifications.userId, req.dbUser!.id), sql`${notifications.userId} IS NULL`),
              ne(notifications.category, 'admin_alert')
            )
      )
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load notifications.', err);
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to mark notification read.', err);
  }
});

// =========================================================================
// PROTECTED SUPER ADMIN API (Strictly requires server-verified owner admin)
// =========================================================================

app.use('/api/admin', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

app.get('/api/admin/session', requireAdmin, async (req: AuthRequest, res) => {
  const u = req.dbUser!;
  await recordAudit(u.uid, 'VERIFY_ADMIN_SESSION', 'session', u.email);
  res.json({
    authorized: true,
    email: u.email,
    name: u.name,
    role: 'super_admin',
  });
});

app.post('/api/admin/seed', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await seedDatabase();
    await recordAudit(req.dbUser!.uid, 'SEED_DATABASE', 'system', 'seed');
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Seed failed.', err);
  }
});

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  try {
    const [allProducts, allOrders, allUsers, allComplaints, allTickets, allReviews, allQuestions, allSuppliers, allBanners, allCats, allBrands] =
      await Promise.all([
        db.select().from(products).orderBy(desc(products.createdAt)),
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(complaints).orderBy(desc(complaints.createdAt)),
        db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)),
        db.select().from(reviews).orderBy(desc(reviews.createdAt)),
        db.select().from(productQuestions).orderBy(desc(productQuestions.createdAt)),
        db.select().from(suppliers).orderBy(asc(suppliers.name)),
        db.select().from(banners).orderBy(asc(banners.sortOrder)),
        db.select().from(categories).orderBy(asc(categories.sortOrder)),
        db.select().from(brands).orderBy(asc(brands.name)),
      ]);
    const oIds = allOrders.map((o) => o.id);
    const items = oIds.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, oIds)) : [];
    const catMap = new Map(allCats.map((c) => [c.id, c]));
    const brandMap = new Map(allBrands.map((b) => [b.id, b]));

    res.json({
      products: allProducts.map((p) => mapProduct(p, catMap, brandMap)),
      categories: allCats,
      brands: allBrands,
      orders: allOrders.map((o) =>
        mapOrderForClient(o, items.filter((i) => i.orderId === o.id))
      ),
      customers: allUsers.map((u) => ({
        id: u.id,
        uid: u.uid,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        rewardPoints: u.rewardPoints,
        loyaltyTier: u.loyaltyTier,
        status: u.status,
        createdAt: u.createdAt,
      })),
      complaints: allComplaints,
      tickets: allTickets,
      reviews: allReviews,
      questions: allQuestions,
      suppliers: allSuppliers,
      banners: allBanners,
      coupons: [],
      integrations: await buildIntegrationFlags(),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load admin console data.', err);
  }
});

// Super Admin Live Razorpay Diagnostic & Event Inspector
app.get('/api/admin/payments/razorpay/status', requireAdmin, async (_req, res) => {
  try {
    const cfg = getRazorpayConfig();
    let ordersApiOk = false;
    let ordersApiError: string | undefined;
    let qrApiOk = false;
    let qrApiCode: string | undefined;
    let qrApiError: string | undefined;
    let qrCount = 0;
    let latestQr: {
      id: string;
      status: string;
      usage?: string;
      type?: string;
      paymentAmount?: number;
      closeBy?: number;
      createdAt?: number;
    } | null = null;

    if (cfg.keyId && cfg.keySecret && !cfg.keyMismatch) {
      const [ordProbe, qrProbe] = await Promise.all([
        razorpayFetch('/orders?count=1', { method: 'GET' }),
        razorpayFetch('/payments/qr_codes?count=5', { method: 'GET' }),
      ]);
      ordersApiOk = ordProbe.ok;
      if (!ordProbe.ok) {
        ordersApiError = extractRazorpayApiError(ordProbe.data).description;
      }
      qrApiOk = qrProbe.ok;
      if (qrProbe.ok) {
        const items = Array.isArray(qrProbe.data['items'])
          ? (qrProbe.data['items'] as Record<string, unknown>[])
          : [];
        qrCount = items.length;
        if (items[0]) {
          latestQr = {
            id: String(items[0]['id'] || ''),
            status: String(items[0]['status'] || ''),
            usage: items[0]['usage'] ? String(items[0]['usage']) : undefined,
            type: items[0]['type'] ? String(items[0]['type']) : undefined,
            paymentAmount: items[0]['payment_amount'] ? Number(items[0]['payment_amount']) : undefined,
            closeBy: items[0]['close_by'] ? Number(items[0]['close_by']) : undefined,
            createdAt: items[0]['created_at'] ? Number(items[0]['created_at']) : undefined,
          };
        }
      } else {
        const qErr = extractRazorpayApiError(qrProbe.data);
        qrApiCode = qErr.code;
        qrApiError = qErr.description;
      }
    } else if (cfg.keyMismatch) {
      ordersApiError = cfg.keyMismatchMessage;
      qrApiError = cfg.keyMismatchMessage;
    } else {
      ordersApiError = 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET not configured on the server.';
      qrApiError = 'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET not configured on the server.';
    }

    const recentRows = await db
      .select()
      .from(auditLogs)
      .where(
        inArray(auditLogs.action, [
          'RAZORPAY_ORDER_CREATED',
          'RAZORPAY_ORDER_ERROR',
          'RAZORPAY_QR_CREATED',
          'RAZORPAY_QR_ERROR',
          'RAZORPAY_PAYMENT_CONFIRMED',
          'RAZORPAY_PAYMENT_FAILED',
          'RAZORPAY_VERIFY_REJECTED',
          'RAZORPAY_WEBHOOK_REJECTED',
          'RAZORPAY_WEBHOOK_INVALID_SIG',
          'RAZORPAY_DUPLICATE_WEBHOOK',
        ])
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(40);

    const recentEvents = recentRows.map((row) => {
      const d = (row.details || {}) as Record<string, unknown>;
      return {
        id: row.id,
        action: row.action,
        entityId: row.entityId,
        createdAt: row.createdAt.toISOString(),
        mode: d['mode'] ? String(d['mode']) : undefined,
        category: d['category'] ? String(d['category']) : undefined,
        source: d['source'] ? String(d['source']) : undefined,
        code: d['code'] ? String(d['code']) : undefined,
        description: d['description'] ? String(d['description']) : undefined,
        step: d['step'] ? String(d['step']) : undefined,
        reason: d['reason'] ? String(d['reason']) : undefined,
        paymentId: d['paymentId'] ? String(d['paymentId']) : undefined,
        orderId: d['orderId'] ? String(d['orderId']) : undefined,
        method: d['method'] ? String(d['method']) : undefined,
        amount: typeof d['amount'] === 'number' ? d['amount'] : undefined,
        status: d['status'] ? String(d['status']) : undefined,
        userMessage: d['userMessage'] ? String(d['userMessage']) : undefined,
        raw: d,
      };
    });

    res.json({
      enabled: cfg.enabled,
      mode: cfg.mode,
      keyIdPrefix: cfg.keyIdPrefix,
      keyMismatch: cfg.keyMismatch,
      keyMismatchMessage: cfg.keyMismatchMessage || undefined,
      webhookConfigured: cfg.webhookConfigured,
      ordersApiOk,
      ordersApiError,
      qrApiOk,
      qrApiCode,
      qrApiError,
      qrCount,
      latestQr,
      testModeNote: cfg.testModeWarning || undefined,
      webhookUrlPath: '/api/payments/razorpay/webhook',
      recentEvents,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to run Razorpay diagnostic check.', err);
  }
});

// Admin Products CRUD
const adminProductSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(160),
  slug: z.string().optional(),
  sku: z.string().min(2).max(60),
  barcode: z.string().max(60).optional().default(''),
  description: z.string().max(4000).default(''),
  highlights: z.array(z.string()).optional().default([]),
  categoryId: z.string().min(1),
  brandId: z.string().nullable().optional(),
  subcategory: z.string().max(80).default('General'),
  mrp: z.number().int().min(1),
  price: z.number().int().min(1),
  costPrice: z.number().int().min(0).optional().default(0),
  taxPercent: z.number().min(0).max(50).optional().default(18),
  stock: z.number().int().min(0).default(0),
  warrantyInfo: z.string().max(400).optional().default(''),
  image: z.string().max(600).default(''),
  gallery: z.array(z.string()).optional().default([]),
  videoUrl: z.string().max(400).optional().default(''),
  artworkKey: z.string().max(40).optional().default(''),
  variants: z.array(z.string()).optional().default([]),
  colors: z.array(z.string()).optional().default([]),
  sizes: z.array(z.string()).optional().default([]),
  material: z.string().max(120).optional().default(''),
  specs: z.array(z.object({ label: z.string(), value: z.string() })).optional().default([]),
  featured: z.boolean().optional().default(false),
  trending: z.boolean().optional().default(false),
  bestSeller: z.boolean().optional().default(false),
  newArrival: z.boolean().optional().default(false),
  priceDrop: z.boolean().optional().default(false),
  clearance: z.boolean().optional().default(false),
  gender: z.enum(['men', 'women', 'unisex']).optional().default('unisex'),
  status: z.enum(['Published', 'Draft', 'Archived']).default('Published'),
});

app.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = adminProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product payload.' });
      return;
    }
    const p = parsed.data;
    if (p.price > p.mrp) {
      res.status(400).json({ error: 'Selling Price cannot exceed MRP.' });
      return;
    }
    const id = p.id || `prod-${Date.now()}`;
    const slug = (p.slug || p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + (p.id ? '' : `-${Date.now().toString().slice(-4)}`);
    const [created] = await db
      .insert(products)
      .values({
        id,
        name: p.name,
        slug,
        sku: p.sku,
        barcode: p.barcode,
        description: p.description,
        highlights: p.highlights,
        categoryId: p.categoryId,
        brandId: p.brandId || null,
        subcategory: p.subcategory,
        mrp: p.mrp,
        price: p.price,
        costPrice: p.costPrice,
        taxPercent: p.taxPercent.toFixed(2),
        stock: p.stock,
        warrantyInfo: p.warrantyInfo,
        image: p.image,
        gallery: p.gallery,
        videoUrl: p.videoUrl,
        artworkKey: p.artworkKey,
        variants: p.variants,
        colors: p.colors,
        sizes: p.sizes,
        material: p.material,
        specs: p.specs,
        featured: p.featured,
        trending: p.trending,
        bestSeller: p.bestSeller,
        newArrival: p.newArrival,
        priceDrop: p.priceDrop,
        clearance: p.clearance,
        gender: p.gender,
        status: p.status,
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'CREATE_PRODUCT', 'product', created.id, { name: created.name });
    res.status(201).json({ product: { ...created, taxPercent: Number(created.taxPercent), rating: Number(created.rating) } });
  } catch (err) {
    sendError(res, 500, 'Failed to create product (SKU or slug may already exist).', err);
  }
});

app.put('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const parsed = adminProductSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update.' });
      return;
    }
    const rawExpected = typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt : null;
    if (rawExpected) {
      const [current] = await db
        .select({ updatedAt: products.updatedAt })
        .from(products)
        .where(eq(products.id, id))
        .limit(1);
      if (!current) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (current.updatedAt && Math.abs(current.updatedAt.getTime() - new Date(rawExpected).getTime()) > 1000) {
        res.status(409).json({
          error: 'This product was updated from another device. Reloading the latest version before saving.',
          code: 'CONFLICT',
        });
        return;
      }
    }
    const { taxPercent, id: _ignored, ...rest } = parsed.data;
    const [updated] = await db
      .update(products)
      .set({
        ...rest,
        ...(taxPercent !== undefined ? { taxPercent: taxPercent.toFixed(2) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    await recordAudit(req.dbUser!.uid, 'UPDATE_PRODUCT', 'product', id, { name: updated.name });
    res.json({ product: { ...updated, taxPercent: Number(updated.taxPercent), rating: Number(updated.rating) } });
  } catch (err) {
    sendError(res, 500, 'Failed to update product.', err);
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']).trim();
    if (!id) {
      res.status(400).json({ error: 'Product ID is required.' });
      return;
    }
    await db.transaction(async (tx) => {
      await tx.update(orderItems).set({ productId: null }).where(eq(orderItems.productId, id));
      await tx.execute(sql`UPDATE product_imports SET published_product_id = NULL WHERE published_product_id = ${id}`);
      await tx.execute(sql`DELETE FROM product_import_approvals WHERE product_id = ${id}`);
      await tx.execute(sql`DELETE FROM product_categories WHERE product_id = ${id}`);
      await tx.execute(sql`DELETE FROM product_images WHERE product_id = ${id}`);
      await tx.execute(sql`DELETE FROM product_specifications WHERE product_id = ${id}`);
      await tx.execute(sql`DELETE FROM product_variants WHERE product_id = ${id}`);
      await tx.delete(productQuestions).where(eq(productQuestions.productId, id));
      await tx.delete(reviews).where(eq(reviews.productId, id));
      await tx.delete(stockMovements).where(eq(stockMovements.productId, id));
      await tx.execute(sql`DELETE FROM inventory WHERE product_id = ${id}`);
      await tx.delete(cartItems).where(eq(cartItems.productId, id));
      await tx.delete(wishlistItems).where(eq(wishlistItems.productId, id));
      await tx.delete(products).where(eq(products.id, id));
    });
    await recordAudit(req.dbUser!.uid, 'DELETE_PRODUCT', 'product', id);
    emitSyncEvent('catalog', 'deleted', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete product.', err);
  }
});

app.post('/api/admin/products/:id/duplicate', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const [orig] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!orig) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const newId = `prod-${Date.now()}`;
    const suffix = Date.now().toString().slice(-4);
    const [copy] = await db
      .insert(products)
      .values({
        ...orig,
        id: newId,
        name: `${orig.name} (Copy)`,
        slug: `${orig.slug}-copy-${suffix}`,
        sku: `${orig.sku}-C${suffix}`,
        status: 'Draft',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'DUPLICATE_PRODUCT', 'product', newId, { from: id });
    res.status(201).json({ product: copy });
  } catch (err) {
    sendError(res, 500, 'Failed to duplicate product.', err);
  }
});

app.patch('/api/admin/products/:id/stock', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const stock = Math.max(0, Math.floor(Number(req.body?.stock)));
    const reason = String(req.body?.reason || 'Manual admin stock adjustment').slice(0, 200);
    const [orig] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!orig) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [updated] = await db.update(products).set({ stock, updatedAt: new Date() }).where(eq(products.id, id)).returning();
    await db.insert(stockMovements).values({
      productId: id,
      delta: stock - orig.stock,
      reason,
      adminUid: req.dbUser!.uid,
    });
    await recordAudit(req.dbUser!.uid, 'ADJUST_STOCK', 'product', id, { from: orig.stock, to: stock });
    res.json({ product: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update stock.', err);
  }
});

// Admin Categories CRUD
app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(2).max(80),
      slug: z.string().min(2).max(80),
      description: z.string().max(400).optional().default(''),
      image: z.string().max(600).optional().default(''),
      subcategories: z.array(z.string()).optional().default([]),
      sortOrder: z.number().int().optional().default(0),
      active: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category data.' });
      return;
    }
    const id = parsed.data.id || `cat-${Date.now()}`;
    const [row] = await db
      .insert(categories)
      .values({ ...parsed.data, id })
      .onConflictDoUpdate({
        target: categories.id,
        set: {
          name: parsed.data.name,
          slug: parsed.data.slug,
          description: parsed.data.description,
          image: parsed.data.image,
          subcategories: parsed.data.subcategories,
          sortOrder: parsed.data.sortOrder,
          active: parsed.data.active,
        },
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'UPSERT_CATEGORY', 'category', row.id, { name: row.name });
    res.json({ category: row });
  } catch (err) {
    sendError(res, 500, 'Failed to save category.', err);
  }
});

app.delete('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    await db.delete(categories).where(eq(categories.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_CATEGORY', 'category', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 409, 'Category has linked products. Reassign products first.', err);
  }
});

// Admin Brands CRUD
app.post('/api/admin/brands', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(2).max(100),
      slug: z.string().min(2).max(100),
      description: z.string().max(400).optional().default(''),
      logoUrl: z.string().max(600).optional().default(''),
      active: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid brand data.' });
      return;
    }
    const id = parsed.data.id || `brand-${Date.now()}`;
    const [row] = await db
      .insert(brands)
      .values({ ...parsed.data, id })
      .onConflictDoUpdate({
        target: brands.id,
        set: {
          name: parsed.data.name,
          slug: parsed.data.slug,
          description: parsed.data.description,
          logoUrl: parsed.data.logoUrl,
          active: parsed.data.active,
        },
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'UPSERT_BRAND', 'brand', row.id, { name: row.name });
    res.json({ brand: row });
  } catch (err) {
    sendError(res, 500, 'Failed to save brand.', err);
  }
});

app.delete('/api/admin/brands/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    await db.delete(brands).where(eq(brands.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_BRAND', 'brand', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete brand.', err);
  }
});

// Admin Orders Management
app.patch('/api/admin/orders/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const schema = z.object({
      status: z
        .enum([
          'Pending',
          'Confirmed',
          'Processing',
          'Packed',
          'Shipped',
          'Out for Delivery',
          'Delivered',
          'Cancelled',
          'PAYMENT_PENDING',
          'PAYMENT_REVIEW',
          'CONFIRMED',
          'PROCESSING',
          'SHIPPED',
          'DELIVERED',
          'CANCELLED',
        ])
        .optional(),
      paymentStatus: z
        .enum([
          'Pending',
          'Paid',
          'Failed',
          'Refunded',
          'AWAITING_PAYMENT',
          'PENDING_VERIFICATION',
          'PAID',
          'PAYMENT_FAILED',
          'PAYMENT_REJECTED',
        ])
        .optional(),
      courier: z.string().max(120).optional(),
      trackingId: z.string().max(120).optional(),
      estimatedDelivery: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order update.' });
      return;
    }
    const [updated] = await db
      .update(orders)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    await db.insert(notifications).values({
      userId: updated.userId,
      title: `Order ${updated.id} updated: ${updated.status}`,
      message: updated.trackingId ? `Tracking ID: ${updated.trackingId} (${updated.courier || 'Courier'})` : `Current status is ${updated.status}.`,
      category: 'order',
    });
    await recordAudit(req.dbUser!.uid, 'UPDATE_ORDER', 'order', id, parsed.data);
    emitSyncEvent('orders', 'updated', id);
    res.json({ order: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update order.', err);
  }
});

app.delete('/api/admin/orders/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']).trim();
    if (!id) {
      res.status(400).json({ error: 'Order ID is required.' });
      return;
    }
    const existing = await db.select({ id: orders.id }).from(orders).where(eq(orders.id, id));
    if (existing.length === 0) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    await db.transaction(async (tx) => {
      await tx.execute(sql`DELETE FROM payment_audit_logs WHERE order_id = ${id}`);
      await tx.execute(sql`DELETE FROM upi_transactions WHERE order_id = ${id}`);
      await tx.delete(orderItems).where(eq(orderItems.orderId, id));
      await tx.delete(orders).where(eq(orders.id, id));
    });
    await recordAudit(req.dbUser!.uid, 'DELETE_ORDER', 'order', id);
    emitSyncEvent('orders', 'deleted', id);
    res.json({ ok: true, id });
  } catch (err) {
    sendError(res, 500, 'Failed to delete order.', err);
  }
});

// Shiprocket Real Dispatch Integration (Honest 503 when credentials are missing)
app.post('/api/admin/orders/:id/shiprocket', requireAdmin, async (req: AuthRequest, res) => {
  const email = process.env['SHIPROCKET_EMAIL'];
  const password = process.env['SHIPROCKET_PASSWORD'];
  if (!email || !password) {
    res.status(503).json({
      error: 'Shiprocket is pending configuration (SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD not set on the server).',
    });
    return;
  }
  try {
    const id = String(req.params['id']);
    const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!ord) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    const authRes = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const authData = (await authRes.json().catch(() => ({}))) as { token?: string; message?: string };
    if (!authRes.ok || !authData.token) {
      res.status(502).json({ error: authData.message || 'Shiprocket authentication failed.' });
      return;
    }
    const shipPayload = {
      order_id: ord.id,
      order_date: new Date(ord.createdAt).toISOString().slice(0, 16).replace('T', ' '),
      pickup_location: process.env['SHIPROCKET_PICKUP_LOCATION'] || 'Primary',
      billing_customer_name: ord.customerName,
      billing_last_name: '',
      billing_address: ord.addressJson.street,
      billing_city: ord.addressJson.city,
      billing_pincode: ord.addressJson.pincode,
      billing_state: ord.addressJson.state,
      billing_country: 'India',
      billing_email: ord.email,
      billing_phone: ord.mobile.replace(/\D/g, '').slice(-10),
      shipping_is_billing: true,
      order_items: items.map((i) => ({
        name: i.name,
        sku: i.sku || i.productId,
        units: i.quantity,
        selling_price: i.price,
      })),
      payment_method: ord.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
      sub_total: ord.total,
      length: 20,
      breadth: 15,
      height: 10,
      weight: 0.5,
    };
    const createRes = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authData.token}`,
      },
      body: JSON.stringify(shipPayload),
    });
    const createData = (await createRes.json().catch(() => ({}))) as {
      order_id?: number;
      shipment_id?: number;
      awb_code?: string;
      courier_name?: string;
      message?: string;
    };
    if (!createRes.ok || !createData.shipment_id) {
      res.status(502).json({ error: createData.message || 'Shiprocket rejected shipment creation.' });
      return;
    }
    const trackingId = createData.awb_code || `SR-${createData.shipment_id}`;
    const courier = createData.courier_name || 'Shiprocket';
    const [updated] = await db
      .update(orders)
      .set({ courier, trackingId, status: 'Processing', updatedAt: new Date() })
      .where(eq(orders.id, ord.id))
      .returning();
    await recordAudit(req.dbUser!.uid, 'SHIPROCKET_DISPATCH', 'order', ord.id, {
      shipmentId: createData.shipment_id,
      trackingId,
    });
    res.json({ ok: true, order: updated, shipmentId: createData.shipment_id, trackingId, courier });
  } catch (err) {
    sendError(res, 500, 'Shiprocket dispatch failed.', err);
  }
});

// Admin Coupons CRUD — permanently disabled
app.post('/api/admin/coupons', requireAdmin, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Coupon management has been disabled.' });
});

app.delete('/api/admin/coupons/:id', requireAdmin, (_req: AuthRequest, res) => {
  res.status(410).json({ error: 'Coupon management has been disabled.' });
});

// Admin Banners CRUD
app.post('/api/admin/banners', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      title: z.string().min(2).max(160),
      subtitle: z.string().max(400).optional().default(''),
      ctaLabel: z.string().max(60).optional().default('Shop Now'),
      targetCategory: z.string().max(80).optional().default('all'),
      placement: z.string().max(60).optional().default('Offer Split'),
      image: z.string().max(600).optional().default(''),
      sortOrder: z.number().int().optional().default(0),
      active: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid banner payload.' });
      return;
    }
    const id = parsed.data.id || `ban-${Date.now()}`;
    const [row] = await db
      .insert(banners)
      .values({ ...parsed.data, id })
      .onConflictDoUpdate({
        target: banners.id,
        set: {
          title: parsed.data.title,
          subtitle: parsed.data.subtitle,
          ctaLabel: parsed.data.ctaLabel,
          targetCategory: parsed.data.targetCategory,
          placement: parsed.data.placement,
          image: parsed.data.image,
          sortOrder: parsed.data.sortOrder,
          active: parsed.data.active,
        },
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'UPSERT_BANNER', 'banner', row.id, { title: row.title });
    res.json({ banner: row });
  } catch (err) {
    sendError(res, 500, 'Failed to save banner.', err);
  }
});

app.delete('/api/admin/banners/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    await db.delete(banners).where(eq(banners.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_BANNER', 'banner', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete banner.', err);
  }
});

// Admin Internal Suppliers CRUD
app.post('/api/admin/suppliers', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(2).max(160),
      contactName: z.string().max(120).optional().default(''),
      phone: z.string().max(30).optional().default(''),
      email: z.string().max(150).optional().default(''),
      websiteUrl: z.string().max(300).optional().default(''),
      city: z.string().max(80).optional().default(''),
      notes: z.string().max(600).optional().default(''),
      leadTimeDays: z.number().int().min(1).max(60).optional().default(5),
      status: z.enum(['Active', 'Pending Review', 'Paused']).optional().default('Active'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid supplier payload.' });
      return;
    }
    const id = parsed.data.id || `sup-${Date.now()}`;
    const [row] = await db
      .insert(suppliers)
      .values({ ...parsed.data, id })
      .onConflictDoUpdate({
        target: suppliers.id,
        set: {
          name: parsed.data.name,
          contactName: parsed.data.contactName,
          phone: parsed.data.phone,
          email: parsed.data.email,
          websiteUrl: parsed.data.websiteUrl,
          city: parsed.data.city,
          notes: parsed.data.notes,
          leadTimeDays: parsed.data.leadTimeDays,
          status: parsed.data.status,
        },
      })
      .returning();
    await recordAudit(req.dbUser!.uid, 'UPSERT_SUPPLIER', 'supplier', row.id, { name: row.name });
    res.json({ supplier: row });
  } catch (err) {
    sendError(res, 500, 'Failed to save supplier.', err);
  }
});

app.delete('/api/admin/suppliers/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    await db.delete(suppliers).where(eq(suppliers.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_SUPPLIER', 'supplier', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete supplier.', err);
  }
});

// Admin Customers, Reviews, Q&A, Complaints, Support
app.patch('/api/admin/customers/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    if (existing.role === 'super_admin' || existing.role === 'admin') {
      res.status(400).json({ error: 'Super Admin account cannot be suspended.' });
      return;
    }
    const status = req.body?.status === 'Suspended' ? 'Suspended' : 'Active';
    const [updated] = await db.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    await recordAudit(req.dbUser!.uid, 'UPDATE_CUSTOMER_STATUS', 'user', String(id), { status });
    res.json({ customer: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update customer.', err);
  }
});

app.patch('/api/admin/reviews/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const status = req.body?.status === 'Hidden' ? 'Hidden' : 'Approved';
    const adminReply = typeof req.body?.adminReply === 'string' ? req.body.adminReply.slice(0, 600) : undefined;
    const [updated] = await db
      .update(reviews)
      .set({ status, ...(adminReply !== undefined ? { adminReply } : {}) })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    await recordAudit(req.dbUser!.uid, 'MODERATE_REVIEW', 'review', String(id), { status });
    res.json({ review: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to moderate review.', err);
  }
});

app.delete('/api/admin/reviews/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db.delete(reviews).where(eq(reviews.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_REVIEW', 'review', String(id));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete review.', err);
  }
});

app.patch('/api/admin/questions/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const answer = String(req.body?.answer || '').trim().slice(0, 1000);
    if (!answer) {
      res.status(400).json({ error: 'Answer text required.' });
      return;
    }
    const [updated] = await db
      .update(productQuestions)
      .set({ answer, answeredBy: req.dbUser!.name || 'VYRAAN Admin' })
      .where(eq(productQuestions.id, id))
      .returning();
    await recordAudit(req.dbUser!.uid, 'ANSWER_QUESTION', 'question', String(id));
    res.json({ question: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to answer question.', err);
  }
});

app.patch('/api/admin/complaints/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const status = String(req.body?.status || 'Under Review');
    const refundAmount = Math.max(0, Math.floor(Number(req.body?.refundAmount || 0)));
    const [updated] = await db
      .update(complaints)
      .set({ status, refundAmount, updatedAt: new Date() })
      .where(eq(complaints.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }
    await db.insert(notifications).values({
      userId: updated.userId,
      title: `Complaint ${updated.id}: ${status}`,
      message: refundAmount > 0 ? `Refund approved: ₹${refundAmount}.` : `Status updated to ${status}.`,
      category: 'order',
    });
    await recordAudit(req.dbUser!.uid, 'UPDATE_COMPLAINT', 'complaint', id, { status, refundAmount });
    res.json({ complaint: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update complaint.', err);
  }
});

app.delete('/api/admin/complaints/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']).trim();
    await db.delete(complaints).where(eq(complaints.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_COMPLAINT', 'complaint', id);
    emitSyncEvent('all', 'deleted', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete complaint.', err);
  }
});

app.patch('/api/admin/support/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']);
    const status = String(req.body?.status || 'In Progress');
    const adminReply = String(req.body?.adminReply || '').slice(0, 1000);
    const [updated] = await db
      .update(supportTickets)
      .set({ status, adminReply, updatedAt: new Date() })
      .where(eq(supportTickets.id, id))
      .returning();
    await recordAudit(req.dbUser!.uid, 'UPDATE_TICKET', 'support', id, { status });
    res.json({ ticket: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update support ticket.', err);
  }
});

app.delete('/api/admin/support/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = String(req.params['id']).trim();
    await db.delete(supportTickets).where(eq(supportTickets.id, id));
    await recordAudit(req.dbUser!.uid, 'DELETE_TICKET', 'support', id);
    emitSyncEvent('all', 'deleted', id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to delete support ticket.', err);
  }
});

// Admin Settings, Broadcasts, Audit Logs & Analytics
app.put('/api/admin/settings/:key', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const key = String(req.params['key']);
    if (key === 'rewards_config') {
      res.status(410).json({ error: 'Reward points configuration has been disabled.' });
      return;
    }
    if (!['brand', 'homepage', 'website'].includes(key)) {
      res.status(400).json({ error: 'Invalid settings key.' });
      return;
    }
    const existing = await getSetting(key, {});
    const incoming = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...existing, ...incoming };
    if (key === 'website') {
      if ('dashboardDisplayZero' in incoming) {
        merged.dashboardDisplayZero = Boolean(incoming.dashboardDisplayZero);
      }
      if ('dashboardReportingStartAt' in incoming) {
        const rawStart = incoming.dashboardReportingStartAt;
        if (rawStart === null || rawStart === '') {
          merged.dashboardReportingStartAt = null;
        } else {
          const dt = new Date(String(rawStart));
          if (Number.isNaN(dt.getTime())) {
            res.status(400).json({ error: 'Invalid reporting start date.' });
            return;
          }
          merged.dashboardReportingStartAt = dt.toISOString();
        }
      }
    }
    await db
      .insert(siteSettings)
      .values({ key, value: merged, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value: merged, updatedAt: new Date() },
      });
    await recordAudit(req.dbUser!.uid, 'UPDATE_SETTINGS', 'settings', key);
    emitSyncEvent('settings', 'updated', key);
    res.json({ key, value: merged });
  } catch (err) {
    sendError(res, 500, 'Failed to update settings.', err);
  }
});

app.post('/api/admin/notifications/broadcast', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const message = String(req.body?.message || '').trim().slice(0, 500);
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }
    const [created] = await db
      .insert(notifications)
      .values({ userId: null, title, message, category: 'offer' })
      .returning();
    await recordAudit(req.dbUser!.uid, 'BROADCAST_NOTIFICATION', 'notification', String(created.id), { title });
    res.status(201).json({ notification: created });
  } catch (err) {
    sendError(res, 500, 'Failed to broadcast notification.', err);
  }
});

app.post('/api/admin/notifications/clear', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await db.delete(notifications);
    await recordAudit(req.dbUser!.uid, 'CLEAR_NOTIFICATIONS', 'notification', 'all');
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to clear notifications.', err);
  }
});

// Super Admin confirmation-gated Clean Slate tool (preserves users, real UPI settings, brand & website settings)
app.post('/api/admin/clean-slate', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      confirm: z.enum(['RESET', 'RESET ALL']),
      orders: z.boolean().optional().default(true),
      banners: z.boolean().optional().default(true),
      suppliers: z.boolean().optional().default(true),
      coupons: z.boolean().optional().default(true),
      support: z.boolean().optional().default(true),
      notificationsAndLogs: z.boolean().optional().default(true),
      imports: z.boolean().optional().default(true),
      catalog: z.boolean().optional().default(false),
      auditLogs: z.boolean().optional().default(false),
      resetDashboardFilters: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Type RESET to confirm clean slate operation.' });
      return;
    }
    const opts = parsed.data;
    const summary: Record<string, boolean> = {};
    await db.transaction(async (tx) => {
      if (opts.orders) {
        await tx.execute(sql`DELETE FROM payment_audit_logs`);
        await tx.execute(sql`DELETE FROM upi_transactions`);
        await tx.execute(sql`DELETE FROM complaints WHERE order_id IS NOT NULL`);
        await tx.delete(orderItems);
        await tx.delete(orders);
        await tx.execute(sql`DELETE FROM reward_transactions`);
        summary.orders = true;
      }
      if (opts.banners) {
        await tx.delete(banners);
        summary.banners = true;
      }
      if (opts.suppliers) {
        await tx.delete(suppliers);
        summary.suppliers = true;
      }
      if (opts.coupons) {
        await tx.execute(sql`DELETE FROM coupons`);
        summary.coupons = true;
      }
      if (opts.support) {
        await tx.delete(complaints);
        await tx.delete(supportTickets);
        summary.support = true;
      }
      if (opts.notificationsAndLogs) {
        await tx.delete(notifications);
        await tx.delete(searchLogs);
        await tx.delete(siteSettings).where(eq(siteSettings.key, 'product_stats_v1'));
        summary.notificationsAndLogs = true;
      }
      if (opts.imports) {
        await tx.execute(sql`DELETE FROM product_import_errors`);
        await tx.execute(sql`DELETE FROM product_import_history`);
        await tx.execute(sql`DELETE FROM product_import_images`);
        await tx.execute(sql`DELETE FROM product_import_approvals`);
        await tx.execute(sql`DELETE FROM imported_product_data`);
        await tx.execute(sql`DELETE FROM product_imports`);
        summary.imports = true;
      }
      if (opts.catalog) {
        await tx.execute(sql`UPDATE order_items SET product_id = NULL WHERE product_id IS NOT NULL`);
        await tx.execute(sql`UPDATE product_imports SET published_product_id = NULL WHERE published_product_id IS NOT NULL`);
        await tx.execute(sql`DELETE FROM product_import_approvals WHERE product_id IS NOT NULL`);
        await tx.execute(sql`DELETE FROM product_categories`);
        await tx.execute(sql`DELETE FROM product_images`);
        await tx.execute(sql`DELETE FROM product_specifications`);
        await tx.execute(sql`DELETE FROM product_variants`);
        await tx.delete(productQuestions);
        await tx.delete(reviews);
        await tx.delete(stockMovements);
        await tx.execute(sql`DELETE FROM inventory`);
        await tx.delete(cartItems);
        await tx.delete(wishlistItems);
        await tx.delete(products);
        await tx.delete(categories);
        await tx.delete(brands);
        summary.catalog = true;
      }
      if (opts.auditLogs) {
        await tx.delete(auditLogs);
        summary.auditLogs = true;
      }
      if (opts.resetDashboardFilters) {
        const [wsRow] = await tx
          .select()
          .from(siteSettings)
          .where(eq(siteSettings.key, 'website'))
          .limit(1);
        const existingWs = (wsRow?.value && typeof wsRow.value === 'object' ? wsRow.value : {}) as Record<string, unknown>;
        const nextWs = {
          ...existingWs,
          dashboardDisplayZero: false,
          dashboardReportingStartAt: null,
        };
        await tx
          .insert(siteSettings)
          .values({ key: 'website', value: nextWs, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { value: nextWs, updatedAt: new Date() },
          });
        summary.resetDashboardFilters = true;
      }
    });
    await recordAudit(req.dbUser!.uid, 'CLEAN_SLATE_RESET', 'system', 'clean-slate', summary);
    emitSyncEvent('all', 'reset', 'clean-slate');
    res.json({ ok: true, cleared: summary });
  } catch (err) {
    sendError(res, 500, 'Clean slate reset failed.', err);
  }
});

app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    res.json({ logs: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load audit logs.', err);
  }
});

app.get('/api/admin/analytics', requireAdmin, async (_req, res) => {
  try {
    const [allOrders, allUsers, allSearches, allComplaints, allProds, websiteCfg] = await Promise.all([
      db.select().from(orders),
      db.select({ id: users.id }).from(users),
      db
        .select({
          query: searchLogs.query,
          searches: sql<number>`count(*)::int`,
          avgResults: sql<number>`coalesce(round(avg(${searchLogs.resultsCount})), 0)::int`,
        })
        .from(searchLogs)
        .groupBy(searchLogs.query)
        .orderBy(sql`count(*) desc`)
        .limit(15),
      db.select().from(complaints),
      db.select().from(products),
      getSetting('website', DEFAULT_WEBSITE),
    ]);

    const displayZeroActive = Boolean(websiteCfg?.dashboardDisplayZero);
    const rawStart = websiteCfg?.dashboardReportingStartAt ? String(websiteCfg.dashboardReportingStartAt) : null;
    const startMs = rawStart ? Date.parse(rawStart) : NaN;
    const hasValidStart = Number.isFinite(startMs);
    const reportingStartAt = hasValidStart ? new Date(startMs).toISOString() : null;

    const histNonCancelled = allOrders.filter((o) => o.status !== 'Cancelled');
    const historical = {
      revenue: histNonCancelled.reduce((s, o) => s + o.total, 0),
      platformFees: histNonCancelled.reduce((s, o) => s + o.platformFee, 0),
      refundsTotal: allComplaints.filter((c) => c.status === 'Refunded').reduce((s, c) => s + c.refundAmount, 0),
      totalOrders: allOrders.length,
      totalCustomers: allUsers.length,
    };

    const scopedOrders = hasValidStart
      ? allOrders.filter((o) => new Date(o.createdAt).getTime() >= startMs)
      : allOrders;
    const scopedComplaints = hasValidStart
      ? allComplaints.filter((c) => new Date(c.createdAt).getTime() >= startMs)
      : allComplaints;

    const nonCancelled = scopedOrders.filter((o) => o.status !== 'Cancelled');
    const calcRevenue = nonCancelled.reduce((s, o) => s + o.total, 0);
    const calcFees = nonCancelled.reduce((s, o) => s + o.platformFee, 0);
    const calcRefunds = scopedComplaints
      .filter((c) => c.status === 'Refunded')
      .reduce((s, c) => s + c.refundAmount, 0);
    const calcAov = nonCancelled.length ? Math.round(calcRevenue / nonCancelled.length) : 0;

    res.json({
      revenue: displayZeroActive ? 0 : calcRevenue,
      platformFees: displayZeroActive ? 0 : calcFees,
      refundsTotal: displayZeroActive ? 0 : calcRefunds,
      avgOrderValue: displayZeroActive ? 0 : calcAov,
      totalOrders: displayZeroActive ? 0 : scopedOrders.length,
      cancelledOrders: displayZeroActive ? 0 : scopedOrders.length - nonCancelled.length,
      totalCustomers: displayZeroActive ? 0 : allUsers.length,
      lowStockCount: allProds.filter((p) => p.stock <= 10).length,
      topSearches: allSearches,
      zeroResultSearches: allSearches.filter((s) => s.avgResults === 0),
      displayZeroActive,
      reportingStartAt,
      historical,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to compute analytics.', err);
  }
});

app.get('/api/admin/export/orders.csv', requireAdmin, async (_req, res) => {
  try {
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const header = ['Order ID', 'Date', 'Customer', 'Email', 'Mobile', 'City', 'Subtotal', 'Discount', 'Shipping', 'Platform Fee', 'Total', 'Payment', 'Status'];
    const lines = [
      header.map(csvCell).join(','),
      ...rows.map((o) =>
        [
          o.id,
          new Date(o.createdAt).toISOString().slice(0, 10),
          o.customerName,
          o.email,
          o.mobile,
          o.addressJson.city,
          o.subtotal,
          o.discount,
          o.shipping,
          o.platformFee,
          o.total,
          o.paymentMethod,
          o.status,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vyraan-orders.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    sendError(res, 500, 'Failed to export CSV.', err);
  }
});

// Public immutable media serving, real product analytics tracker, Direct UPI & Protected Admin APIs
app.use('/api/payments/upi', directUpiPublicRouter);
app.use('/api/admin/upi', directUpiAdminRouter);
app.use('/api/ai', aiShopperRouter);
app.use('/api/ai', vyraanCustomerAiRouter);
app.use('/api/admin/ai', vyraanAdminAiRouter);
app.use(mediaRouter);
app.use(publicProductStatsRouter);
app.use('/api/admin/media', adminMediaRouter);
app.use('/api/admin/catalog', adminCatalogRouter);
app.use('/api/admin/import', importerAdminRouter);

// Unknown /api route handler
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  recordServerErrorForAi('Unhandled server error', 500, err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

async function startServer() {
  // Idempotently seed Smart Product Importer adapter registry & Direct UPI tables
  ensureImportSourcesSeeded().catch((err) => {
    console.warn('Could not seed import source registry on boot:', err instanceof Error ? err.message : err);
  });
  ensureDirectUpiTables().catch((err) => {
    console.warn('Could not initialize Direct UPI tables on boot:', err instanceof Error ? err.message : err);
  });
  ensureVyraanAiTables().catch((err) => {
    console.warn('Could not initialize VYRAAN Ask AI tables on boot:', err instanceof Error ? err.message : err);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VYRAAN server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
