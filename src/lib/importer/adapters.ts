import * as cheerio from 'cheerio';
import { isSafePublicUrl, safeFetch, sanitizeMultilineText, sanitizeText } from './security.ts';
import type {
  ExtractedImageCandidate,
  ExtractedProductPayload,
  ExtractedSpec,
  ExtractedVariant,
  ExtractedVideoCandidate,
  SourceAdapterInfo,
} from './types.ts';

export const DEFAULT_IMPORT_SOURCES: SourceAdapterInfo[] = [
  {
    id: 'shopify_public',
    name: 'Shopify Storefronts',
    domains: ['myshopify.com', '*.shopify.com'],
    adapterType: 'shopify_json',
    priority: 10,
    supportStatus: 'active',
    extractionMethod: 'Public Shopify /products/<handle>.json + JSON-LD + Open Graph fallback',
    notes: 'Extracts full identity, complete gallery images, alt text, variants, SKUs, tags, and vendor on publicly accessible Shopify stores.',
    requiresEnvKeys: [],
    enabled: true,
  },
  {
    id: 'woocommerce_public',
    name: 'WooCommerce Stores',
    domains: ['wp-json/wc/store'],
    adapterType: 'woocommerce_json',
    priority: 15,
    supportStatus: 'active',
    extractionMethod: 'Public WooCommerce Store API + JSON-LD + HTML metadata',
    notes: 'Works on publicly accessible WooCommerce product pages that leave the Store API or Schema.org markup open.',
    requiresEnvKeys: [],
    enabled: true,
  },
  {
    id: 'generic_structured',
    name: 'Brand & Supplier Product Pages',
    domains: ['*'],
    adapterType: 'structured_html',
    priority: 30,
    supportStatus: 'active',
    extractionMethod: 'JSON-LD Product Schema → Schema.org → Open Graph → Permitted HTML',
    notes: 'Supports publicly accessible brand, D2C, and supplier websites that expose standard product markup without bot walls.',
    requiresEnvKeys: [],
    enabled: true,
  },
  {
    id: 'amazon_in',
    name: 'Amazon India / Global',
    domains: ['amazon.in', 'amazon.com', 'amzn.in', 'amzn.to'],
    adapterType: 'marketplace_api',
    priority: 5,
    supportStatus: 'requires_api',
    extractionMethod: 'Amazon PA-API 5.0 (recommended) or open public metadata only',
    notes: 'Amazon actively blocks automated scraping with CAPTCHAs. Configure AMAZON_PAAPI_ACCESS_KEY, AMAZON_PAAPI_SECRET_KEY, and AMAZON_PAAPI_PARTNER_TAG for authorized API imports, or upload supplier data manually.',
    requiresEnvKeys: ['AMAZON_PAAPI_ACCESS_KEY', 'AMAZON_PAAPI_SECRET_KEY', 'AMAZON_PAAPI_PARTNER_TAG'],
    enabled: true,
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    domains: ['flipkart.com', 'dl.flipkart.com'],
    adapterType: 'marketplace_api',
    priority: 5,
    supportStatus: 'limited',
    extractionMethod: 'Open public structured data only (no anti-bot bypass)',
    notes: 'Flipkart restricts automated access on many product pages. No authorized public API is configured; blocked pages are reported honestly with a manual fallback.',
    requiresEnvKeys: [],
    enabled: true,
  },
  {
    id: 'myntra',
    name: 'Myntra',
    domains: ['myntra.com'],
    adapterType: 'marketplace_api',
    priority: 5,
    supportStatus: 'limited',
    extractionMethod: 'Open public structured data only (no anti-bot bypass)',
    notes: 'Myntra uses JavaScript rendering and access controls. Only permitted public metadata returned in HTML is extracted; no bot-bypassing is used.',
    requiresEnvKeys: [],
    enabled: true,
  },
  {
    id: 'meesho',
    name: 'Meesho',
    domains: ['meesho.com'],
    adapterType: 'marketplace_api',
    priority: 5,
    supportStatus: 'limited',
    extractionMethod: 'Open public structured data only (no anti-bot bypass)',
    notes: 'Meesho restricts automated crawlers via CDN/bot protection. Blocked responses are reported honestly so Admin can enter/upload authorized supplier details.',
    requiresEnvKeys: [],
    enabled: true,
  },
];

export function matchSourceAdapter(urlStr: string): SourceAdapterInfo {
  let host = '';
  try {
    host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'generic_structured')!;
  }
  if (host.endsWith('amazon.in') || host.endsWith('amazon.com') || host === 'amzn.in' || host === 'amzn.to') {
    return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'amazon_in')!;
  }
  if (host.endsWith('flipkart.com')) return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'flipkart')!;
  if (host.endsWith('myntra.com')) return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'myntra')!;
  if (host.endsWith('meesho.com')) return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'meesho')!;
  if (host.endsWith('myshopify.com')) return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'shopify_public')!;
  return DEFAULT_IMPORT_SOURCES.find((s) => s.id === 'generic_structured')!;
}

function emptyPayload(): ExtractedProductPayload {
  return {
    title: '',
    brand: '',
    model: '',
    sku: '',
    barcode: '',
    shortDescription: '',
    fullDescription: '',
    highlights: [],
    keyFeatures: [],
    specifications: [],
    categoryHint: '',
    tags: [],
    keywords: [],
    sourceMrp: null,
    sourcePrice: null,
    sourceDiscount: '',
    sourceCurrency: '',
    variants: [],
    images: [],
    videos: [],
    manufacturer: '',
    countryOfOrigin: '',
    material: '',
    careInstructions: '',
    warrantyInfo: '',
    packageContents: '',
    dimensions: '',
    weight: '',
    shippingInfo: '',
    extractionMethod: 'html_semantic',
    noImageIndex: false,
    warnings: [],
    rawMeta: {},
  };
}

function parsePriceNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₹$€£,\s]/g, '').replace(/[^0-9.]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (Number.isFinite(n) && n > 0) return Math.round(n * 100) / 100;
  }
  return null;
}

function stripHtmlTags(html: string): string {
  if (!html) return '';
  const $ = cheerio.load(`<div>${html}</div>`);
  $('script, style, noscript').remove();
  return sanitizeMultilineText($('div').text(), 6000);
}

function resolveAbsoluteUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('javascript:')) {
    return null;
  }
  try {
    const abs = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed, baseUrl).toString();
    if (!isSafePublicUrl(abs)) return null;
    // Skip SVGs and tiny tracking/icon filenames
    const lower = abs.toLowerCase();
    if (lower.includes('.svg') || lower.includes('pixel') || lower.includes('spacer') || lower.includes('1x1')) {
      return null;
    }
    return abs;
  } catch {
    return null;
  }
}

function pickBestFromSrcset(srcset: string | undefined): string | undefined {
  if (!srcset) return undefined;
  const parts = srcset
    .split(',')
    .map((p) => p.trim().split(/\s+/))
    .filter((p) => p[0]);
  if (parts.length === 0) return undefined;
  parts.sort((a, b) => {
    const aw = parseInt((a[1] || '0').replace(/[^0-9]/g, ''), 10) || 0;
    const bw = parseInt((b[1] || '0').replace(/[^0-9]/g, ''), 10) || 0;
    return bw - aw;
  });
  return parts[0][0];
}

function detectBotBlock(status: number, headers: Headers, html: string): string | null {
  const cfMitigated = headers.get('cf-mitigated');
  if (cfMitigated) return 'Cloudflare bot challenge blocked automated access.';
  if (status === 401) return 'Source requires sign-in/authentication (HTTP 401).';
  if (status === 403) return 'Source denied automated access (HTTP 403 Forbidden / access control).';
  if (status === 429) return 'Source rate-limited requests (HTTP 429 Too Many Requests).';
  if (status === 503 && /captcha|cloudflare|attention required|checking your browser/i.test(html)) {
    return 'Source returned an anti-bot challenge page (HTTP 503).';
  }
  const sample = html.slice(0, 20000).toLowerCase();
  if (
    sample.includes('validatecaptcha') ||
    sample.includes('enter the characters you see below') ||
    sample.includes('robot check') ||
    sample.includes('sorry, we just need to make sure you\'re not a robot') ||
    sample.includes('px-captcha') ||
    sample.includes('g-recaptcha') && sample.includes('verify you are human') ||
    sample.includes('access to this page has been denied') ||
    (sample.includes('checking your browser before accessing') && sample.includes('cloudflare'))
  ) {
    return 'Source returned a CAPTCHA or bot-verification page. Automated bypassing is disabled.';
  }
  return null;
}

