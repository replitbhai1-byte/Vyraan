export const ASSETS = {
  hero: '/src/assets/images/vyraan_v4_hero_main_1798531733683.jpg',
  heroFashion: '/src/assets/images/vyraan_v2_hero_fashion_1798433794374.jpg',
  heroTech: '/src/assets/images/vyraan_v4_hero_tech_1798531732976.jpg',
  heroAlt: '/src/assets/images/vyraan_hero_banner_1798386086823.jpg',
  promoArrivals: '/src/assets/images/vyraan_v4_promo_arrivals_1798531734846.jpg',
  promoBestsellers: '/src/assets/images/vyraan_v4_promo_bestsellers_1798531736406.jpg',
  dealsBanner: '/src/assets/images/vyraan_v2_banner_deals_1798433794481.jpg',
  catFashion: '/src/assets/images/vyraan_cat_fashion_1798386088829.jpg',
  catMobile: '/src/assets/images/vyraan_cat_mobile_1798386087627.jpg',
  catHome: '/src/assets/images/vyraan_v2_cat_decor_1798433796028.jpg',
  catHomeAlt: '/src/assets/images/vyraan_cat_home_1798386087668.jpg',
  prodTote: '/src/assets/images/vyraan_prod_fashion_bag_1798386087282.jpg',
  prodEarbuds: '/src/assets/images/vyraan_prod_earbuds_1798386089679.jpg',
};

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const formatINR = (amount: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);

export const calcDiscountPercent = (mrp: number, price: number): number => {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
};
