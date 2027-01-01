export const VYRAAN_EMBLEM = '/brand/emblem.webp';

// The former storefront logo remains stored in the business settings.
// Only its public presentation is replaced, leaving future custom logos intact.
const LEGACY_VYRAAN_LOGO = '/media/brand-logo/98a6b738146694a31d05a1796cf73ad61c1fe2dc4929a16f74e7fb9a95bd568b';

export function resolveBrandLogoUrl(logoUrl?: string, name = 'VYRAAN'): string {
  if (name.trim().toUpperCase() === 'VYRAAN' && (!logoUrl || logoUrl === LEGACY_VYRAAN_LOGO)) {
    return VYRAAN_EMBLEM;
  }
  return logoUrl || '';
}
