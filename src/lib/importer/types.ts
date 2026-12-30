export type ImporterJobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'published';

export type ExtractionMethod =
  | 'official_api'
  | 'shopify_json'
  | 'woocommerce_json'
  | 'jsonld_structured'
  | 'opengraph_meta'
  | 'html_semantic'
  | 'blocked_or_unavailable';

export interface ExtractedVariant {
  label: string;
  sku?: string;
  color?: string;
  size?: string;
  model?: string;
  material?: string;
  dimensions?: string;
  weight?: string;
  imageUrl?: string;
  sourcePrice?: number | null;
  specs?: { label: string; value: string }[];
}

export interface ExtractedSpec {
  group?: string;
  label: string;
  value: string;
}

export interface ExtractedImageCandidate {
  sourceUrl: string;
  altText?: string;
  imageType?: 'main' | 'front' | 'back' | 'side' | 'detail' | 'lifestyle' | 'variant' | 'gallery';
  variantLabel?: string;
  priority?: number;
}

export interface ExtractedVideoCandidate {
  url: string;
  title?: string;
  type?: string;
}

export interface ExtractedProductPayload {
  title: string;
  brand: string;
  model: string;
  sku: string;
  barcode: string;
  shortDescription: string;
  fullDescription: string;
  highlights: string[];
  keyFeatures: string[];
  specifications: ExtractedSpec[];
  categoryHint: string;
  tags: string[];
  keywords: string[];
  sourceMrp: number | null;
  sourcePrice: number | null;
  sourceDiscount: string;
  sourceCurrency: string;
  variants: ExtractedVariant[];
  images: ExtractedImageCandidate[];
  videos: ExtractedVideoCandidate[];
  manufacturer: string;
  countryOfOrigin: string;
  material: string;
  careInstructions: string;
  warrantyInfo: string;
  packageContents: string;
  dimensions: string;
  weight: string;
  shippingInfo: string;
  extractionMethod: ExtractionMethod;
  noImageIndex?: boolean;
  warnings: { stage: string; fieldName?: string; errorCode: string; message: string }[];
  rawMeta: Record<string, unknown>;
}

export interface SourceAdapterInfo {
  id: string;
  name: string;
  domains: string[];
  adapterType: string;
  priority: number;
  supportStatus: 'active' | 'limited' | 'requires_api';
  extractionMethod: string;
  notes: string;
  requiresEnvKeys: string[];
  enabled: boolean;
}
