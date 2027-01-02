import { apiFetch, authFetch } from '../lib/firebase';

export interface IntegrationFlags {
  googleAuthEnabled: boolean;
  upiEnabled?: boolean;
  upiConfigured?: boolean;
  upiDisplayName?: string;
  upiVerificationMode?: 'manual_admin_verification' | 'provider_api';
  razorpayEnabled: boolean;
  razorpayMode: 'test' | 'live' | 'unset';
  razorpayKeyPrefix: string;
  razorpayKeyMismatch: boolean;
  razorpayWebhookConfigured: boolean;
  smsOtpConfigured: boolean;
  emailOtpConfigured: boolean;
  shiprocketConfigured: boolean;
}

export type DirectUpiPaymentStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REJECTED';

export interface DirectUpiSettingsDTO {
  upiId: string;
  merchantName: string;
  displayName: string;
  description: string;
  enabled: boolean;
  instructions: string;
  updatedByUid?: string;
  updatedAt?: string;
}

export interface DirectUpiOrderDetailDTO {
  order: {
    id: string;
    total: number;
    status: string;
    paymentStatus: string;
    paymentMethod: string;
    customerName: string;
    createdAt: string;
    items: { name: string; quantity: number; price: number; variant: string }[];
  };
  transaction: {
    id: string;
    txRef: string;
    upiId: string;
    merchantName: string;
    displayName: string;
    amount: number;
    currency: string;
    description: string;
    upiUri: string;
    utrNumber: string | null;
    paymentStatus: DirectUpiPaymentStatus;
    verificationMethod: 'NONE' | 'MANUAL_ADMIN' | 'PROVIDER_API';
    rejectionReason: string | null;
    customerNote: string;
    submittedAt: string | null;
    verifiedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  qrDataUrl: string;
  instructions: string;
  verificationMode: 'manual_admin_verification' | 'provider_api';
  history: {
    id: number;
    event: string;
    previousStatus: string | null;
    newStatus: string | null;
    actorRole: string;
    createdAt: string | null;
  }[];
}

export interface AdminUpiTransactionDTO {
  id: string;
  orderId: string;
  userId: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  upiId: string;
  merchantName: string;
  displayName: string;
  amount: number;
  currency: string;
  txRef: string;
  description: string;
  upiUri: string;
  utrNumber: string | null;
  paymentStatus: DirectUpiPaymentStatus;
  verificationMethod: 'NONE' | 'MANUAL_ADMIN' | 'PROVIDER_API';
  verifiedByUid: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  adminNotes: string;
  customerNote: string;
  submittedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  orderStatus: string;
  orderPaymentStatus: string;
  orderTotal: number;
  items: { name: string; quantity: number; price: number; variant: string }[];
}

export interface AdminUpiCountsDTO {
  all: number;
  awaitingPayment: number;
  pendingVerification: number;
  paid: number;
  rejected: number;
  failed: number;
  verifiedTotal: number;
}

export interface PaymentAuditEntryDTO {
  id: number;
  txId: string | null;
  actorUid: string;
  actorRole: string;
  event: string;
  previousStatus: string | null;
  newStatus: string | null;
  details: Record<string, unknown>;
  createdAt: string | null;
}

export interface RazorpayErrorDetail {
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
  category?: string;
  userMessage?: string;
  recommendedActions?: string[];
}

export interface RazorpayVerifyResponse {
  ok: boolean;
  verified: boolean;
  paymentStatus: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  paymentId: string;
  orderId: string;
  mode: 'test' | 'live' | 'unset';
  message?: string;
}

export interface RazorpayEventLogDTO {
  id: number;
  action: string;
  entityId: string;
  createdAt: string;
  mode?: string;
  category?: string;
  source?: string;
  code?: string;
  description?: string;
  step?: string;
  reason?: string;
  paymentId?: string;
  orderId?: string;
  method?: string;
  amount?: number;
  status?: string;
  userMessage?: string;
  raw?: Record<string, unknown>;
}

export interface RazorpayDiagResponse {
  enabled: boolean;
  mode: 'test' | 'live' | 'unset';
  keyIdPrefix: string;
  keyMismatch: boolean;
  keyMismatchMessage?: string;
  webhookConfigured: boolean;
  ordersApiOk: boolean;
  ordersApiError?: string;
  qrApiOk: boolean;
  qrApiCode?: string;
  qrApiError?: string;
  qrCount: number;
  latestQr?: {
    id: string;
    status: string;
    usage?: string;
    type?: string;
    paymentAmount?: number;
    closeBy?: number;
    createdAt?: number;
  } | null;
  testModeNote?: string;
  webhookUrlPath: string;
  recentEvents: RazorpayEventLogDTO[];
}

export interface BrandDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoUrl?: string;
  active: boolean;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  subcategories: string[];
  sortOrder: number;
  active: boolean;
}

export interface ProductDTO {
  id: string;
  name: string;
  slug: string;
  sku: string;
  barcode?: string;
  description: string;
  highlights: string[];
  categoryId: string;
  categoryName?: string;
  categorySlug?: string;
  brandId?: string | null;
  brandName?: string;
  brandSlug?: string;
  subcategory: string;
  mrp: number;
  price: number;
  costPrice?: number;
  taxPercent: number;
  stock: number;
  warrantyInfo?: string;
  image: string;
  gallery: string[];
  videoUrl?: string;
  artworkKey?: string;
  variants: string[];
  colors: string[];
  sizes: string[];
  material?: string;
  specs: { label: string; value: string }[];
  rating: number;
  reviewCount: number;
  featured: boolean;
  trending: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  priceDrop: boolean;
  clearance: boolean;
  gender?: 'men' | 'women' | 'unisex';
  status: 'Published' | 'Draft' | 'Archived';
  shortDescription?: string;
  keyFeatures?: string[];
  tags?: string[];
  keywords?: string[];
  model?: string;
  manufacturer?: string;
  countryOfOrigin?: string;
  careInstructions?: string;
  packageContents?: string;
  dimensions?: string;
  weight?: string;
  shippingInfo?: string;
  sourceUrl?: string;
  createdAt: string;
}

export interface ImportSourceDTO {
  id: string;
  name: string;
  domains: string[];
  adapterType: string;
  priority: number;
  supportStatus: 'active' | 'limited' | 'requires_api';
  extractionMethod: string;
  notes: string;
  requiresEnvKeys: string[];
  envConfigured: boolean;
  enabled: boolean;
}