function dedupeStrings(items: string[], max = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = sanitizeText(raw, 400);
    if (clean.length < 3) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function dedupeSpecs(items: ExtractedSpec[], max = 40): ExtractedSpec[] {
  const seen = new Set<string>();
  const out: ExtractedSpec[] = [];
  for (const s of items) {
    const label = sanitizeText(s.label, 120).replace(/:$/, '');
    const value = sanitizeText(s.value, 400);
    if (!label || !value || label.length > 80) continue;
    const key = `${label.toLowerCase()}::${value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ group: s.group || 'General', label, value });
    if (out.length >= max) break;
  }
  return out;
}

function applyAttributeFromSpec(payload: ExtractedProductPayload, label: string, value: string) {
  const l = label.toLowerCase();
  if (!payload.countryOfOrigin && (l.includes('country of origin') || l.includes('origin'))) {
    payload.countryOfOrigin = value;
  }
  if (!payload.manufacturer && (l.includes('manufacturer') || l.includes('packer') || l.includes('importer'))) {
    payload.manufacturer = value;
  }
  if (!payload.material && (l === 'material' || l.includes('fabric') || l.includes('composition'))) {
    payload.material = value;
  }
  if (!payload.careInstructions && (l.includes('care') || l.includes('wash'))) {
    payload.careInstructions = value;
  }
  if (!payload.warrantyInfo && l.includes('warranty')) {
    payload.warrantyInfo = value;
  }
  if (!payload.packageContents && (l.includes('package contents') || l.includes('in the box') || l.includes('box contents'))) {
    payload.packageContents = value;
  }
  if (!payload.dimensions && (l.includes('dimension') || l.includes('product size'))) {
    payload.dimensions = value;
  }
  if (!payload.weight && (l.includes('weight') || l.includes('net qty'))) {
    payload.weight = value;
  }
  if (!payload.model && (l.includes('model number') || l === 'model')) {
    payload.model = value;
  }
  if (!payload.shippingInfo && (l.includes('shipping') || l.includes('delivery'))) {
    payload.shippingInfo = value;
  }
}

async function tryShopifyJson(pageUrl: string): Promise<ExtractedProductPayload | null> {
  const parsed = new URL(pageUrl);
  const match = parsed.pathname.match(/\/products\/([^/?#]+)/i);
  if (!match) return null;
  const handle = match[1].replace(/\.json$/i, '');
  const jsonUrl = `${parsed.origin}/products/${handle}.json`;

  try {
    const res = await safeFetch(jsonUrl, {
      timeoutMs: 9000,
      maxBytes: 2 * 1024 * 1024,
      accept: 'application/json',
    });
    if (res.status !== 200 || !res.contentType.includes('json')) return null;
    const raw = JSON.parse(res.buffer.toString('utf-8')) as {
      product?: {
        title?: string;
        vendor?: string;
        product_type?: string;
        body_html?: string;
        tags?: string | string[];
        handle?: string;
        images?: { id?: number; src?: string; alt?: string; position?: number; variant_ids?: number[] }[];
        options?: { name?: string; position?: number; values?: string[] }[];
        variants?: {
          id?: number;
          title?: string;
          sku?: string;
          barcode?: string;
          price?: string;
          compare_at_price?: string;
          option1?: string;
          option2?: string;
          option3?: string;
          grams?: number;
          weight?: number;
          weight_unit?: string;
          image_id?: number;
        }[];
      };
    };
    const p = raw.product;
    if (!p || !p.title) return null;

    const payload = emptyPayload();
    payload.extractionMethod = 'shopify_json';
    payload.title = sanitizeText(p.title, 200);
    payload.brand = sanitizeText(p.vendor || '', 120);
    payload.categoryHint = sanitizeText(p.product_type || '', 120);
    payload.fullDescription = stripHtmlTags(p.body_html || '');
    payload.shortDescription =
      payload.fullDescription.length > 220
        ? `${payload.fullDescription.slice(0, 217).trim()}...`
        : payload.fullDescription;

    if (typeof p.tags === 'string') {
      payload.tags = dedupeStrings(p.tags.split(','), 20);
    } else if (Array.isArray(p.tags)) {
      payload.tags = dedupeStrings(p.tags.map(String), 20);
    }

    const firstVar = p.variants?.[0];
    if (firstVar) {
      payload.sku = sanitizeText(firstVar.sku || '', 80);
      payload.barcode = sanitizeText(firstVar.barcode || '', 80);
      payload.sourcePrice = parsePriceNumber(firstVar.price);
      payload.sourceMrp = parsePriceNumber(firstVar.compare_at_price);
      if (firstVar.weight && firstVar.weight > 0) {
        payload.weight = `${firstVar.weight} ${firstVar.weight_unit || 'g'}`;
      } else if (firstVar.grams && firstVar.grams > 0) {
        payload.weight = `${firstVar.grams} g`;
      }
      if (payload.sourceMrp && payload.sourcePrice && payload.sourceMrp > payload.sourcePrice) {
        const pct = Math.round(((payload.sourceMrp - payload.sourcePrice) / payload.sourceMrp) * 100);
        payload.sourceDiscount = `${pct}% off`;
      }
    }
    payload.sourceCurrency = parsed.hostname.endsWith('.in') ? 'INR' : 'USD';

    const imageById = new Map<number, string>();
    const sortedImgs = [...(p.images || [])].sort((a, b) => (a.position || 0) - (b.position || 0));
    sortedImgs.forEach((img, idx) => {
      const abs = resolveAbsoluteUrl(img.src, parsed.origin);
      if (!abs) return;
      if (img.id) imageById.set(img.id, abs);
      payload.images.push({
        sourceUrl: abs,
        altText: sanitizeText(img.alt || payload.title, 250),
        imageType: idx === 0 ? 'main' : 'gallery',
        priority: idx === 0 ? 100 : 80 - idx,
      });
    });

    const optNames = (p.options || []).map((o) => (o.name || '').toLowerCase());
    for (const v of p.variants || []) {
      const vals = [v.option1, v.option2, v.option3];
      let color = '';
      let size = '';
      let material = '';
      optNames.forEach((name, idx) => {
        const val = sanitizeText(vals[idx] || '', 60);
        if (!val || val.toLowerCase() === 'default title') return;
        if (name.includes('color') || name.includes('colour')) color = val;
        else if (name.includes('size')) size = val;
        else if (name.includes('material')) material = val;
      });
      const vImg = v.image_id ? imageById.get(v.image_id) : undefined;
      const label = sanitizeText(v.title && v.title !== 'Default Title' ? v.title : [color, size, material].filter(Boolean).join(' / ') || 'Standard', 100);
      payload.variants.push({
        label,
        sku: sanitizeText(v.sku || '', 80),
        color,
        size,
        material,
        weight: v.weight ? `${v.weight} ${v.weight_unit || 'g'}` : v.grams ? `${v.grams} g` : undefined,
        imageUrl: vImg,
        sourcePrice: parsePriceNumber(v.price),
      });
      if (material && !payload.material) payload.material = material;
    }

    // Extract bullet highlights from HTML description
    if (p.body_html) {
      const $desc = cheerio.load(p.body_html);
      const bullets: string[] = [];
      $desc('li').each((_i, el) => {
        const txt = sanitizeText($desc(el).text(), 260);
        if (txt.length >= 6) bullets.push(txt);
      });
      payload.highlights = dedupeStrings(bullets, 10);
      $desc('tr').each((_i, el) => {
        const cells = $desc(el).find('th, td');
        if (cells.length >= 2) {
          const label = sanitizeText($desc(cells[0]).text(), 80);
          const value = sanitizeText($desc(cells[1]).text(), 300);
          if (label && value) {
            payload.specifications.push({ label, value });
            applyAttributeFromSpec(payload, label, value);
          }
        }
      });
      payload.specifications = dedupeSpecs(payload.specifications);
    }

    payload.rawMeta = { adapter: 'shopify_json', jsonUrl, variantCount: payload.variants.length };
    return payload;
  } catch {
    return null;
  }
}

async function tryWooCommerceJson(pageUrl: string): Promise<ExtractedProductPayload | null> {
  const parsed = new URL(pageUrl);
  const segs = parsed.pathname.split('/').filter(Boolean);
  const slug = segs[segs.length - 1];
  if (!slug || !parsed.pathname.toLowerCase().includes('/product/')) return null;

  try {
    const apiUrl = `${parsed.origin}/wp-json/wc/store/v1/products?slug=${encodeURIComponent(slug)}`;
    const res = await safeFetch(apiUrl, {
      timeoutMs: 8000,
      maxBytes: 1.5 * 1024 * 1024,
      accept: 'application/json',
    });
    if (res.status !== 200 || !res.contentType.includes('json')) return null;
    const arr = JSON.parse(res.buffer.toString('utf-8')) as Array<{
      name?: string;
      sku?: string;
      short_description?: string;
      description?: string;
      prices?: { price?: string; regular_price?: string; currency_code?: string; currency_minor_unit?: number };
      images?: { src?: string; alt?: string }[];
      categories?: { name?: string }[];
      tags?: { name?: string }[];
      brands?: { name?: string }[];
      attributes?: { name?: string; terms?: { name?: string }[] }[];
    }>;
    if (!Array.isArray(arr) || !arr[0]?.name) return null;
    const p = arr[0];

    const payload = emptyPayload();
    payload.extractionMethod = 'woocommerce_json';
    payload.title = sanitizeText(p.name, 200);
    payload.sku = sanitizeText(p.sku || '', 80);
    payload.brand = sanitizeText(p.brands?.[0]?.name || '', 120);
    payload.categoryHint = (p.categories || []).map((c) => c.name).filter(Boolean).join(' > ');
    payload.shortDescription = stripHtmlTags(p.short_description || '');
    payload.fullDescription = stripHtmlTags(p.description || '') || payload.shortDescription;
    payload.tags = dedupeStrings((p.tags || []).map((t) => t.name || ''), 15);

    if (p.prices) {
      const divisor = Math.pow(10, p.prices.currency_minor_unit ?? 2);
      const sp = Number(p.prices.price || 0) / divisor;
      const rp = Number(p.prices.regular_price || 0) / divisor;
      payload.sourcePrice = sp > 0 ? Math.round(sp * 100) / 100 : null;
      payload.sourceMrp = rp > 0 ? Math.round(rp * 100) / 100 : null;
      payload.sourceCurrency = p.prices.currency_code || '';
      if (payload.sourceMrp && payload.sourcePrice && payload.sourceMrp > payload.sourcePrice) {
        payload.sourceDiscount = `${Math.round(((payload.sourceMrp - payload.sourcePrice) / payload.sourceMrp) * 100)}% off`;
      }
    }

    (p.images || []).forEach((img, idx) => {
      const abs = resolveAbsoluteUrl(img.src, parsed.origin);
      if (abs) {
        payload.images.push({
          sourceUrl: abs,
          altText: sanitizeText(img.alt || payload.title, 250),
          imageType: idx === 0 ? 'main' : 'gallery',
          priority: idx === 0 ? 100 : 80 - idx,
        });
      }
    });

    (p.attributes || []).forEach((attr) => {
      const val = (attr.terms || []).map((t) => t.name).filter(Boolean).join(', ');
      if (attr.name && val) {
        payload.specifications.push({ label: attr.name, value: val });
        applyAttributeFromSpec(payload, attr.name, val);
      }
    });

    payload.rawMeta = { adapter: 'woocommerce_json', apiUrl };
    return payload;
  } catch {
    return null;
  }
}

function walkJsonLdProducts(node: unknown, out: Record<string, unknown>[]) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkJsonLdProducts(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const typeVal = obj['@type'];
  const types = Array.isArray(typeVal) ? typeVal.map(String) : typeVal ? [String(typeVal)] : [];
  if (types.some((t) => t.toLowerCase() === 'product' || t.toLowerCase() === 'productgroup')) {
    out.push(obj);
    return;
  }
  if (obj['@graph']) walkJsonLdProducts(obj['@graph'], out);
  if (obj['mainEntity']) walkJsonLdProducts(obj['mainEntity'], out);
}

function extractFromJsonLd($: cheerio.CheerioAPI, baseUrl: string, payload: ExtractedProductPayload): boolean {
  const candidates: Record<string, unknown>[] = [];
  $('script[type="application/ld+json"]').each((_i, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      walkJsonLdProducts(parsed, candidates);
    } catch {
      // Ignore malformed JSON-LD block
    }
  });

  if (candidates.length === 0) return false;
  const prod = candidates[0];

  payload.extractionMethod = 'jsonld_structured';
  if (typeof prod['name'] === 'string') payload.title = sanitizeText(prod['name'], 200);
  if (typeof prod['description'] === 'string') {
    const desc = stripHtmlTags(prod['description']);
    payload.fullDescription = desc;
    payload.shortDescription = desc.length > 220 ? `${desc.slice(0, 217).trim()}...` : desc;
  }
  if (typeof prod['sku'] === 'string') payload.sku = sanitizeText(prod['sku'], 80);
  if (typeof prod['mpn'] === 'string' && !payload.model) payload.model = sanitizeText(prod['mpn'], 80);
  if (typeof prod['model'] === 'string' && !payload.model) payload.model = sanitizeText(prod['model'], 80);
  for (const gtinKey of ['gtin13', 'gtin12', 'gtin14', 'gtin', 'isbn']) {
    if (typeof prod[gtinKey] === 'string' && !payload.barcode) {
      payload.barcode = sanitizeText(prod[gtinKey], 60);
    }
  }
  if (typeof prod['category'] === 'string') payload.categoryHint = sanitizeText(prod['category'], 120);
  if (typeof prod['material'] === 'string') payload.material = sanitizeText(prod['material'], 120);
  if (typeof prod['color'] === 'string') {
    payload.specifications.push({ label: 'Color', value: sanitizeText(prod['color'], 80) });
  }
  if (typeof prod['countryOfOrigin'] === 'string') {
    payload.countryOfOrigin = sanitizeText(prod['countryOfOrigin'], 100);
  } else if (prod['countryOfOrigin'] && typeof prod['countryOfOrigin'] === 'object') {
    const co = (prod['countryOfOrigin'] as Record<string, unknown>)['name'];
    if (typeof co === 'string') payload.countryOfOrigin = sanitizeText(co, 100);
  }

  const brandVal = prod['brand'];
  if (typeof brandVal === 'string') payload.brand = sanitizeText(brandVal, 120);
  else if (brandVal && typeof brandVal === 'object') {
    const bName = (brandVal as Record<string, unknown>)['name'];
    if (typeof bName === 'string') payload.brand = sanitizeText(bName, 120);
  }

  const mfgVal = prod['manufacturer'];
  if (typeof mfgVal === 'string') payload.manufacturer = sanitizeText(mfgVal, 120);
  else if (mfgVal && typeof mfgVal === 'object') {
    const mName = (mfgVal as Record<string, unknown>)['name'];
    if (typeof mName === 'string') payload.manufacturer = sanitizeText(mName, 120);
  }

  if (prod['weight'] && typeof prod['weight'] === 'object') {
    const w = prod['weight'] as Record<string, unknown>;
    if (w['value']) payload.weight = `${w['value']} ${w['unitCode'] || w['unitText'] || ''}`.trim();
  }

  // Additional properties → specs
  if (Array.isArray(prod['additionalProperty'])) {
    for (const prop of prod['additionalProperty']) {
      if (prop && typeof prop === 'object') {
        const pObj = prop as Record<string, unknown>;
        const label = sanitizeText(pObj['name'], 80);
        const value = sanitizeText(pObj['value'], 300);
        if (label && value) {
          payload.specifications.push({ label, value });
          applyAttributeFromSpec(payload, label, value);
        }
      }
    }
  }

  // Images
  const addJsonImg = (entry: unknown, idx: number) => {
    const rawUrl =
      typeof entry === 'string'
        ? entry
        : entry && typeof entry === 'object'
          ? String((entry as Record<string, unknown>)['url'] || (entry as Record<string, unknown>)['contentUrl'] || '')
          : '';
    const alt =
      entry && typeof entry === 'object'
        ? sanitizeText((entry as Record<string, unknown>)['caption'] || (entry as Record<string, unknown>)['name'] || payload.title, 250)
        : payload.title;
    const abs = resolveAbsoluteUrl(rawUrl, baseUrl);
    if (abs) {
      payload.images.push({
        sourceUrl: abs,
        altText: alt,
        imageType: idx === 0 ? 'main' : 'gallery',
        priority: idx === 0 ? 100 : 85 - idx,
      });
    }
  };
  if (Array.isArray(prod['image'])) {
    prod['image'].forEach((im, idx) => addJsonImg(im, idx));
  } else if (prod['image']) {
    addJsonImg(prod['image'], 0);
  }

  // Videos
  const addVideo = (v: unknown) => {
    if (v && typeof v === 'object') {
      const vo = v as Record<string, unknown>;
      const url = resolveAbsoluteUrl(String(vo['contentUrl'] || vo['embedUrl'] || ''), baseUrl);
      if (url) {
        payload.videos.push({
          url,
          title: sanitizeText(vo['name'] || '', 150),
          type: String(vo['encodingFormat'] || 'video'),
        });
      }
    }
  };
  if (Array.isArray(prod['video'])) prod['video'].forEach(addVideo);
  else if (prod['video']) addVideo(prod['video']);

  // Offers (price, currency, shipping, highPrice as MRP fallback if strictly labeled)
  const offersRaw = prod['offers'];
  const offersArr = Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : [];
  for (const off of offersArr) {
    if (!off || typeof off !== 'object') continue;
    const o = off as Record<string, unknown>;
    if (!payload.sourcePrice) {
      payload.sourcePrice = parsePriceNumber(o['price'] ?? o['lowPrice']);
    }
    if (!payload.sourceMrp) {
      const high = parsePriceNumber(o['highPrice']);
      if (high && payload.sourcePrice && high > payload.sourcePrice) payload.sourceMrp = high;
    }
    if (!payload.sourceCurrency && typeof o['priceCurrency'] === 'string') {
      payload.sourceCurrency = sanitizeText(o['priceCurrency'], 10);
    }
    if (!payload.sourceMrp && o['priceSpecification'] && typeof o['priceSpecification'] === 'object') {
      const specs = Array.isArray(o['priceSpecification']) ? o['priceSpecification'] : [o['priceSpecification']];
      for (const ps of specs) {
        const pso = ps as Record<string, unknown>;
        if (String(pso['priceType'] || '').toLowerCase().includes('listprice')) {
          payload.sourceMrp = parsePriceNumber(pso['price']);
        }
      }
    }
  }

  // Variants from ProductGroup.hasVariant
  if (Array.isArray(prod['hasVariant'])) {
    for (const hv of prod['hasVariant']) {
      if (!hv || typeof hv !== 'object') continue;
      const vObj = hv as Record<string, unknown>;
      const color = sanitizeText(vObj['color'] || '', 60);
      const size = sanitizeText(vObj['size'] || '', 60);
      const label = sanitizeText(vObj['name'] || [color, size].filter(Boolean).join(' / ') || 'Variant', 100);
      const vImg =
        typeof vObj['image'] === 'string'
          ? resolveAbsoluteUrl(vObj['image'], baseUrl) || undefined
          : Array.isArray(vObj['image'])
            ? resolveAbsoluteUrl(String(vObj['image'][0] || ''), baseUrl) || undefined
            : undefined;
      const vOffer = Array.isArray(vObj['offers']) ? vObj['offers'][0] : vObj['offers'];
      const vPrice = vOffer && typeof vOffer === 'object' ? parsePriceNumber((vOffer as Record<string, unknown>)['price']) : null;
      payload.variants.push({
        label,
        sku: sanitizeText(vObj['sku'] || '', 80),
        color,
        size,
        material: sanitizeText(vObj['material'] || '', 80),
        imageUrl: vImg,
        sourcePrice: vPrice,
      });
    }
  }

  if (payload.sourceMrp && payload.sourcePrice && payload.sourceMrp > payload.sourcePrice) {
    payload.sourceDiscount = `${Math.round(((payload.sourceMrp - payload.sourcePrice) / payload.sourceMrp) * 100)}% off`;
  }

  return Boolean(payload.title || payload.images.length > 0);
}

function extractFromOpenGraphAndMeta($: cheerio.CheerioAPI, baseUrl: string, payload: ExtractedProductPayload) {
  const meta = (selector: string) => $(selector).attr('content')?.trim() || '';

  const robots = meta('meta[name="robots"]').toLowerCase();
  if (robots.includes('noimageindex')) payload.noImageIndex = true;

  if (!payload.title) {
    payload.title = sanitizeText(
      meta('meta[property="og:title"]') ||
        meta('meta[name="twitter:title"]') ||
        $('h1').first().text() ||
        $('title').first().text(),
      200
    );
  }
  if (!payload.fullDescription) {
    const desc = sanitizeMultilineText(
      meta('meta[property="og:description"]') ||
        meta('meta[name="description"]') ||
        meta('meta[name="twitter:description"]'),
      2000
    );
    if (desc) {
      payload.fullDescription = desc;
      payload.shortDescription = desc.length > 220 ? `${desc.slice(0, 217).trim()}...` : desc;
    }
  }
  if (!payload.brand) {
    payload.brand = sanitizeText(
      meta('meta[property="product:brand"]') ||
        meta('meta[property="og:brand"]') ||
        meta('meta[name="brand"]'),
      120
    );
  }
  if (!payload.sku) {
    payload.sku = sanitizeText(
      meta('meta[property="product:retailer_item_id"]') ||
        meta('meta[itemprop="sku"]'),
      80
    );
  }
  if (!payload.sourcePrice) {
    payload.sourcePrice = parsePriceNumber(
      meta('meta[property="product:price:amount"]') ||
        meta('meta[property="og:price:amount"]') ||
        meta('meta[itemprop="price"]')
    );
  }
  if (!payload.sourceCurrency) {
    payload.sourceCurrency = sanitizeText(
      meta('meta[property="product:price:currency"]') ||
        meta('meta[property="og:price:currency"]') ||
        meta('meta[itemprop="priceCurrency"]'),
      10
    );
  }

  const kwMeta = meta('meta[name="keywords"]');
  if (kwMeta) {
    payload.keywords = dedupeStrings([...payload.keywords, ...kwMeta.split(',')], 20);
  }

  $('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]').each((idx, el) => {
    const abs = resolveAbsoluteUrl($(el).attr('content'), baseUrl);
    if (abs) {
      payload.images.push({
        sourceUrl: abs,
        altText: meta('meta[property="og:image:alt"]') || payload.title,
        imageType: payload.images.length === 0 ? 'main' : 'gallery',
        priority: 75 - idx,
      });
    }
  });
}

function extractSemanticHtml($: cheerio.CheerioAPI, baseUrl: string, payload: ExtractedProductPayload) {
  // 1. Breadcrumb category hint
  if (!payload.categoryHint) {
    const crumbs: string[] = [];
    $('nav[aria-label*="breadcrumb" i] a, .breadcrumb a, [itemtype*="BreadcrumbList"] [itemprop="name"]').each((_i, el) => {
      const t = sanitizeText($(el).text(), 50);
      if (t && t.toLowerCase() !== 'home') crumbs.push(t);
    });
    if (crumbs.length) payload.categoryHint = crumbs.slice(0, 4).join(' > ');
  }

  // 2. Spec tables
  const specs: ExtractedSpec[] = [...payload.specifications];
  $('table tr').each((_i, tr) => {
    const ths = $(tr).find('th');
    const tds = $(tr).find('td');
    let label = '';
    let value = '';
    if (ths.length >= 1 && tds.length >= 1) {
      label = sanitizeText(ths.first().text(), 80);
      value = sanitizeText(tds.first().text(), 300);
    } else if (tds.length === 2) {
      label = sanitizeText($(tds[0]).text(), 80);
      value = sanitizeText($(tds[1]).text(), 300);
    }
    if (label && value && label.length >= 2 && value.length >= 1) {
      specs.push({ label, value });
      applyAttributeFromSpec(payload, label, value);
    }
  });

  // Definition lists
  $('dl').each((_i, dl) => {
    $(dl)
      .find('dt')
      .each((_j, dt) => {
        const dd = $(dt).next('dd');
        if (dd.length) {
          const label = sanitizeText($(dt).text(), 80);
          const value = sanitizeText(dd.text(), 300);
          if (label && value) {
            specs.push({ label, value });
            applyAttributeFromSpec(payload, label, value);
          }
        }
      });
  });
  payload.specifications = dedupeSpecs(specs, 40);

  // 3. Highlights from main product feature lists
  if (payload.highlights.length === 0) {
    const bullets: string[] = [];
    $('[class*="feature" i] li, [class*="highlight" i] li, [id*="feature" i] li, [class*="description" i] li').each((_i, el) => {
      const txt = sanitizeText($(el).text(), 280);
      if (txt.length >= 8 && txt.length <= 260) bullets.push(txt);
    });
    payload.highlights = dedupeStrings(bullets, 10);
  }

  // 4. Additional gallery images from product containers
  const imgSelectors = [
    '[class*="product" i] img',
    '[id*="product" i] img',
    '[class*="gallery" i] img',
    '[class*="carousel" i] img',
    'main img',
  ];
  for (const sel of imgSelectors) {
    $(sel).each((idx, el) => {
      const node = $(el);
      const rawCandidate =
        node.attr('data-zoom-image') ||
        node.attr('data-large_image') ||
        node.attr('data-highres') ||
        node.attr('data-src') ||
        pickBestFromSrcset(node.attr('data-srcset') || node.attr('srcset')) ||
        node.attr('src');
      const abs = resolveAbsoluteUrl(rawCandidate, baseUrl);
      if (!abs) return;
      const alt = sanitizeText(node.attr('alt') || payload.title, 250);
      // Skip obvious icons/badges/logos
      const lowAlt = alt.toLowerCase();
      const lowUrl = abs.toLowerCase();
      if (lowAlt.includes('logo') || lowUrl.includes('logo') || lowUrl.includes('icon') || lowUrl.includes('badge') || lowUrl.includes('avatar') || lowUrl.includes('payment')) {
        return;
      }
      const w = parseInt(node.attr('width') || '0', 10);
      const h = parseInt(node.attr('height') || '0', 10);
      if ((w > 0 && w < 90) || (h > 0 && h < 90)) return;
      payload.images.push({
        sourceUrl: abs,
        altText: alt,
        imageType: payload.images.length === 0 ? 'main' : 'gallery',
        priority: 50 - Math.min(idx, 40),
      });
    });
    if (payload.images.length >= 16) break;
  }

  // 5. HTML5 video sources
  $('video source, video').each((_i, el) => {
    const abs = resolveAbsoluteUrl($(el).attr('src'), baseUrl);
    if (abs) {
      payload.videos.push({ url: abs, type: $(el).attr('type') || 'video/mp4' });
    }
  });
}

function dedupeImageCandidates(items: ExtractedImageCandidate[], max = 14): ExtractedImageCandidate[] {
  const sorted = [...items].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const seen = new Set<string>();
  const out: ExtractedImageCandidate[] = [];
  for (const it of sorted) {
    let norm = it.sourceUrl;
    try {
      const u = new URL(it.sourceUrl);
      u.hash = '';
      // Keep query string for CDNs that select size, strip obvious tracking params
      u.searchParams.delete('utm_source');
      u.searchParams.delete('utm_medium');
      norm = u.toString();
    } catch {
      continue;
    }
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({
      ...it,
      sourceUrl: norm,
      imageType: out.length === 0 ? 'main' : it.imageType || 'gallery',
    });
    if (out.length >= max) break;
  }
  return out;
}

export async function extractProductFromUrl(
  rawUrl: string
): Promise<{
  adapter: SourceAdapterInfo;
  finalUrl: string;
  payload: ExtractedProductPayload;
  blockedReason?: string;
}> {
  const adapter = matchSourceAdapter(rawUrl);

  // Check Priority 1: Official Amazon PA-API (report honestly if keys unset)
  if (adapter.id === 'amazon_in') {
    const hasPaApi = Boolean(
      process.env['AMAZON_PAAPI_ACCESS_KEY'] &&
        process.env['AMAZON_PAAPI_SECRET_KEY'] &&
        process.env['AMAZON_PAAPI_PARTNER_TAG']
    );
    if (!hasPaApi) {
      // Attempt polite public HTML fetch; if blocked, report honestly with exact missing env vars
      try {
        const res = await safeFetch(rawUrl, { timeoutMs: 10000 });
        const html = res.buffer.toString('utf-8');
        const block = detectBotBlock(res.status, res.headers, html);
        if (block || res.status >= 400) {
          const p = emptyPayload();
          p.extractionMethod = 'blocked_or_unavailable';
          return {
            adapter,
            finalUrl: res.url,
            payload: p,
            blockedReason: `${block || `Amazon returned HTTP ${res.status}.`} To enable authorized Amazon imports, configure AMAZON_PAAPI_ACCESS_KEY, AMAZON_PAAPI_SECRET_KEY, and AMAZON_PAAPI_PARTNER_TAG in server secrets, or use manual entry/upload.`,
          };
        }
        const $ = cheerio.load(html);
        const p = emptyPayload();
        extractFromJsonLd($, res.url, p);
        extractFromOpenGraphAndMeta($, res.url, p);
        if (!p.title || /amazon\.(in|com)$/i.test(p.title)) {
          p.extractionMethod = 'blocked_or_unavailable';
          return {
            adapter,
            finalUrl: res.url,
            payload: p,
            blockedReason:
              'Amazon did not return structured product data to an unauthenticated request. Configure AMAZON_PAAPI_ACCESS_KEY, AMAZON_PAAPI_SECRET_KEY, and AMAZON_PAAPI_PARTNER_TAG for authorized imports.',
          };
        }
        extractSemanticHtml($, res.url, p);
        p.images = dedupeImageCandidates(p.images);
        p.warnings.push({
          stage: 'Extracting product information',
          errorCode: 'NO_PAAPI_KEY',
          message: 'Extracted limited public metadata only. Add Amazon PA-API 5.0 keys for complete authorized imports.',
        });
        return { adapter, finalUrl: res.url, payload: p };
      } catch (err) {
        const p = emptyPayload();
        p.extractionMethod = 'blocked_or_unavailable';
        return {
          adapter,
          finalUrl: rawUrl,
          payload: p,
          blockedReason: `${err instanceof Error ? err.message : 'Amazon access blocked.'} Configure AMAZON_PAAPI_ACCESS_KEY, AMAZON_PAAPI_SECRET_KEY, and AMAZON_PAAPI_PARTNER_TAG for authorized imports.`,
        };
      }
    }
  }

  // Priority 1/2: Try Shopify public JSON endpoint first (fast & highest quality)
  const shopifyData = await tryShopifyJson(rawUrl);
  if (shopifyData) {
    shopifyData.images = dedupeImageCandidates(shopifyData.images);
    return { adapter: DEFAULT_IMPORT_SOURCES[0], finalUrl: rawUrl, payload: shopifyData };
  }

  // Priority 2: Try WooCommerce public Store API
  const wooData = await tryWooCommerceJson(rawUrl);
  if (wooData) {
    wooData.images = dedupeImageCandidates(wooData.images);
    return { adapter: DEFAULT_IMPORT_SOURCES[1], finalUrl: rawUrl, payload: wooData };
  }

  // Priority 3–5: Fetch public HTML safely with full SSRF & redirect protection
  const fetched = await safeFetch(rawUrl, { timeoutMs: 12000, maxBytes: 3 * 1024 * 1024 });
  const contentType = fetched.contentType;
  if (contentType && !contentType.includes('html') && !contentType.includes('xml') && !contentType.includes('text')) {
    const p = emptyPayload();
    p.extractionMethod = 'blocked_or_unavailable';
    return {
      adapter,
      finalUrl: fetched.url,
      payload: p,
      blockedReason: `URL returned unsupported content type "${contentType}" instead of an HTML product page.`,
    };
  }

  const html = fetched.buffer.toString('utf-8');
  const blockReason = detectBotBlock(fetched.status, fetched.headers, html);
  if (blockReason) {
    const p = emptyPayload();
    p.extractionMethod = 'blocked_or_unavailable';
    return {
      adapter,
      finalUrl: fetched.url,
      payload: p,
      blockedReason: `${blockReason} Use an authorized API, supplier feed, or manual entry instead.`,
    };
  }

  if (fetched.status >= 400) {
    const p = emptyPayload();
    p.extractionMethod = 'blocked_or_unavailable';
    return {
      adapter,
      finalUrl: fetched.url,
      payload: p,
      blockedReason: `Source returned HTTP ${fetched.status}. Verify the product URL is publicly accessible.`,
    };
  }

  const $ = cheerio.load(html);
  const payload = emptyPayload();

  // Check if HTML reveals Shopify site on custom domain -> retry Shopify JSON endpoint!
  const isShopifyHtml =
    html.includes('Shopify.theme') ||
    html.includes('cdn.shopify.com') ||
    $('meta[name="shopify-digital-wallet"]').length > 0;
  if (isShopifyHtml) {
    const customShopify = await tryShopifyJson(fetched.url);
    if (customShopify) {
      customShopify.images = dedupeImageCandidates(customShopify.images);
      return { adapter: DEFAULT_IMPORT_SOURCES[0], finalUrl: fetched.url, payload: customShopify };
    }
  }

  // Priority 3: JSON-LD Product schema
  const hasJsonLd = extractFromJsonLd($, fetched.url, payload);

  // Priority 4: Open Graph & meta tags
  extractFromOpenGraphAndMeta($, fetched.url, payload);
  if (!hasJsonLd && (payload.title || payload.images.length > 0)) {
    payload.extractionMethod = 'opengraph_meta';
  }

  // Priority 5: Permitted semantic HTML extraction
  extractSemanticHtml($, fetched.url, payload);
  if (!hasJsonLd && !payload.title && payload.images.length === 0) {
    payload.extractionMethod = 'html_semantic';
  }

  payload.images = dedupeImageCandidates(payload.images);

  if (payload.noImageIndex) {
    payload.warnings.push({
      stage: 'Retrieving product images',
      fieldName: 'images',
      errorCode: 'NOIMAGEINDEX_META',
      message: 'Source page includes a "noimageindex" directive. Confirm you have permission before using any images.',
    });
  }

  if (!payload.title && payload.images.length === 0 && !payload.fullDescription) {
    payload.extractionMethod = 'blocked_or_unavailable';
    return {
      adapter,
      finalUrl: fetched.url,
      payload,
      blockedReason:
        'No structured product information was found in the public HTML. The site may require JavaScript rendering, authentication, or an authorized API.',
    };
  }

  return { adapter, finalUrl: fetched.url, payload };
}
