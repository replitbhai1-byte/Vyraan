import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    phone: text('phone').default(''),
    avatarUrl: text('avatar_url').default(''),
    role: text('role').notNull().default('customer'), // 'customer' | 'super_admin'
    emailVerified: boolean('email_verified').notNull().default(false),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    rewardPoints: integer('reward_points').notNull().default(0),
    loyaltyTier: text('loyalty_tier').notNull().default('Silver'), // Silver | Gold | Platinum
    referralCode: text('referral_code').notNull().unique(),
    referredByCode: text('referred_by_code'),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(true),
    stylePreference: text('style_preference'), // 'men' | 'women' | null
    status: text('status').notNull().default('Active'), // Active | Suspended
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('users_email_idx').on(t.email)]
);

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  image: text('image').notNull().default(''),
  subcategories: jsonb('subcategories').$type<string[]>().notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  logoUrl: text('logo_url').default(''),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    sku: text('sku').notNull().unique(),
    barcode: text('barcode').default(''),
    description: text('description').notNull().default(''),
    highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
    categoryId: text('category_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    brandId: text('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    subcategory: text('subcategory').notNull().default('General'),
    mrp: integer('mrp').notNull(),
    price: integer('price').notNull(),
    costPrice: integer('cost_price').notNull().default(0),
    taxPercent: numeric('tax_percent', { precision: 5, scale: 2 }).notNull().default('18.00'),
    stock: integer('stock').notNull().default(0),
    warrantyInfo: text('warranty_info').default(''),
    shortDescription: text('short_description').default(''),
    keyFeatures: jsonb('key_features').$type<string[]>().notNull().default([]),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    keywords: jsonb('keywords').$type<string[]>().notNull().default([]),
    model: text('model').default(''),
    manufacturer: text('manufacturer').default(''),
    countryOfOrigin: text('country_of_origin').default(''),
    careInstructions: text('care_instructions').default(''),
    packageContents: text('package_contents').default(''),
    dimensions: text('dimensions').default(''),
    weight: text('weight').default(''),
    shippingInfo: text('shipping_info').default(''),
    sourceUrl: text('source_url').default(''),
    importId: text('import_id').default(''),
    image: text('image').notNull().default(''),
    gallery: jsonb('gallery').$type<string[]>().notNull().default([]),
    videoUrl: text('video_url').default(''),
    artworkKey: text('artwork_key').default(''),
    variants: jsonb('variants').$type<string[]>().notNull().default([]),
    colors: jsonb('colors').$type<string[]>().notNull().default([]),
    sizes: jsonb('sizes').$type<string[]>().notNull().default([]),
    material: text('material').default(''),
    specs: jsonb('specs').$type<{ label: string; value: string }[]>().notNull().default([]),
    rating: numeric('rating', { precision: 3, scale: 2 }).notNull().default('0.00'),
    reviewCount: integer('review_count').notNull().default(0),
    featured: boolean('featured').notNull().default(false),
    trending: boolean('trending').notNull().default(false),
    bestSeller: boolean('best_seller').notNull().default(false),
    newArrival: boolean('new_arrival').notNull().default(false),
    priceDrop: boolean('price_drop').notNull().default(false),
    clearance: boolean('clearance').notNull().default(false),
    gender: text('gender').notNull().default('unisex'), // 'men' | 'women' | 'unisex'
    status: text('status').notNull().default('Published'), // Published | Draft | Archived
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('products_category_idx').on(t.categoryId),
    index('products_brand_idx').on(t.brandId),
    index('products_status_idx').on(t.status),
    index('products_gender_idx').on(t.gender),
  ]
);