export interface ImportJobSummaryDTO {
  id: string;
  batchId: string;
  sourceUrl: string;
  normalizedUrl: string;
  domain: string;
  sourceId: string | null;
  status: 'queued' | 'processing' | 'completed' | 'partial' | 'failed' | 'published';
  currentStage: string;
  progressPercent: number;
  extractionMethod: string;
  extractedFieldsCount: number;
  missingFields: string[];
  imageCount: number;
  failedImageCount: number;
  aiFormatted: boolean;
  rightsConfirmed: boolean;
  importedByUid: string;
  importedByEmail: string;
  publishedProductId: string | null;
  publishedAt: string | null;
  errorSummary: string;
  createdAt: string;
  updatedAt: string;
  previewTitle?: string;
  previewBrand?: string;
  previewCategory?: string;
  previewThumb?: string;
  vyraanMrp?: number | null;
  vyraanPrice?: number | null;
  vyraanStock?: number | null;
  sourcePrice?: string | null;
  sourceCurrency?: string;
}

export interface ImportedVariantDTO {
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
}

export interface ImportedProductDataDTO {
  importId: string;
  title: string;
  brand: string;
  model: string;
  sku: string;
  barcode: string;
  shortDescription: string;
  fullDescription: string;
  highlights: string[];
  keyFeatures: string[];
  specifications: { group?: string; label: string; value: string }[];
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  suggestedSubcategory: string;
  tags: string[];
  keywords: string[];
  sourceMrp: string | null;
  sourcePrice: string | null;
  sourceDiscount: string;
  sourceCurrency: string;
  vyraanMrp: number | null;
  vyraanPrice: number | null;
  vyraanStock: number | null;
  variantsJson: ImportedVariantDTO[];
  videosJson: { url: string; title?: string; type?: string }[];
  manufacturer: string;
  countryOfOrigin: string;
  material: string;
  careInstructions: string;
  warrantyInfo: string;
  packageContents: string;
  dimensions: string;
  weight: string;
  shippingInfo: string;
}

export interface ImportImageDTO {
  id: number;
  importId: string;
  sourceUrl: string;
  mediaAssetId: string | null;
  thumbnailAssetId: string | null;
  publicUrl: string;
  thumbnailUrl: string;
  altText: string;
  imageType: string;
  variantLabel: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  sortOrder: number;
  isMain: boolean;
  removed: boolean;
  downloadStatus: string;
  errorMessage: string;
}

export interface ImportJobDetailDTO {
  job: ImportJobSummaryDTO;
  data: ImportedProductDataDTO | null;
  images: ImportImageDTO[];
  errors: { id: number; stage: string; fieldName: string; errorCode: string; message: string; createdAt: string }[];
  history: { id: number; stage: string; status: string; message: string; createdAt: string }[];
  approvals?: { id: number; productId: string | null; adminEmail: string; vyraanMrp: number; vyraanPrice: number; vyraanStock: number; approvedAt: string }[];
}

export interface CouponDTO {
  id: string;
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount?: number | null;
  usageLimit?: number | null;
  usedCount?: number;
  description: string;
  active: boolean;
  validUntil?: string | null;
}

export interface BannerDTO {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetCategory: string;
  placement: string;
  image: string;
  sortOrder: number;
  active: boolean;
}

export interface SupplierDTO {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  websiteUrl?: string;
  city: string;
  notes?: string;
  leadTimeDays: number;
  status: 'Active' | 'Pending Review' | 'Paused';
}

export interface UserDTO {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  avatarUrl: string;
  role: 'customer' | 'super_admin';
  emailVerified: boolean;
  phoneVerified: boolean;
  rewardPoints: number;
  loyaltyTier: string;
  referralCode: string;
  referredByCode?: string | null;
  marketingOptIn: boolean;
  stylePreference?: 'men' | 'women' | null;
  status: 'Active' | 'Suspended';
  createdAt: string;
}

export interface AddressDTO {
  id: number;
  label: string;
  name: string;
  mobile: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface CartItemDTO {
  id: number;
  productId: string;
  variant: string;
  quantity: number;
  savedForLater: boolean;
}

export interface WishlistDTO {
  id: number;
  name: string;
  shareToken: string;
  isPublic: boolean;
  items: {
    id: number;
    wishlistId: number;
    productId: string;
    notifyPriceDrop: boolean;
    notifyBackInStock: boolean;
  }[];
}

export interface OrderDTO {
  id: string;
  userId: number;
  customerName: string;
  mobile: string;
  email: string;
  address: { street: string; city: string; state: string; pincode: string };
  subtotal: number;
  discount: number;
  couponCode?: string | null;
  shipping: number;
  platformFee: number;
  taxAmount: number;
  total: number;
  paymentMethod: 'COD' | 'UPI' | 'Razorpay';
  paymentStatus:
    | 'Pending'
    | 'Paid'
    | 'Failed'
    | 'Refunded'
    | 'AWAITING_PAYMENT'
    | 'PENDING_VERIFICATION'
    | 'PAID'
    | 'PAYMENT_FAILED'
    | 'PAYMENT_REJECTED';
  upiRef?: string;
  upiTxnId?: string;
  legacyOrderId?: string;
  legacyPaymentId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: string;
  courier?: string;
  trackingId?: string;
  estimatedDelivery?: string;
  policyAcknowledged: boolean;
  note?: string;
  createdAt: string;
  items: {
    productId: string | null;
    name: string;
    sku?: string;
    price: number;
    quantity: number;
    variant?: string;
    image?: string;
  }[];
}

export interface ReviewDTO {
  id: number;
  productId: string;
  customerName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  helpfulCount: number;
  status: 'Approved' | 'Hidden';
  adminReply?: string;
  createdAt: string;
}

export interface QuestionDTO {
  id: number;
  productId: string;
  customerName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt: string;
}

export interface ComplaintDTO {
  id: string;
  orderId: string;
  userId: number;
  reason: string;
  details: string;
  status: string;
  refundAmount: number;
  createdAt: string;
}

export interface TicketDTO {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  orderId?: string | null;
  status: string;
  adminReply?: string;
  createdAt: string;
}

export interface NotificationDTO {
  id: number;
  title: string;
  message: string;
  category: string;
  read: boolean;
  createdAt: string;
}

async function parseJson<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || 'unknown';
  const raw = await res.text();
  let data: unknown = undefined;

