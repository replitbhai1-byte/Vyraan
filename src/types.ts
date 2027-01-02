export type ArtworkKey =
  | 'overshirt'
  | 'knitwear'
  | 'belt'
  | 'tote'
  | 'magsafe-case'
  | 'gan-charger'
  | 'usb-cable'
  | 'earbuds'
  | 'carafe-set'
  | 'brass-ladle'
  | 'glass-canister'
  | 'desk-lamp';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_REVIEW'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export type UpiPaymentStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REJECTED';

export type PaymentMethod = 'COD' | 'UPI' | 'Razorpay';

export type StylePreference = 'men' | 'women';
export type ProductGender = 'men' | 'women' | 'unisex';

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoUrl?: string;
  active: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  subcategories: string[];
  featured: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  subcategory: string;
  mrp: number;
  price: number;
  stock: number;
  status: 'Published' | 'Draft';
  image: string;
  gallery?: string[];
  videoUrl?: string;
  artworkKey?: ArtworkKey;
  featured: boolean;
  trending: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  variants?: string[];
  specs?: { label: string; value: string }[];
  rating: number;
  reviewCount: number;
  brandId?: string | null;
  brandName?: string;
  brandSlug?: string;
  shortDescription?: string;
  highlights?: string[];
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
  colors?: string[];
  sizes?: string[];
  material?: string;
  warrantyInfo?: string;
  priceDrop?: boolean;
  clearance?: boolean;
  gender?: ProductGender;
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
  createdAt: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
  variant?: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  name: string;
  mobile: string;
  email: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface OrderItem {
  productId: string | null;
  name: string;
  price: number;
  quantity: number;
  variant?: string;
  image: string;
  artworkKey?: ArtworkKey;
}

export interface Order {
  id: string;
  customerId: string;
  customerName: string;
  mobile: string;
  email: string;
  address: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shipping: number;
  platformFee: number;
  total: number;
  policyAcknowledged?: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus?:
    | 'Pending'
    | 'Paid'
    | 'Failed'
    | 'Refunded'
    | 'AWAITING_PAYMENT'
    | 'PENDING_VERIFICATION'
    | 'PAID'
    | 'PAYMENT_FAILED'
    | 'PAYMENT_REJECTED';
  taxAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  upiRef?: string;
  upiTxnId?: string;
  legacyOrderId?: string;
  legacyPaymentId?: string;
  status: OrderStatus;
  trackingId?: string;
  courier?: string;
  estimatedDelivery?: string;
  forwardingStatus?: 'Not Forwarded' | 'Queued (Demo)' | 'Forwarded (Demo)';
  createdAt: string;
  note?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  mobile: string;
  city: string;
  state: string;
  joinedAt: string;
  addresses: SavedAddress[];
  status?: 'Active' | 'Suspended';
  stylePreference?: StylePreference | null;
  isDemoAccount?: boolean;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  productName: string;
  type: 'Return' | 'Refund';
  reason: string;
  amount: number;
  status: 'Requested' | 'Approved' | 'Refunded' | 'Rejected';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  orderId?: string | null;
  adminReply?: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount?: number | null;
  validUntil?: string | null;
  description: string;
  active: boolean;
}

export interface Review {
  id: string;
  productId: string;
  customerName: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase?: boolean;
  helpfulCount?: number;
  adminReply?: string;
  date: string;
  status: 'Approved' | 'Hidden';
}

export interface ProductQuestion {
  id: string;
  productId: string;
  customerName: string;
  question: string;
  answer: string;
  answeredBy?: string;
  date: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetCategory: string;
  image: string;
  active: boolean;
  placement: 'Offer Split' | 'Mid Banner';
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  supplierProductId: string;
  linkedProductId: string;
  supplierCost: number;
  sellingPrice: number;
  deliveryTime: string;
  inventoryStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  forwardingStatus: 'Manual' | 'Ready (Demo)' | 'Forwarded (Demo)';
  trackingId: string;
  status: 'Active' | 'Pending Review' | 'Paused';
}

export interface BrandSettings {
  name: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  instagram: string;
  facebook: string;
  twitter: string;
  youtube: string;
}

export interface HomepageSettings {
  announcementText: string;
  showAnnouncement: boolean;
  heroEyebrow: string;
  heroHeading: string;
  heroSubheading: string;
  heroCtaLabel: string;
  heroImage: string;
  showCategories: boolean;
  showTrending: boolean;
  showBestSellers: boolean;
  showNewArrivals: boolean;
  showOffers: boolean;
  showFeaturedCollections: boolean;
  showWhyVyraan: boolean;
  showNewsletter: boolean;
  sectionOrder?: string[];
}

export interface WebsiteSettings {
  freeShippingThreshold: number;
  flatShippingFee: number;
  platformFeeEnabled: boolean;
  platformFeeAmount: number;
  returnPolicyHeadline: string;
  returnPolicySummary: string;
  enableCOD: boolean;
  showDemoBanner: boolean;
  gstNote: string;
  footerCopyright?: string;
  footerDescription?: string;
  footerPaymentNote?: string;
  askAiEnabled?: boolean;
  askAiTitle?: string;
  askAiGreeting?: string;
  askAiPlaceholder?: string;
  mobileBottomNavEnabled?: boolean;
  supportWidgetEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  dashboardDisplayZero?: boolean;
  dashboardReportingStartAt?: string | null;
}

export interface DemoSession {
  customer: Customer | null;
  isAdmin: boolean;
  adminEmail?: string;
}

export interface StoreState {
  categories: Category[];
  brands: Brand[];
  products: Product[];
  orders: Order[];
  customers: Customer[];
  returns: ReturnRequest[];
  tickets: SupportTicket[];
  coupons: Coupon[];
  reviews: Review[];
  questions: ProductQuestion[];
  banners: Banner[];
  suppliers: Supplier[];
  cart: CartItem[];
  wishlist: string[];
  recentlyViewed: string[];
  brand: BrandSettings;
  homepage: HomepageSettings;
  website: WebsiteSettings;
  session: DemoSession;
}

export type AdminSection =
  | 'overview'
  | 'ask-ai'
  | 'products'
  | 'categories'
  | 'brands'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'banners'
  | 'homepage'
  | 'reviews'
  | 'questions'
  | 'returns'
  | 'refunds'
  | 'support'
  | 'notifications'
  | 'reports'
  | 'suppliers'
  | 'platform-fee'
  | 'upi-payments'
  | 'upi-settings'
  | 'razorpay-payments'
  | 'return-policy'
  | 'website-settings'
  | 'brand-settings'
  | 'audit-logs'
  | 'admin-profile';

export type StorefrontRoute =
  | { view: 'home' }
  | {
      view: 'shop';
      category?: string;
      subcategory?: string;
      brand?: string;
      query?: string;
      collection?: string;
      gender?: ProductGender;
    }
  | { view: 'product'; productId: string }
  | { view: 'cart' }
  | { view: 'checkout' }
  | { view: 'order-confirmation'; orderId: string }
  | {
      view: 'account';
      tab?:
        | 'profile'
        | 'orders'
        | 'wishlist'
        | 'addresses'
        | 'returns'
        | 'reviews'
        | 'support'
        | 'notifications'
        | 'settings';
    }
  | { view: 'track-order'; orderId?: string }
  | { view: 'support' }
  | { view: 'return-policy' }
  | { view: 'about' }
  | { view: 'contact' }
  | { view: 'privacy' }
  | { view: 'terms' }
  | { view: 'admin'; section?: AdminSection };