export const suppliers = pgTable('suppliers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  contactName: text('contact_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  websiteUrl: text('website_url').default(''),
  city: text('city').notNull().default(''),
  notes: text('notes').default(''),
  leadTimeDays: integer('lead_time_days').notNull().default(5),
  status: text('status').notNull().default('Active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  productId: text('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  adminUid: text('admin_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  email: text('email').notNull(),
  street: text('street').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variant: text('variant').notNull().default(''),
    quantity: integer('quantity').notNull().default(1),
    savedForLater: boolean('saved_for_later').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('cart_user_prod_var_idx').on(t.userId, t.productId, t.variant, t.savedForLater)]
);

export const wishlists = pgTable('wishlists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull().default('My Wishlist'),
  shareToken: text('share_token').notNull().unique(),
  isPublic: boolean('is_public').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: serial('id').primaryKey(),
    wishlistId: integer('wishlist_id')
      .references(() => wishlists.id, { onDelete: 'cascade' })
      .notNull(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    notifyPriceDrop: boolean('notify_price_drop').notNull().default(false),
    notifyBackInStock: boolean('notify_back_in_stock').notNull().default(false),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('wish_item_unique_idx').on(t.wishlistId, t.productId)]
);

export const coupons = pgTable('coupons', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  type: text('type').notNull().default('percent'), // percent | flat
  value: integer('value').notNull(),
  minOrder: integer('min_order').notNull().default(0),
  maxDiscount: integer('max_discount'),
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  description: text('description').notNull().default(''),
  validUntil: timestamp('valid_until'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    customerName: text('customer_name').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email').notNull(),
    addressJson: jsonb('address_json')
      .$type<{ street: string; city: string; state: string; pincode: string }>()
      .notNull(),
    subtotal: integer('subtotal').notNull(),
    discount: integer('discount').notNull().default(0),
    couponCode: text('coupon_code'),
    shipping: integer('shipping').notNull().default(0),
    platformFee: integer('platform_fee').notNull().default(10),
    taxAmount: integer('tax_amount').notNull().default(0),
    total: integer('total').notNull(),
    paymentMethod: text('payment_method').notNull(), // COD | Razorpay
    paymentStatus: text('payment_status').notNull().default('Pending'), // Pending | Paid | Failed | Refunded
    razorpayOrderId: text('razorpay_order_id'),
    razorpayPaymentId: text('razorpay_payment_id'),
    status: text('status').notNull().default('Pending'), // Pending | Confirmed | Processing | Packed | Shipped | Out for Delivery | Delivered | Cancelled
    courier: text('courier').default(''),
    trackingId: text('tracking_id').default(''),
    estimatedDelivery: text('estimated_delivery').default(''),
    policyAcknowledged: boolean('policy_acknowledged').notNull().default(false),
    note: text('note').default(''),
    idempotencyKey: text('idempotency_key').unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('orders_user_idx').on(t.userId), index('orders_status_idx').on(t.status)]
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  name: text('name').notNull(),
  sku: text('sku').notNull().default(''),
  price: integer('price').notNull(),
  quantity: integer('quantity').notNull(),
  variant: text('variant').default(''),
  image: text('image').default(''),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: text('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').default(''),
  comment: text('comment').notNull(),
  verifiedPurchase: boolean('verified_purchase').notNull().default(false),
  helpfulCount: integer('helpful_count').notNull().default(0),
  status: text('status').notNull().default('Approved'), // Approved | Hidden
  adminReply: text('admin_reply').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productQuestions = pgTable('product_questions', {
  id: serial('id').primaryKey(),
  productId: text('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  question: text('question').notNull(),
  answer: text('answer').default(''),
  answeredBy: text('answered_by').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const complaints = pgTable('complaints', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reason: text('reason').notNull(), // Defective | Damaged | Wrong Item | Counterfeit | Materially Different
  details: text('details').notNull(),
  status: text('status').notNull().default('Requested'), // Requested | Under Review | Approved | Refunded | Rejected
  refundAmount: integer('refund_amount').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  topic: text('topic').notNull(),
  message: text('message').notNull(),
  orderId: text('order_id'),
  status: text('status').notNull().default('Open'), // Open | In Progress | Resolved | Closed
  adminReply: text('admin_reply').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rewardTransactions = pgTable('reward_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  points: integer('points').notNull(),
  type: text('type').notNull(), // EARN | REDEEM | BONUS | REFERRAL | EXPIRE
  reason: text('reason').notNull(),
  orderId: text('order_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const referrals = pgTable('referrals', {
  id: serial('id').primaryKey(),
  referrerUserId: integer('referrer_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  referredUserId: integer('referred_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  referralCode: text('referral_code').notNull(),
  rewardStatus: text('reward_status').notNull().default('Pending'), // Pending | Awarded | Blocked
  rewardPoints: integer('reward_points').notNull().default(100),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  category: text('category').notNull().default('order'), // order | offer | reward | security | system
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  ctaLabel: text('cta_label').notNull().default('Shop Now'),
  targetCategory: text('target_category').notNull().default('all'),
  placement: text('placement').notNull().default('Offer Split'),
  image: text('image').notNull().default(''),
  endsAt: timestamp('ends_at'),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
});

export const searchLogs = pgTable('search_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  query: text('query').notNull(),
  resultsCount: integer('results_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  adminUid: text('admin_uid').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default(''),
  details: jsonb('details').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// =========================================================================
// SMART PRODUCT IMPORTER & PERMANENT MEDIA STORAGE TABLES
// =========================================================================

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: text('id').primaryKey(),
    sha256: text('sha256').notNull(),
    variant: text('variant').notNull().default('main'), // main | thumb
    mimeType: text('mime_type').notNull(),
    width: integer('width').notNull().default(0),
    height: integer('height').notNull().default(0),
    sizeBytes: integer('size_bytes').notNull().default(0),
    dataBase64: text('data_base64').notNull(),
    sourceUrl: text('source_url').default(''),
    altText: text('alt_text').default(''),
    parentAssetId: text('parent_asset_id'),
    uploadedByUid: text('uploaded_by_uid').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('media_assets_sha_variant_idx').on(t.sha256, t.variant),
    index('media_assets_parent_idx').on(t.parentAssetId),
  ]
);

export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    mediaAssetId: text('media_asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    publicUrl: text('public_url').notNull(),
    thumbnailUrl: text('thumbnail_url').default(''),
    sourceUrl: text('source_url').default(''),
    altText: text('alt_text').default(''),
    imageType: text('image_type').notNull().default('gallery'), // main | front | back | side | detail | lifestyle | variant | gallery
    variantLabel: text('variant_label').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isMain: boolean('is_main').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_images_prod_idx').on(t.productId)]
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').default(''),
    label: text('label').notNull(),
    color: text('color').default(''),
    size: text('size').default(''),
    model: text('model').default(''),
    material: text('material').default(''),
    dimensions: text('dimensions').default(''),
    weight: text('weight').default(''),
    imageUrl: text('image_url').default(''),
    specs: jsonb('specs').$type<{ label: string; value: string }[]>().notNull().default([]),
    priceDelta: integer('price_delta').notNull().default(0),
    stock: integer('stock').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_variants_prod_idx').on(t.productId)]
);

export const productSpecifications = pgTable(
  'product_specifications',
  {
    id: serial('id').primaryKey(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    groupName: text('group_name').notNull().default('General'),
    label: text('label').notNull(),
    value: text('value').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('product_specs_prod_idx').on(t.productId)]
);

export const inventory = pgTable('inventory', {
  productId: text('product_id')
    .primaryKey()
    .references(() => products.id, { onDelete: 'cascade' }),
  quantity: integer('quantity').notNull().default(0),
  reserved: integer('reserved').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(10),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productCategories = pgTable(
  'product_categories',
  {
    id: serial('id').primaryKey(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: text('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    subcategory: text('subcategory').notNull().default('General'),
    isPrimary: boolean('is_primary').notNull().default(true),
  },
  (t) => [uniqueIndex('product_categories_unique_idx').on(t.productId, t.categoryId)]
);

export const productImportSources = pgTable('product_import_sources', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  domains: jsonb('domains').$type<string[]>().notNull().default([]),
  adapterType: text('adapter_type').notNull(), // shopify_json | woocommerce_json | structured_html | marketplace_api | supplier_feed
  priority: integer('priority').notNull().default(50),
  supportStatus: text('support_status').notNull().default('active'), // active | limited | requires_api
  extractionMethod: text('extraction_method').notNull(),
  notes: text('notes').notNull().default(''),
  requiresEnvKeys: jsonb('requires_env_keys').$type<string[]>().notNull().default([]),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productImports = pgTable(
  'product_imports',
  {
    id: text('id').primaryKey(),
    batchId: text('batch_id').default(''),
    sourceUrl: text('source_url').notNull(),
    normalizedUrl: text('normalized_url').notNull(),
    domain: text('domain').notNull().default(''),
    sourceId: text('source_id').references(() => productImportSources.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('queued'), // queued | processing | completed | partial | failed | published
    currentStage: text('current_stage').notNull().default('Validating URL'),
    progressPercent: integer('progress_percent').notNull().default(0),
    extractionMethod: text('extraction_method').default(''),
    extractedFieldsCount: integer('extracted_fields_count').notNull().default(0),
    missingFields: jsonb('missing_fields').$type<string[]>().notNull().default([]),
    imageCount: integer('image_count').notNull().default(0),
    failedImageCount: integer('failed_image_count').notNull().default(0),
    aiFormatted: boolean('ai_formatted').notNull().default(false),
    rightsConfirmed: boolean('rights_confirmed').notNull().default(false),
    importedByUid: text('imported_by_uid').notNull(),
    importedByEmail: text('imported_by_email').notNull().default(''),
    publishedProductId: text('published_product_id').references(() => products.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at'),
    errorSummary: text('error_summary').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('product_imports_status_idx').on(t.status),
    index('product_imports_batch_idx').on(t.batchId),
    index('product_imports_created_idx').on(t.createdAt),
  ]
);

export const importedProductData = pgTable('imported_product_data', {
  importId: text('import_id')
    .primaryKey()
    .references(() => productImports.id, { onDelete: 'cascade' }),
  title: text('title').default(''),
  brand: text('brand').default(''),
  model: text('model').default(''),
  sku: text('sku').default(''),
  barcode: text('barcode').default(''),
  shortDescription: text('short_description').default(''),
  fullDescription: text('full_description').default(''),
  highlights: jsonb('highlights').$type<string[]>().notNull().default([]),
  keyFeatures: jsonb('key_features').$type<string[]>().notNull().default([]),
  specifications: jsonb('specifications').$type<{ group?: string; label: string; value: string }[]>().notNull().default([]),
  suggestedCategoryId: text('suggested_category_id').default(''),
  suggestedCategoryName: text('suggested_category_name').default(''),
  suggestedSubcategory: text('suggested_subcategory').default(''),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  keywords: jsonb('keywords').$type<string[]>().notNull().default([]),
  sourceMrp: numeric('source_mrp', { precision: 12, scale: 2 }),
  sourcePrice: numeric('source_price', { precision: 12, scale: 2 }),
  sourceDiscount: text('source_discount').default(''),
  sourceCurrency: text('source_currency').default(''),
  vyraanMrp: integer('vyraan_mrp'),
  vyraanPrice: integer('vyraan_price'),
  vyraanStock: integer('vyraan_stock'),
  variantsJson: jsonb('variants_json')
    .$type<
      {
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
      }[]
    >()
    .notNull()
    .default([]),
  videosJson: jsonb('videos_json').$type<{ url: string; title?: string; type?: string }[]>().notNull().default([]),
  manufacturer: text('manufacturer').default(''),
  countryOfOrigin: text('country_of_origin').default(''),
  material: text('material').default(''),
  careInstructions: text('care_instructions').default(''),
  warrantyInfo: text('warranty_info').default(''),
  packageContents: text('package_contents').default(''),
  dimensions: text('dimensions').default(''),
  weight: text('weight').default(''),
  shippingInfo: text('shipping_info').default(''),
  rawExtractedJson: jsonb('raw_extracted_json').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productImportImages = pgTable(
  'product_import_images',
  {
    id: serial('id').primaryKey(),
    importId: text('import_id')
      .references(() => productImports.id, { onDelete: 'cascade' })
      .notNull(),
    sourceUrl: text('source_url').default(''),
    mediaAssetId: text('media_asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    thumbnailAssetId: text('thumbnail_asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    publicUrl: text('public_url').default(''),
    thumbnailUrl: text('thumbnail_url').default(''),
    altText: text('alt_text').default(''),
    imageType: text('image_type').notNull().default('gallery'),
    variantLabel: text('variant_label').default(''),
    sha256: text('sha256').default(''),
    width: integer('width').notNull().default(0),
    height: integer('height').notNull().default(0),
    sizeBytes: integer('size_bytes').notNull().default(0),
    mimeType: text('mime_type').default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isMain: boolean('is_main').notNull().default(false),
    removed: boolean('removed').notNull().default(false),
    downloadStatus: text('download_status').notNull().default('pending'), // pending | stored | failed | duplicate | skipped
    errorMessage: text('error_message').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_import_images_import_idx').on(t.importId)]
);

export const productImportErrors = pgTable(
  'product_import_errors',
  {
    id: serial('id').primaryKey(),
    importId: text('import_id')
      .references(() => productImports.id, { onDelete: 'cascade' })
      .notNull(),
    stage: text('stage').notNull(),
    fieldName: text('field_name').default(''),
    errorCode: text('error_code').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_import_errors_import_idx').on(t.importId)]
);

export const productImportHistory = pgTable(
  'product_import_history',
  {
    id: serial('id').primaryKey(),
    importId: text('import_id')
      .references(() => productImports.id, { onDelete: 'cascade' })
      .notNull(),
    stage: text('stage').notNull(),
    status: text('status').notNull(), // info | success | warning | error
    message: text('message').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_import_history_import_idx').on(t.importId)]
);

export const productImportApprovals = pgTable(
  'product_import_approvals',
  {
    id: serial('id').primaryKey(),
    importId: text('import_id')
      .references(() => productImports.id, { onDelete: 'cascade' })
      .notNull(),
    productId: text('product_id')
      .references(() => products.id, { onDelete: 'set null' }),
    adminUid: text('admin_uid').notNull(),
    adminEmail: text('admin_email').default(''),
    vyraanMrp: integer('vyraan_mrp').notNull(),
    vyraanPrice: integer('vyraan_price').notNull(),
    vyraanStock: integer('vyraan_stock').notNull(),
    rightsConfirmed: boolean('rights_confirmed').notNull().default(false),
    notes: text('notes').default(''),
    approvedAt: timestamp('approved_at').defaultNow().notNull(),
  },
  (t) => [index('product_import_approvals_import_idx').on(t.importId)]
);

// =========================================================================
// DIRECT UPI QR PAYMENT TRANSACTIONS & IMMUTABLE AUDIT LOGS (ADDITIVE)
// =========================================================================

export const upiTransactions = pgTable(
  'upi_transactions',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .references(() => orders.id, { onDelete: 'restrict' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    customerName: text('customer_name').notNull().default(''),
    customerEmail: text('customer_email').notNull().default(''),
    customerPhone: text('customer_phone').notNull().default(''),
    upiId: text('upi_id').notNull(),
    merchantName: text('merchant_name').notNull(),
    displayName: text('display_name').notNull().default('VYRAAN'),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull().default('INR'),
    txRef: text('tx_ref').notNull().unique(),
    description: text('description').notNull().default(''),
    upiUri: text('upi_uri').notNull(),
    utrNumber: text('utr_number'),
    paymentStatus: text('payment_status').notNull().default('AWAITING_PAYMENT'),
    verificationMethod: text('verification_method').notNull().default('NONE'),
    verifiedByUid: text('verified_by_uid'),
    verifiedByEmail: text('verified_by_email'),
    verifiedAt: timestamp('verified_at'),
    rejectionReason: text('rejection_reason'),
    adminNotes: text('admin_notes').notNull().default(''),
    customerNote: text('customer_note').notNull().default(''),
    submittedAt: timestamp('submitted_at'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('upi_tx_order_idx').on(t.orderId),
    index('upi_tx_user_idx').on(t.userId),
    index('upi_tx_status_idx').on(t.paymentStatus),
    index('upi_tx_utr_idx').on(t.utrNumber),
  ]
);

export const paymentAuditLogs = pgTable(
  'payment_audit_logs',
  {
    id: serial('id').primaryKey(),
    orderId: text('order_id').notNull(),
    txId: text('tx_id'),
    actorUid: text('actor_uid').notNull(),
    actorRole: text('actor_role').notNull().default('system'),
    event: text('event').notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status'),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('payment_audit_order_idx').on(t.orderId),
    index('payment_audit_tx_idx').on(t.txId),
  ]
);