  if (raw.trim().length > 0) {
    try {
      data = JSON.parse(raw);
    } catch {
      const preview = raw.replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!res.ok) {
        throw new Error(
          `Request failed (HTTP ${res.status}): expected JSON but received ${contentType}${preview ? ` — ${preview}` : ''}`
        );
      }
      throw new Error(
        `Invalid JSON response from server (HTTP ${res.status}, content-type: ${contentType}). If hosted on Cloudflare Pages/Workers, ensure /api/* routes are proxied to your Node.js backend.`
      );
    }
  } else if (res.ok) {
    throw new Error(`Empty response from server (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export const api = {
  // Public
  syncVersion: () =>
    apiFetch('/api/sync/version').then((r) =>
      parseJson<{
        version: number;
        dbSignature: string;
        scope: string;
        reason: string;
        updatedAt: string;
        publishedCount: number;
      }>(r)
    ),

  bootstrap: () => apiFetch('/api/bootstrap?compact=1').then((r) => parseJson<{
    categories: CategoryDTO[];
    brands: BrandDTO[];
    banners: BannerDTO[];
    coupons: CouponDTO[];
    settings: {
      brand: Record<string, string>;
      homepage: Record<string, unknown>;
      website: Record<string, unknown>;
    };
    integrations: IntegrationFlags;
  }>(r)),

  products: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') sp.set(k, String(v));
    });
    return apiFetch(`/api/products?${sp.toString()}`).then((r) =>
      parseJson<{ products: ProductDTO[]; total: number; page: number; limit: number }>(r)
    );
  },

  productDetail: (idOrSlug: string) =>
    apiFetch(`/api/products/${encodeURIComponent(idOrSlug)}`).then((r) =>
      parseJson<{
        product: ProductDTO;
        images?: ProductImageItemDTO[];
        variantRecords?: ProductVariantItemDTO[];
        meta?: ProductMetaDTO;
        reviews: ReviewDTO[];
        questions: QuestionDTO[];
        similar: ProductDTO[];
        frequentlyBoughtTogether: ProductDTO[];
      }>(r)
    ),

  searchSuggest: (q: string) =>
    apiFetch(`/api/search/suggest?q=${encodeURIComponent(q)}`).then((r) =>
      parseJson<{
        products: { id: string; slug: string; name: string; price: number; mrp: number; image: string; subcategory: string; artworkKey?: string }[];
        categories: CategoryDTO[];
        brands: BrandDTO[];
      }>(r)
    ),

  trendingSearches: () =>
    apiFetch('/api/search/trending').then((r) =>
      parseJson<{ trending: { query: string; count: number }[] }>(r)
    ),

  aiShopper: (
    query: string,
    history: { role: 'user' | 'assistant'; text: string }[] = []
  ) =>
    apiFetch('/api/ai/shopper', {
      method: 'POST',
      body: JSON.stringify({ query, history }),
    }).then((r) =>
      parseJson<{
        reply: string;
        products: {
          id: string;
          slug: string;
          name: string;
          categoryName: string;
          brandName: string;
          price: number;
          mrp: number;
          stock: number;
          rating: number;
          image: string;
          artworkKey?: string;
          colors: string[];
          sizes: string[];
        }[];
        followUpSuggestions: string[];
        filterHint: string | null;
        totalCatalogChecked: number;
      }>(r)
    ),

  checkPincode: (pin: string) =>
    apiFetch(`/api/pincode/${encodeURIComponent(pin)}`).then((r) =>
      parseJson<{ serviceable: boolean; pincode?: string; codAvailable?: boolean; liveCourierCheck?: boolean; message: string }>(r)
    ),

  trackOrder: (orderId: string, contact: string) =>
    apiFetch(`/api/orders/track/${encodeURIComponent(orderId)}?contact=${encodeURIComponent(contact)}`).then((r) =>
      parseJson<{ order: OrderDTO & { city: string; state: string }; liveTrackingAvailable: boolean }>(r)
    ),

  submitSupport: (payload: { name: string; email: string; topic: string; message: string; orderId?: string }) =>
    apiFetch('/api/support', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ ticket: TicketDTO }>(r)
    ),

  submitQuestion: (payload: { productId: string; customerName?: string; question: string }) =>
    apiFetch('/api/questions', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ question: QuestionDTO }>(r)
    ),

  subscribeNewsletter: (email: string) =>
    apiFetch('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) }).then((r) =>
      parseJson<{ ok: boolean; alreadySubscribed: boolean; message: string }>(r)
    ),

  // Authenticated Customer & Server-Side Session
  createServerSession: () =>
    authFetch('/api/auth/session', { method: 'POST' }).then((r) =>
      parseJson<{ ok: boolean; redirectTo: '/admin' | '/account'; user: UserDTO }>(r)
    ),
  logoutServerSession: () =>
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  me: () =>
    authFetch('/api/me').then((r) =>
      parseJson<{ user: UserDTO; addresses: AddressDTO[]; integrations: IntegrationFlags }>(r)
    ),
  updateMe: (patch: { name?: string; phone?: string; marketingOptIn?: boolean; stylePreference?: 'men' | 'women' | null }) =>
    authFetch('/api/me', { method: 'PATCH', body: JSON.stringify(patch) }).then((r) =>
      parseJson<{ user: UserDTO }>(r)
    ),
  updateStylePreference: (stylePreference: 'men' | 'women') =>
    authFetch('/api/account/style-preference', { method: 'PATCH', body: JSON.stringify({ stylePreference }) }).then((r) =>
      parseJson<{ ok: boolean; stylePreference: 'men' | 'women' }>(r)
    ),
  deleteAccountRequest: (reason: string) =>
    authFetch('/api/me/delete-request', { method: 'POST', body: JSON.stringify({ reason }) }).then((r) =>
      parseJson<{ ticketId: string; message: string }>(r)
    ),

  saveAddress: (addr: Omit<AddressDTO, 'id'>) =>
    authFetch('/api/addresses', { method: 'POST', body: JSON.stringify(addr) }).then((r) =>
      parseJson<{ address: AddressDTO }>(r)
    ),
  deleteAddress: (id: number) =>
    authFetch(`/api/addresses/${id}`, { method: 'DELETE' }).then((r) => parseJson<{ ok: boolean }>(r)),

  getCart: () => authFetch('/api/cart').then((r) => parseJson<{ items: CartItemDTO[] }>(r)),
  addCart: (productId: string, quantity = 1, variant = '') =>
    authFetch('/api/cart', { method: 'POST', body: JSON.stringify({ productId, quantity, variant }) }).then((r) =>
      parseJson<{ item: CartItemDTO }>(r)
    ),
  updateCart: (id: number, quantity: number) =>
    authFetch(`/api/cart/${id}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }).then((r) =>
      parseJson<{ item?: CartItemDTO; ok?: boolean }>(r)
    ),
  removeCart: (id: number) =>
    authFetch(`/api/cart/${id}`, { method: 'DELETE' }).then((r) => parseJson<{ ok: boolean }>(r)),
  saveForLater: (id: number, savedForLater: boolean) =>
    authFetch(`/api/cart/${id}/save-for-later`, { method: 'POST', body: JSON.stringify({ savedForLater }) }).then((r) =>
      parseJson<{ item: CartItemDTO }>(r)
    ),
  mergeCart: (items: { productId: string; quantity: number; variant?: string }[]) =>
    authFetch('/api/cart/merge', { method: 'POST', body: JSON.stringify({ items }) }).then((r) =>
      parseJson<{ items: CartItemDTO[] }>(r)
    ),

  getWishlists: () => authFetch('/api/wishlists').then((r) => parseJson<{ wishlists: WishlistDTO[] }>(r)),
  createWishlist: (name: string, isPublic = false) =>
    authFetch('/api/wishlists', { method: 'POST', body: JSON.stringify({ name, isPublic }) }).then((r) =>
      parseJson<{ wishlist: WishlistDTO }>(r)
    ),
  updateWishlist: (id: number, patch: { name?: string; isPublic?: boolean }) =>
    authFetch(`/api/wishlists/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) =>
      parseJson<{ wishlist: WishlistDTO }>(r)
    ),
  deleteWishlist: (id: number) =>
    authFetch(`/api/wishlists/${id}`, { method: 'DELETE' }).then((r) => parseJson<{ ok: boolean }>(r)),
  addWishlistItem: (wishlistId: number, productId: string) =>
    authFetch(`/api/wishlists/${wishlistId}/items`, { method: 'POST', body: JSON.stringify({ productId }) }).then((r) =>
      parseJson<{ item: { wishlistId: number; productId: string } }>(r)
    ),
  removeWishlistItem: (wishlistId: number, productId: string) =>
    authFetch(`/api/wishlists/${wishlistId}/items/${encodeURIComponent(productId)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),

  placeOrder: (payload: {
    customerName: string;
    mobile: string;
    email: string;
    street: string;
    city: string;
    state: string;
    pincode: string;
    paymentMethod: 'COD' | 'UPI';
    policyAcknowledged: true;
    note?: string;
    idempotencyKey?: string;
    items?: { productId: string; quantity: number; variant?: string }[];
  }) =>
    authFetch('/api/orders', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ order: OrderDTO; upiTransaction?: Record<string, unknown> | null }>(r)
    ),
  getOrders: () => authFetch('/api/orders').then((r) => parseJson<{ orders: OrderDTO[] }>(r)),
  cancelOrder: (id: string) =>
    authFetch(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' }).then((r) =>
      parseJson<{ ok: boolean; status: string }>(r)
    ),
  getInvoice: (id: string) =>
    authFetch(`/api/orders/${encodeURIComponent(id)}/invoice`).then((r) =>
      parseJson<{ invoiceNumber: string; issuedAt: string; seller: Record<string, string>; order: OrderDTO }>(r)
    ),

  submitReview: (payload: { productId: string; rating: number; title?: string; comment: string }) =>
    authFetch('/api/reviews', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ review: ReviewDTO }>(r)
    ),
  markReviewHelpful: (id: number) =>
    authFetch(`/api/reviews/${id}/helpful`, { method: 'POST' }).then((r) => parseJson<{ review: ReviewDTO }>(r)),

  getComplaints: () => authFetch('/api/complaints').then((r) => parseJson<{ complaints: ComplaintDTO[] }>(r)),
  submitComplaint: (payload: { orderId: string; reason: string; details: string }) =>
    authFetch('/api/complaints', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ complaint: ComplaintDTO }>(r)
    ),

  getMyReviews: () =>
    authFetch('/api/me/reviews').then((r) =>
      parseJson<{ reviews: (ReviewDTO & { productName: string; productImage: string })[] }>(r)
    ),
  getMySupport: () =>
    authFetch('/api/support').then((r) => parseJson<{ tickets: TicketDTO[] }>(r)),
  razorpayCreateOrder: (orderId: string) =>
    authFetch('/api/payments/razorpay/order', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    }).then((r) =>
      parseJson<{
        alreadyPaid?: boolean;
        orderId: string;
        razorpayOrderId: string;
        keyId: string;
        amountPaise: number;
        amountInr: number;
        currency: 'INR';
        mode: 'test' | 'live';
        customerName?: string;
        customerEmail?: string;
        customerPhone?: string;
        reused?: boolean;
        testModeWarning?: string;
      }>(r)
    ),
  razorpayCreateQr: (orderId: string) =>
    authFetch('/api/payments/razorpay/qr', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    }).then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const err = new Error((data as { error?: string }).error || `Request failed (${r.status})`) as Error & {
          code?: string;
          category?: string;
          details?: RazorpayErrorDetail;
        };
        err.code = (data as { code?: string }).code;
        err.category = (data as { category?: string }).category;
        err.details = (data as { details?: RazorpayErrorDetail }).details;
        throw err;
      }
      return data as {
        alreadyPaid?: boolean;
        qrId: string;
        orderId: string;
        razorpayOrderId?: string;
        imageUrl: string;
        imageContent?: string;
        amountPaise: number;
        amountInr: number;
        currency: 'INR';
        status: string;
        usage: string;
        type: string;
        fixedAmount: boolean;
        mode: 'test' | 'live';
        expiresAt: string;
        expiresAtEpochSec: number;
        reused?: boolean;
        testModeWarning?: string;
      };
    }),
  razorpayVerifyPayment: (payload: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    authFetch('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<RazorpayVerifyResponse>(r)),
  razorpayMarkFailed: (payload: {
    orderId: string;
    razorpayOrderId?: string;
    paymentId?: string;
    error: {
      code?: string;
      description?: string;
      source?: string;
      step?: string;
      reason?: string;
      method?: string;
      amount?: number;
      status?: string;
    };
  }) =>
    authFetch('/api/payments/razorpay/failed', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        paymentStatus: string;
        category: string;
        userMessage: string;
        recommendedActions: string[];
      }>(r)
    ),
  razorpayStatus: (orderId: string) =>
    authFetch(`/api/payments/razorpay/status/${encodeURIComponent(orderId)}`).then((r) =>
      parseJson<{
        orderId: string;
        status: string;
        paymentMethod: string;
        paymentStatus: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
        total: number;
        razorpayOrderId?: string;
        razorpayPaymentId?: string;
        mode: 'test' | 'live' | 'unset';
        orderMode?: 'test' | 'live' | 'unknown';
        modeMismatch?: boolean;
        qrId?: string;
        qrStatus?: string;
        qrExpiresAt?: string;
        lastError?: RazorpayErrorDetail | null;
        testModeWarning?: string;
      }>(r)
    ),

  // Direct UPI QR Payment APIs (Customer)
  upiConfig: () =>
    apiFetch('/api/payments/upi/config').then((r) =>
      parseJson<{
        enabled: boolean;
        configured: boolean;
        displayName: string;
        merchantName: string;
        description: string;
        instructions: string;
        verificationMode: 'manual_admin_verification' | 'provider_api';
      }>(r)
    ),
  upiOrderDetail: (orderId: string) =>
    authFetch(`/api/payments/upi/order/${encodeURIComponent(orderId)}`).then((r) =>
      parseJson<DirectUpiOrderDetailDTO>(r)
    ),
  upiSubmitUtr: (orderId: string, utrNumber: string, customerNote = '') =>
    authFetch(`/api/payments/upi/order/${encodeURIComponent(orderId)}/submit-utr`, {
      method: 'POST',
      body: JSON.stringify({ utrNumber, customerNote }),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        transaction: {
          id: string;
          txRef: string;
          utrNumber: string | null;
          paymentStatus: DirectUpiPaymentStatus;
          submittedAt: string | null;
        };
        orderStatus: string;
        message: string;
      }>(r)
    ),
  upiRetry: (orderId: string) =>
    authFetch(`/api/payments/upi/order/${encodeURIComponent(orderId)}/retry`, {
      method: 'POST',
    }).then((r) =>
      parseJson<{
        ok: boolean;
        transaction: DirectUpiOrderDetailDTO['transaction'];
        qrDataUrl: string;
      }>(r)
    ),

  getReferrals: () =>
    authFetch('/api/referrals').then((r) =>
      parseJson<{ referralCode: string; referredByCode?: string | null; referrals: { id: number; rewardStatus: string; rewardPoints: number; createdAt: string }[] }>(r)
    ),

  getNotifications: () =>
    authFetch('/api/notifications').then((r) => parseJson<{ notifications: NotificationDTO[] }>(r)),
  markNotificationRead: (id: number) =>
    authFetch(`/api/notifications/${id}/read`, { method: 'POST' }).then((r) => parseJson<{ ok: boolean }>(r)),

  // Admin
  adminSession: () =>
    authFetch('/api/admin/session').then((r) =>
      parseJson<{ authorized: boolean; email: string; name: string; role: 'super_admin' }>(r)
    ),
  adminOverview: () =>
    authFetch('/api/admin/overview').then((r) =>
      parseJson<{
        products: ProductDTO[];
        categories: CategoryDTO[];
        brands: BrandDTO[];
        orders: OrderDTO[];
        customers: UserDTO[];
        complaints: ComplaintDTO[];
        tickets: TicketDTO[];
        reviews: ReviewDTO[];
        questions: QuestionDTO[];
        suppliers: SupplierDTO[];
        banners: BannerDTO[];
        coupons: CouponDTO[];
        integrations: IntegrationFlags;
      }>(r)
    ),
  adminAnalytics: () =>
    authFetch('/api/admin/analytics').then((r) =>
      parseJson<{
        revenue: number;
        platformFees: number;
        refundsTotal: number;
        avgOrderValue: number;
        totalOrders: number;
        cancelledOrders: number;
        totalCustomers: number;
        lowStockCount: number;
        topSearches: { query: string; searches: number; avgResults: number }[];
        zeroResultSearches: { query: string; searches: number; avgResults: number }[];
        displayZeroActive?: boolean;
        reportingStartAt?: string | null;
        historical?: {
          revenue: number;
          platformFees: number;
          refundsTotal: number;
          totalOrders: number;
          totalCustomers: number;
        };
      }>(r)
    ),
  adminAuditLogs: () =>
    authFetch('/api/admin/audit-logs').then((r) =>
      parseJson<{ logs: { id: number; adminUid: string; action: string; entityType: string; entityId: string; createdAt: string }[] }>(r)
    ),
  adminSaveProduct: (payload: Partial<ProductDTO>, isEdit: boolean) =>
    authFetch(isEdit ? `/api/admin/products/${encodeURIComponent(payload.id!)}` : '/api/admin/products', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<{ product: ProductDTO }>(r)),
  adminDuplicateProduct: (id: string) =>
    authFetch(`/api/admin/products/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }).then((r) =>
      parseJson<{ product: ProductDTO }>(r)
    ),
  adminDeleteProduct: (id: string) =>
    authFetch(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminAdjustStock: (id: string, stock: number, reason?: string) =>
    authFetch(`/api/admin/products/${encodeURIComponent(id)}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ stock, reason }),
    }).then((r) => parseJson<{ product: ProductDTO }>(r)),
  adminSaveCategory: (payload: Partial<CategoryDTO>) =>
    authFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ category: CategoryDTO }>(r)
    ),
  adminDeleteCategory: (id: string) =>
    authFetch(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminSaveBrand: (payload: Partial<BrandDTO>) =>
    authFetch('/api/admin/brands', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ brand: BrandDTO }>(r)
    ),
  adminDeleteBrand: (id: string) =>
    authFetch(`/api/admin/brands/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminUpdateOrder: (id: string, patch: { status?: string; paymentStatus?: string; courier?: string; trackingId?: string; estimatedDelivery?: string }) =>
    authFetch(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }).then((r) =>
      parseJson<{ order: OrderDTO }>(r)
    ),
  adminDeleteOrder: (id: string) =>
    authFetch(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean; id: string }>(r)
    ),
  adminShiprocketCreate: (id: string) =>
    authFetch(`/api/admin/orders/${encodeURIComponent(id)}/shiprocket`, { method: 'POST' }).then((r) =>
      parseJson<{ ok: boolean; order: OrderDTO; shipmentId: number; trackingId: string; courier: string }>(r)
    ),
  adminRazorpayStatus: () =>
    authFetch('/api/admin/payments/razorpay/status').then((r) =>
      parseJson<RazorpayDiagResponse>(r)
    ),

  // Direct UPI QR Payment Settings & Verification APIs (Super Admin)
  adminUpiGetSettings: () =>
    authFetch('/api/admin/upi/settings').then((r) =>
      parseJson<{
        settings: DirectUpiSettingsDTO;
        configured: boolean;
        verificationMode: 'manual_admin_verification' | 'provider_api';
        providerConfigured: boolean;
      }>(r)
    ),
  adminUpiSaveSettings: (payload: Omit<DirectUpiSettingsDTO, 'updatedByUid' | 'updatedAt'>) =>
    authFetch('/api/admin/upi/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        settings: DirectUpiSettingsDTO;
        configured: boolean;
        verificationMode: 'manual_admin_verification' | 'provider_api';
      }>(r)
    ),
  adminUpiPreviewQr: (payload: {
    upiId: string;
    merchantName?: string;
    amount?: number;
    description?: string;
  }) =>
    authFetch('/api/admin/upi/preview-qr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        upiId: string;
        merchantName: string;
        amount: number;
        txRef: string;
        upiUri: string;
        qrDataUrl: string;
      }>(r)
    ),
  adminUpiTransactions: (params?: { status?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
    if (params?.search) sp.set('search', params.search);
    return authFetch(`/api/admin/upi/transactions?${sp.toString()}`).then((r) =>
      parseJson<{
        transactions: AdminUpiTransactionDTO[];
        counts: AdminUpiCountsDTO;
        verificationMode: 'manual_admin_verification' | 'provider_api';
      }>(r)
    );
  },
  adminUpiHistory: (txId: string) =>
    authFetch(`/api/admin/upi/transactions/${encodeURIComponent(txId)}/history`).then((r) =>
      parseJson<{ orderId: string; history: PaymentAuditEntryDTO[] }>(r)
    ),
  adminUpiSaveNotes: (txId: string, adminNotes: string) =>
    authFetch(`/api/admin/upi/transactions/${encodeURIComponent(txId)}/notes`, {
      method: 'PATCH',
      body: JSON.stringify({ adminNotes }),
    }).then((r) => parseJson<{ ok: boolean; transaction: AdminUpiTransactionDTO }>(r)),
  adminUpiVerify: (
    txId: string,
    payload: { bankCreditConfirmed: true; creditedAmount?: number; utrNumber?: string; notes?: string }
  ) =>
    authFetch(`/api/admin/upi/transactions/${encodeURIComponent(txId)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        transaction: AdminUpiTransactionDTO;
        orderStatus: string;
        paymentStatus: DirectUpiPaymentStatus;
      }>(r)
    ),
  adminUpiReject: (
    txId: string,
    payload: { reason: string; status?: 'PAYMENT_REJECTED' | 'PAYMENT_FAILED'; notes?: string }
  ) =>
    authFetch(`/api/admin/upi/transactions/${encodeURIComponent(txId)}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{
        ok: boolean;
        transaction: AdminUpiTransactionDTO;
        orderStatus: string;
        paymentStatus: DirectUpiPaymentStatus;
      }>(r)
    ),
  adminSaveBanner: (payload: Partial<BannerDTO>) =>
    authFetch('/api/admin/banners', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ banner: BannerDTO }>(r)
    ),
  adminDeleteBanner: (id: string) =>
    authFetch(`/api/admin/banners/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminSaveSupplier: (payload: Partial<SupplierDTO>) =>
    authFetch('/api/admin/suppliers', { method: 'POST', body: JSON.stringify(payload) }).then((r) =>
      parseJson<{ supplier: SupplierDTO }>(r)
    ),
  adminDeleteSupplier: (id: string) =>
    authFetch(`/api/admin/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminModerateReview: (id: number, status: 'Approved' | 'Hidden', adminReply?: string) =>
    authFetch(`/api/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ status, adminReply }) }).then((r) =>
      parseJson<{ review: ReviewDTO }>(r)
    ),
  adminDeleteReview: (id: number) =>
    authFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' }).then((r) => parseJson<{ ok: boolean }>(r)),
  adminAnswerQuestion: (id: number, answer: string) =>
    authFetch(`/api/admin/questions/${id}`, { method: 'PATCH', body: JSON.stringify({ answer }) }).then((r) =>
      parseJson<{ question: QuestionDTO }>(r)
    ),
  adminUpdateComplaint: (id: string, status: string, refundAmount: number) =>
    authFetch(`/api/admin/complaints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, refundAmount }),
    }).then((r) => parseJson<{ complaint: ComplaintDTO }>(r)),
  adminDeleteComplaint: (id: string) =>
    authFetch(`/api/admin/complaints/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminUpdateTicket: (id: string, status: string, adminReply: string) =>
    authFetch(`/api/admin/support/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminReply }),
    }).then((r) => parseJson<{ ticket: TicketDTO }>(r)),
  adminDeleteTicket: (id: string) =>
    authFetch(`/api/admin/support/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminUpdateCustomerStatus: (id: number, status: 'Active' | 'Suspended') =>
    authFetch(`/api/admin/customers/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }).then((r) =>
      parseJson<{ customer: UserDTO }>(r)
    ),
  adminSaveSetting: (key: 'brand' | 'homepage' | 'website', value: Record<string, unknown>) =>
    authFetch(`/api/admin/settings/${key}`, { method: 'PUT', body: JSON.stringify(value) }).then((r) =>
      parseJson<{ key: string; value: Record<string, unknown> }>(r)
    ),
  adminBroadcast: (title: string, message: string) =>
    authFetch('/api/admin/notifications/broadcast', { method: 'POST', body: JSON.stringify({ title, message }) }).then((r) =>
      parseJson<{ notification: NotificationDTO }>(r)
    ),
  adminClearNotifications: () =>
    authFetch('/api/admin/notifications/clear', { method: 'POST' }).then((r) =>
      parseJson<{ ok: boolean }>(r)
    ),
  adminCleanSlate: (payload: {
    confirm: 'RESET' | 'RESET ALL';
    orders?: boolean;
    banners?: boolean;
    suppliers?: boolean;
    coupons?: boolean;
    support?: boolean;
    notificationsAndLogs?: boolean;
    imports?: boolean;
    catalog?: boolean;
    auditLogs?: boolean;
    resetDashboardFilters?: boolean;
  }) =>
    authFetch('/api/admin/clean-slate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<{ ok: boolean; cleared: Record<string, boolean> }>(r)),
  adminCatalogAiOrganize: (payload: { rawText: string; currentTitle?: string }) =>
    authFetch('/api/admin/catalog/ai-organize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<{ ok: boolean; organized: AiOrganizedResponseDTO }>(r)),
  adminExportOrdersCsv: async () => {
    const res = await authFetch('/api/admin/export/orders.csv');
    if (!res.ok) throw new Error('Failed to export orders CSV');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyraan-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // Smart Product Importer (Admin only)
  importSources: () =>
    authFetch('/api/admin/import/sources').then((r) =>
      parseJson<{
        sources: ImportSourceDTO[];
        envStatus: { geminiAiFormattingConfigured: boolean; amazonPaApiConfigured: boolean };
        storageBackend: string;
      }>(r)
    ),
  importFromUrl: (url: string, sync = false) =>
    authFetch('/api/admin/import/url', {
      method: 'POST',
      body: JSON.stringify({ url, sync }),
    }).then((r) => parseJson<ImportJobDetailDTO>(r)),
  importBulkUrls: (urls: string[]) =>
    authFetch('/api/admin/import/bulk', {
      method: 'POST',
      body: JSON.stringify({ urls }),
    }).then((r) =>
      parseJson<{
        batchId: string;
        queuedCount: number;
        jobIds: string[];
        rejected: { url: string; reason: string }[];
      }>(r)
    ),
  importJobs: (params?: { status?: string; batchId?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.batchId) sp.set('batchId', params.batchId);
    if (params?.limit) sp.set('limit', String(params.limit));
    return authFetch(`/api/admin/import/jobs?${sp.toString()}`).then((r) =>
      parseJson<{ jobs: ImportJobSummaryDTO[] }>(r)
    );
  },
  importJobDetail: (id: string) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}`).then((r) =>
      parseJson<ImportJobDetailDTO>(r)
    ),
  importRetry: (id: string) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
    }).then((r) => parseJson<ImportJobDetailDTO>(r)),
  importSaveDraft: (id: string, payload: Record<string, unknown>) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<ImportJobDetailDTO>(r)),
  importAddImage: (
    id: string,
    payload: { base64Data?: string; imageUrl?: string; altText?: string; variantLabel?: string }
  ) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}/images`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<{ image: ImportImageDTO; deduplicated: boolean }>(r)),
  importRemoveImage: (id: string, imageId: number) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}/images/${imageId}`, {
      method: 'DELETE',
    }).then((r) => parseJson<{ ok: boolean; activeCount: number }>(r)),
  importPublish: (
    id: string,
    payload: {
      vyraanMrp: number;
      vyraanPrice: number;
      vyraanStock: number;
      rightsConfirmed: boolean;
      notes?: string;
      status?: 'Published' | 'Draft';
    }
  ) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => parseJson<{ product: ProductDTO }>(r)),
  importBulkPublish: (importIds: string[], rightsConfirmed: boolean) =>
    authFetch('/api/admin/import/bulk/publish', {
      method: 'POST',
      body: JSON.stringify({ importIds, rightsConfirmed }),
    }).then((r) =>
      parseJson<{ results: { importId: string; ok: boolean; productId?: string; error?: string }[] }>(r)
    ),
  importDeleteJob: (id: string) =>
    authFetch(`/api/admin/import/jobs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).then((r) => parseJson<{ ok: boolean }>(r)),

  // =========================================================================
  // VYRAAN 6.0 — Multi-Image Media Upload & Advanced Catalog APIs
  // =========================================================================
  adminMediaConfig: () =>
    authFetch('/api/admin/media/config').then((r) => parseJson<MediaConfigDTO>(r)),

  adminUploadMediaFile: (
    file: File,
    options: { altText?: string; onProgress?: (pct: number) => void; signal?: AbortSignal } = {}
  ): Promise<UploadedMediaDTO> => {
    return new Promise((resolve, reject) => {
      import('../lib/firebase')
        .then(async ({ auth }) => {
          await auth.authStateReady();
          const user = auth.currentUser;
          if (!user) return reject(new Error('Please sign in first.'));
          const token = await user.getIdToken();

          const xhr = new XMLHttpRequest();
          const params = new URLSearchParams({
            filename: file.name || 'image',
            altText: options.altText || '',
          });
          xhr.open('POST', `/api/admin/media/upload?${params.toString()}`, true);
          xhr.withCredentials = true;
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
          xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || 'image'));

          if (options.signal) {
            if (options.signal.aborted) {
              return reject(new Error('Upload cancelled.'));
            }
            options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
          }

          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && options.onProgress) {
              options.onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
            }
          };

          xhr.onerror = () => reject(new Error('Network error while uploading image.'));
          xhr.onabort = () => reject(new Error('Upload cancelled.'));
          xhr.onload = () => {
            try {
              const data = JSON.parse(xhr.responseText || '{}');
              if (xhr.status >= 200 && xhr.status < 300) {
                options.onProgress?.(100);
                resolve(data as UploadedMediaDTO);
              } else {
                reject(new Error(data.error || `Upload failed (HTTP ${xhr.status}).`));
              }
            } catch {
              reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
            }
          };
          xhr.send(file);
        })
        .catch(reject);
    });
  },

  adminDeleteMedia: (id: string) =>
    authFetch(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) =>
      parseJson<{ ok: boolean; retained?: boolean }>(r)
    ),

  adminCatalogList: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return authFetch(`/api/admin/catalog/products?${qs.toString()}`).then((r) =>
      parseJson<{
        products: AdminCatalogProductDTO[];
        total: number;
        page: number;
        limit: number;
        genderCounts?: { all: number; men: number; women: number; unisex: number };
      }>(r)
    );
  },

  adminCatalogAnalytics: () =>
    authFetch('/api/admin/catalog/products/analytics').then((r) =>
      parseJson<AdminCatalogAnalyticsDTO>(r)
    ),

  adminCatalogProductFull: (id: string) =>
    authFetch(`/api/admin/catalog/products/${encodeURIComponent(id)}/full`).then((r) =>
      parseJson<AdminProductFullDTO>(r)
    ),

  adminCatalogSaveProduct: (payload: Record<string, unknown>, isEdit: boolean, id?: string) =>
    authFetch(
      isEdit && id
        ? `/api/admin/catalog/products/${encodeURIComponent(id)}`
        : '/api/admin/catalog/products',
      {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      }
    ).then((r) => parseJson<AdminProductFullDTO>(r)),

  adminCatalogBulkAction: (payload: {
    productIds: string[];
    action: 'publish' | 'unpublish' | 'archive' | 'delete' | 'set_category' | 'set_gender' | 'set_discount' | 'set_stock';
    categoryId?: string;
    gender?: 'men' | 'women' | 'unisex';
    discountPercent?: number;
    stock?: number;
    reason?: string;
  }) =>
    authFetch('/api/admin/catalog/products/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) =>
      parseJson<{ ok: boolean; affected: number; skipped: string[]; message: string }>(r)
    ),

  adminCatalogAdjustStock: (id: string, mode: 'set' | 'delta', value: number, reason: string) =>
    authFetch(`/api/admin/catalog/products/${encodeURIComponent(id)}/stock-adjust`, {
      method: 'POST',
      body: JSON.stringify({ mode, value, reason }),
    }).then((r) => parseJson<{ ok: boolean; stock: number; delta: number }>(r)),

  trackProductEvent: (id: string, event: 'view' | 'cart_add') => {
    fetch(`/api/products/${encodeURIComponent(id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
    }).catch(() => {});
  },
};

