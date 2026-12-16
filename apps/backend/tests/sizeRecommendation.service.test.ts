import { describe, expect, it } from 'vitest';
import type { SizeChartDTO } from '@tryon/shared-types';
import {
  calculateSizeRecommendation,
  convertMeasurement,
} from '../src/services/sizeRecommendation.service.js';

const DEMO_CHART: Pick<SizeChartDTO, 'unit' | 'rows'> = {
  unit: 'CM',
  rows: [
    {
      sizeLabel: 'S',
      heightMin: 162,
      heightMax: 172,
      chestMin: 87,
      chestMax: 93,
      waistMin: 71,
      waistMax: 77,
      hipMin: 91,
      hipMax: 97,
      sortOrder: 1,
    },
    {
      sizeLabel: 'M',
      heightMin: 170,
      heightMax: 180,
      chestMin: 94,
      chestMax: 100,
      waistMin: 78,
      waistMax: 84,
      hipMin: 98,
      hipMax: 104,
      sortOrder: 2,
    },
    {
      sizeLabel: 'L',
      heightMin: 176,
      heightMax: 186,
      chestMin: 101,
      chestMax: 107,
      waistMin: 85,
      waistMax: 91,
      hipMin: 105,
      hipMax: 111,
      sortOrder: 3,
    },
  ],
};

describe('sizeRecommendation.service', () => {
  it('returns HIGH confidence on exact fit with chest, waist, and hips', () => {
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'CM',
      height: 175,
      chest: 96,
      waist: 80,
      hips: 100,
      fitPreference: 'REGULAR',
    });

    expect(res.available).toBe(true);
    if (res.available) {
      expect(res.recommendedSize).toBe('M');
      expect(res.confidence).toBe('HIGH');
      expect(res.missingInputs).toEqual([]);
      expect(res.disclaimer).toContain("store's size chart");
    }
  });

  it('returns LOW confidence when only height is given', () => {
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'CM',
      height: 174,
      fitPreference: 'REGULAR',
    });

    expect(res.available).toBe(true);
    if (res.available) {
      expect(res.recommendedSize).toBe('M');
      expect(res.confidence).toBe('LOW');
      expect(res.missingInputs).toEqual(['chest', 'waist', 'hips']);
    }
  });

  it('handles between-sizes and shifts one size up for LOOSE preference', () => {
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'CM',
      height: 171,
      chest: 93,
      waist: 78, // slightly above S max (77), inside M (78-84)
      fitPreference: 'LOOSE',
    });

    expect(res.available).toBe(true);
    if (res.available) {
      expect(res.recommendedSize).toBe('L');
      expect(res.alternativeSize).toBe('M');
      expect(res.confidence).toBe('MEDIUM');
    }
  });

  it('does not shift down for SLIM preference if smaller size has a TIGHT measurement', () => {
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'CM',
      height: 175,
      chest: 96, // TIGHT for S (max 93)
      waist: 80,
      hips: 100,
      fitPreference: 'SLIM',
    });

    expect(res.available).toBe(true);
    if (res.available) {
      expect(res.recommendedSize).toBe('M');
      expect(res.alternativeSize).toBe('S');
    }
  });

  it('converts inches to cm accurately and handles rounding edges', () => {
    expect(convertMeasurement(68.9, 'IN', 'CM')).toBe(175);
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'IN',
      height: 68.9,
      chest: 37.8, // 96.0 cm
      waist: 31.5, // 80.0 cm
      hips: 39.4, // 100.1 cm
      fitPreference: 'REGULAR',
    });

    expect(res.available).toBe(true);
    if (res.available) {
      expect(res.recommendedSize).toBe('M');
      expect(res.confidence).toBe('HIGH');
    }
  });

  it('returns available:false when measurements are out of range', () => {
    const res = calculateSizeRecommendation(DEMO_CHART, {
      unit: 'CM',
      height: 210,
      chest: 130,
      fitPreference: 'REGULAR',
    });

    expect(res.available).toBe(false);
    if (!res.available) {
      expect(res.reason).toContain('outside the available range');
    }
  });

  it('returns available:false when chart is missing or empty', () => {
    const res = calculateSizeRecommendation(null, {
      unit: 'CM',
      height: 175,
      fitPreference: 'REGULAR',
    });
    expect(res).toEqual({
      available: false,
      reason: 'No size chart is configured for this product.',
    });
  });
});
