export const PRODUCT_AUDIENCES = [
  'MEN',
  'WOMEN',
  'UNISEX_ADULT',
  'BOYS',
  'GIRLS',
  'UNISEX_KIDS',
] as const;

export type ProductAudience = (typeof PRODUCT_AUDIENCES)[number];

export const PRODUCT_TYPES = ['GARMENT', 'ACCESSORY'] as const;

export type ProductType = (typeof PRODUCT_TYPES)[number];

export const UPLOAD_SECTIONS = ['MENSWEAR', 'WOMENSWEAR', 'BOYS', 'GIRLS'] as const;

export type UploadSection = (typeof UPLOAD_SECTIONS)[number];

export const AUDIENCE_COMPATIBILITY_MATRIX: Record<UploadSection, readonly ProductAudience[]> = {
  MENSWEAR: ['MEN', 'UNISEX_ADULT'],
  WOMENSWEAR: ['WOMEN', 'UNISEX_ADULT'],
  BOYS: ['BOYS', 'UNISEX_KIDS'],
  GIRLS: ['GIRLS', 'UNISEX_KIDS'],
};

export const PRODUCT_AUDIENCE_LABELS: Record<ProductAudience, string> = {
  MEN: 'Menswear',
  WOMEN: 'Womenswear',
  UNISEX_ADULT: 'Unisex Adult',
  BOYS: 'Boys',
  GIRLS: 'Girls',
  UNISEX_KIDS: 'Unisex Kids',
};

export const UPLOAD_SECTION_LABELS: Record<UploadSection, string> = {
  MENSWEAR: 'Menswear',
  WOMENSWEAR: 'Womenswear',
  BOYS: 'Boys',
  GIRLS: 'Girls',
};

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  GARMENT: 'Garment',
  ACCESSORY: 'Accessory',
};

export function isCompatible(
  section: UploadSection | null | undefined,
  audience: ProductAudience | null | undefined,
): boolean {
  if (!section || !audience) {
    return false;
  }
  const allowed = AUDIENCE_COMPATIBILITY_MATRIX[section];
  if (!allowed) {
    return false;
  }
  return allowed.includes(audience);
}

export function getCompatibleSections(
  audience: ProductAudience | null | undefined,
): UploadSection[] {
  if (!audience) {
    return [];
  }
  return UPLOAD_SECTIONS.filter((section) => isCompatible(section, audience));
}

export function isKidsSection(section: UploadSection | null | undefined): boolean {
  return section === 'BOYS' || section === 'GIRLS';
}