export interface MediaConfigDTO {
  maxFileSizeMB: number;
  maxFileSizeBytes: number;
  maxImagesPerProduct: number;
  hardMaxImagesPerProduct: number;
  allowedMimeTypes: string[];
  allowedExtensions: string[];
}

export interface UploadedMediaDTO {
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
  filename: string;
  altText: string;
}

export interface ProductImageItemDTO {
  id?: number;
  mediaAssetId?: string | null;
  publicUrl: string;
  thumbnailUrl: string;
  sourceUrl?: string;
  altText: string;
  imageType: string;
  variantLabel: string;
  sortOrder: number;
  isMain: boolean;
  filename?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
}

export interface ProductVariantItemDTO {
  id?: number;
  sku: string;
  label: string;
  color: string;
  colorHex: string;
  size: string;
  fabric: string;
  style: string;
  model: string;
  material: string;
  dimensions: string;
  weight: string;
  imageUrl: string;
  price: number | null;
  compareAtPrice: number | null;
  priceDelta: number;
  stock: number;
  barcode: string;
  available: boolean;
  status: 'Active' | 'Inactive';
}

export interface ProductMetaDTO {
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
}

export interface AiOrganizedResponseDTO {
  name: string;
  brand: string;
  gender: 'men' | 'women' | 'unisex';
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  suggestedSubcategory: string;
  productType: string;
  mrp: number | null;
  price: number | null;
  shortDescription: string;
  purchasableColors: string[];
  designColors: string[];
  sizes: string[];
  sizeChart: {
    unit?: string;
    columns: string[];
    rows: { size: string; values: Record<string, string> }[];
  } | null;
  fabric: string;
  material: string;
  pattern: string;
  fitType: string;
  sleeveType: string;
  neckType: string;
  occasion: string;
  style: string;
  design: string;
  highlights: string[];
  keyFeatures: string[];
  specs: { label: string; value: string }[];
  packageContents: string;
  washCare: string;
  countryOfOrigin: string;
  manufacturer: string;
  manufacturerAddress: string;
  weight: string;
  formattedSections: {
    overview?: string;
    highlights?: string[];
    detailedDescription?: string;
    fabricAndMaterial?: string;
    colorInfo?: string;
    sizeInfo?: string;
    packageContents?: string;
    washCare?: string;
    additionalInfo?: string;
  };
  tags: string[];
  keywords: string[];
  reviewNotes: string[];
  organizedAt: string;
}

