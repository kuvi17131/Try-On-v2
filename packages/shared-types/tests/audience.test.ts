import { describe, expect, it } from 'vitest';
import {
  AUDIENCE_COMPATIBILITY_MATRIX,
  PRODUCT_AUDIENCES,
  UPLOAD_SECTIONS,
  getCompatibleSections,
  isCompatible,
  isKidsSection,
  type ProductAudience,
  type UploadSection,
} from '../src/index.js';

describe('Audience compatibility matrix & helpers', () => {
  const expected: Record<UploadSection, Record<ProductAudience, boolean>> = {
    MENSWEAR: {
      MEN: true,
      WOMEN: false,
      UNISEX_ADULT: true,
      BOYS: false,
      GIRLS: false,
      UNISEX_KIDS: false,
    },
    WOMENSWEAR: {
      MEN: false,
      WOMEN: true,
      UNISEX_ADULT: true,
      BOYS: false,
      GIRLS: false,
      UNISEX_KIDS: false,
    },
    BOYS: {
      MEN: false,
      WOMEN: false,
      UNISEX_ADULT: false,
      BOYS: true,
      GIRLS: false,
      UNISEX_KIDS: true,
    },
    GIRLS: {
      MEN: false,
      WOMEN: false,
      UNISEX_ADULT: false,
      BOYS: false,
      GIRLS: true,
      UNISEX_KIDS: true,
    },
  };

  for (const section of UPLOAD_SECTIONS) {
    for (const audience of PRODUCT_AUDIENCES) {
      it(`isCompatible(${section}, ${audience}) === ${expected[section][audience]}`, () => {
        expect(isCompatible(section, audience)).toBe(expected[section][audience]);
      });
    }
  }

  it('blocks null or undefined section/audience safely', () => {
    expect(isCompatible(null, 'MEN')).toBe(false);
    expect(isCompatible(undefined, 'WOMEN')).toBe(false);
    expect(isCompatible('MENSWEAR', null)).toBe(false);
    expect(isCompatible('MENSWEAR', undefined)).toBe(false);
    expect(isCompatible(null, null)).toBe(false);
  });

  it('computes compatible sections for each audience', () => {
    expect(getCompatibleSections('MEN')).toEqual(['MENSWEAR']);
    expect(getCompatibleSections('WOMEN')).toEqual(['WOMENSWEAR']);
    expect(getCompatibleSections('UNISEX_ADULT')).toEqual(['MENSWEAR', 'WOMENSWEAR']);
    expect(getCompatibleSections('BOYS')).toEqual(['BOYS']);
    expect(getCompatibleSections('GIRLS')).toEqual(['GIRLS']);
    expect(getCompatibleSections('UNISEX_KIDS')).toEqual(['BOYS', 'GIRLS']);
    expect(getCompatibleSections(null)).toEqual([]);
    expect(getCompatibleSections(undefined)).toEqual([]);
  });

  it('identifies kids sections accurately', () => {
    expect(isKidsSection('BOYS')).toBe(true);
    expect(isKidsSection('GIRLS')).toBe(true);
    expect(isKidsSection('MENSWEAR')).toBe(false);
    expect(isKidsSection('WOMENSWEAR')).toBe(false);
    expect(isKidsSection(null)).toBe(false);
  });

  it('keeps adult items out of kids sections and kids items out of adult sections', () => {
    const adultAudiences: ProductAudience[] = ['MEN', 'WOMEN', 'UNISEX_ADULT'];
    const kidsAudiences: ProductAudience[] = ['BOYS', 'GIRLS', 'UNISEX_KIDS'];
    const adultSections: UploadSection[] = ['MENSWEAR', 'WOMENSWEAR'];
    const kidsSections: UploadSection[] = ['BOYS', 'GIRLS'];

    for (const s of kidsSections) {
      for (const a of adultAudiences) {
        expect(isCompatible(s, a)).toBe(false);
      }
    }
    for (const s of adultSections) {
      for (const a of kidsAudiences) {
        expect(isCompatible(s, a)).toBe(false);
      }
    }
    expect(Object.keys(AUDIENCE_COMPATIBILITY_MATRIX)).toHaveLength(4);
  });
});
