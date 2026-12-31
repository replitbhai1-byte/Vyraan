import type { ProductGender, StylePreference } from '../types';

export const FASHION_IMAGES = {
  onboardingMen: '/src/assets/images/fashion_onboarding_men_1798726781048.jpg',
  onboardingWomen: '/src/assets/images/fashion_onboarding_women_1798726781063.jpg',
  heroBanner: '/src/assets/images/fashion_hero_banner_1798726781917.jpg',
  clothingEdit: '/src/assets/images/fashion_clothing_edit_1798726781497.jpg',
  accessoriesEdit: '/src/assets/images/fashion_accessories_edit_1798726782729.jpg',
} as const;

export const CLOTHING_SUBCATEGORIES = [
  'T-Shirts',
  'Shirts',
  'Hoodies',
  'Sweatshirts',
  'Jackets',
  'Jeans',
  'Trousers',
  'Shorts',
  'Dresses',
  'Tops',
  'Ethnic Wear',
] as const;

export const ACCESSORIES_SUBCATEGORIES = [
  'Bags',
  'Wallets',
  'Belts',
  'Caps',
  'Sunglasses',
  'Watches',
  'Fashion Jewellery',
  'Scarves',
] as const;

export const MEN_CLOTHING_SUBCATEGORIES = [
  'T-Shirts',
  'Shirts',
  'Hoodies',
  'Sweatshirts',
  'Jackets',
  'Jeans',
  'Trousers',
  'Shorts',
  'Ethnic Wear',
] as const;

export const MEN_ACCESSORIES_SUBCATEGORIES = [
  'Bags',
  'Wallets',
  'Belts',
  'Caps',
  'Sunglasses',
  'Watches',
  'Scarves',
] as const;

export const WOMEN_CLOTHING_SUBCATEGORIES = [
  'Dresses',
  'Tops',
  'T-Shirts',
  'Shirts',
  'Hoodies',
  'Sweatshirts',
  'Jackets',
  'Jeans',
  'Trousers',
  'Shorts',
  'Ethnic Wear',
] as const;

export const WOMEN_ACCESSORIES_SUBCATEGORIES = [
  'Bags',
  'Fashion Jewellery',
  'Scarves',
  'Sunglasses',
  'Watches',
  'Belts',
  'Wallets',
  'Caps',
] as const;

export const FASHION_TRENDING_SEARCHES = [
  'Linen Shirts',
  'Tailored Jackets',
  'Dresses',
  'Leather Bags',
  'Watches',
  'Sunglasses',
] as const;

export const GENDER_LABELS: Record<ProductGender, string> = {
  men: 'Men',
  women: 'Women',
  unisex: 'Unisex',
};

export const STYLE_LABELS: Record<StylePreference, string> = {
  men: 'MEN',
  women: 'WOMEN',
};

export function normalizeProductGender(value?: string | null): ProductGender {
  const v = (value || '').trim().toLowerCase();
  if (v === 'men' || v === 'women' || v === 'unisex') return v;
  return 'unisex';
}

export function normalizeStylePreference(value?: string | null): StylePreference | null {
  const v = (value || '').trim().toLowerCase();
  if (v === 'men' || v === 'women') return v;
  return null;
}

export function matchesGenderFilter(productGender: string | undefined, filterGender: ProductGender | undefined): boolean {
  if (!filterGender) return true;
  const pg = normalizeProductGender(productGender);
  if (filterGender === 'unisex') return pg === 'unisex';
  // When browsing MEN, show men + unisex; when browsing WOMEN, show women + unisex.
  return pg === filterGender || pg === 'unisex';
}