export interface AdminCatalogProductDTO extends Omit<ProductDTO, 'status'> {
  barcode?: string;
  costPrice?: number;
  taxPercent: number;
  categoryName: string;
  brandName: string;
  lowStockThreshold: number;
  imageCount: number;
  variantCount: number;
  unitsSold: number;
  revenue: number;
  views: number;
  cartAdds: number;
  meta: ProductMetaDTO;
  status: 'Published' | 'Draft' | 'Scheduled' | 'Archived';
}

export interface AdminCatalogAnalyticsDTO {
  totalProducts: number;
  publishedCount: number;
  draftCount: number;
  scheduledCount: number;
  archivedCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalUnitsSold: number;
  totalRevenue: number;
  totalViews: number;
  totalCartAdds: number;
  bestPerformers: {
    id: string;
    name: string;
    sku: string;
    image: string;
    price: number;
    stock: number;
    unitsSold: number;
    revenue: number;
    views: number;
    conversionRate: number | null;
  }[];
  lowConverting: {
    id: string;
    name: string;
    sku: string;
    image: string;
    views: number;
    unitsSold: number;
  }[];
  lowStockItems: {
    id: string;
    name: string;
    sku: string;
    stock: number;
    lowStockThreshold: number;
  }[];
}

export interface AdminProductFullDTO {
  product: ProductDTO & {
    barcode?: string;
    costPrice?: number;
    taxPercent?: number;
    status: 'Published' | 'Draft' | 'Scheduled' | 'Archived';
  };
  images: ProductImageItemDTO[];
  variantRecords: ProductVariantItemDTO[];
  specifications: { id?: number; groupName: string; label: string; value: string }[];
  inventory: { productId: string; quantity: number; reserved: number; lowStockThreshold: number } | null;
  meta: ProductMetaDTO;
  stockMovements?: { id: number; delta: number; reason: string; adminUid: string; createdAt: string }[];
  analytics?: {
    unitsSold: number;
    revenue: number;
    views: number;
    cartAdds: number;
    conversionRate: number | null;
  };
}

