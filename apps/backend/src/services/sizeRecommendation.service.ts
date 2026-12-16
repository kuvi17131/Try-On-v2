import type {
  MeasurementEvaluation,
  MeasurementStatus,
  MeasurementUnit,
  RecommendationConfidence,
  SizeChartDTO,
  SizeChartRowDTO,
  SizeRecommendationRequest,
  SizeRecommendationResponse,
} from '@tryon/shared-types';

const CM_PER_INCH = 2.54;
const DISCLAIMER = "Size guidance is an estimate based on the store's size chart.";

export function convertMeasurement(
  value: number,
  fromUnit: MeasurementUnit,
  toUnit: MeasurementUnit,
): number {
  if (fromUnit === toUnit) return Math.round(value * 10) / 10;
  const converted = fromUnit === 'IN' ? value * CM_PER_INCH : value / CM_PER_INCH;
  return Math.round(converted * 10) / 10;
}

type MeasurementKey = 'height' | 'chest' | 'waist' | 'hips';

interface RowBounds {
  min: number | null;
  max: number | null;
}

function getRowBounds(row: SizeChartRowDTO, key: MeasurementKey): RowBounds {
  switch (key) {
    case 'height':
      return { min: row.heightMin, max: row.heightMax };
    case 'chest':
      return { min: row.chestMin, max: row.chestMax };
    case 'waist':
      return { min: row.waistMin, max: row.waistMax };
    case 'hips':
      return { min: row.hipMin, max: row.hipMax };
  }
}

function scoreMeasurement(value: number, bounds: RowBounds): MeasurementStatus | null {
  if (bounds.min === null && bounds.max === null) {
    return null;
  }
  if (bounds.max !== null && value > bounds.max) {
    return 'TIGHT';
  }
  if (bounds.min !== null && value < bounds.min) {
    return 'LOOSE';
  }
  return 'GOOD';
}

function buildMeasurementNote(
  name: MeasurementKey,
  status: MeasurementStatus,
  sizeLabel: string,
): string {
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  if (status === 'GOOD') {
    return `${label} falls within the ${sizeLabel} chart range.`;
  }
  if (status === 'TIGHT') {
    return `${label} exceeds the ${sizeLabel} chart upper bound.`;
  }
  return `${label} is below the ${sizeLabel} chart lower bound.`;
}

function evaluateRow(
  row: SizeChartRowDTO,
  normalized: Record<MeasurementKey, number | undefined>,
): {
  evaluations: MeasurementEvaluation[];
  hasTight: boolean;
  allGood: boolean;
  anyEvaluated: boolean;
} {
  const keys: MeasurementKey[] = ['height', 'chest', 'waist', 'hips'];
  const evaluations: MeasurementEvaluation[] = [];
  let hasTight = false;
  let allGood = true;

  for (const key of keys) {
    const val = normalized[key];
    if (val === undefined) continue;
    const status = scoreMeasurement(val, getRowBounds(row, key));
    if (!status) continue;
    if (status === 'TIGHT') hasTight = true;
    if (status !== 'GOOD') allGood = false;
    evaluations.push({
      name: key,
      status,
      note: buildMeasurementNote(key, status, row.sizeLabel),
    });
  }

  return {
    evaluations,
    hasTight,
    allGood: evaluations.length > 0 && allGood,
    anyEvaluated: evaluations.length > 0,
  };
}

export function calculateSizeRecommendation(
  chart: Pick<SizeChartDTO, 'unit' | 'rows'> | null | undefined,
  input: SizeRecommendationRequest,
): SizeRecommendationResponse {
  if (!chart || chart.rows.length === 0) {
    return {
      available: false,
      reason: 'No size chart is configured for this product.',
    };
  }

  const rows = [...chart.rows].sort((a, b) => a.sortOrder - b.sortOrder);

  const normalized: Record<MeasurementKey, number | undefined> = {
    height: convertMeasurement(input.height, input.unit, chart.unit),
    chest:
      input.chest !== undefined ? convertMeasurement(input.chest, input.unit, chart.unit) : undefined,
    waist:
      input.waist !== undefined ? convertMeasurement(input.waist, input.unit, chart.unit) : undefined,
    hips:
      input.hips !== undefined ? convertMeasurement(input.hips, input.unit, chart.unit) : undefined,
  };

  const missingInputs: Array<'chest' | 'waist' | 'hips'> = [];
  if (normalized.chest === undefined) missingInputs.push('chest');
  if (normalized.waist === undefined) missingInputs.push('waist');
  if (normalized.hips === undefined) missingInputs.push('hips');

  const evaluatedRows = rows.map((row) => ({
    row,
    eval: evaluateRow(row, normalized),
  }));

  // Smallest size where no provided measurement is TIGHT
  const baseIdx = evaluatedRows.findIndex((item) => item.eval.anyEvaluated && !item.eval.hasTight);
  if (baseIdx === -1) {
    return {
      available: false,
      reason: 'Provided measurements are outside the available range of this size chart.',
    };
  }

  // Also check if all provided measurements are below the smallest row's minimum
  const baseItem = evaluatedRows[baseIdx]!;
  if (baseIdx === 0 && baseItem.eval.evaluations.every((e) => e.status === 'LOOSE')) {
    return {
      available: false,
      reason: 'Provided measurements are below the smallest size in this chart.',
    };
  }

  let primaryIdx = baseIdx;
  let alternativeIdx: number | undefined;

  if (input.fitPreference === 'LOOSE') {
    if (baseIdx + 1 < evaluatedRows.length) {
      primaryIdx = baseIdx + 1;
      alternativeIdx = baseIdx;
    }
  } else if (input.fitPreference === 'SLIM') {
    if (baseIdx - 1 >= 0) {
      const smaller = evaluatedRows[baseIdx - 1]!;
      if (smaller.eval.anyEvaluated && !smaller.eval.hasTight) {
        primaryIdx = baseIdx - 1;
        alternativeIdx = baseIdx;
      } else {
        alternativeIdx = baseIdx - 1;
      }
    }
  }

  const primary = evaluatedRows[primaryIdx]!;

  // Detect between-sizes when primary has LOOSE measurements or next/prev size is also a near match
  if (alternativeIdx === undefined) {
    const hasLoose = primary.eval.evaluations.some((e) => e.status === 'LOOSE');
    const hasTight = primary.eval.evaluations.some((e) => e.status === 'TIGHT');
    if (hasLoose && !hasTight && primaryIdx - 1 >= 0) {
      alternativeIdx = primaryIdx - 1;
    } else if (!primary.eval.allGood && primaryIdx + 1 < evaluatedRows.length) {
      alternativeIdx = primaryIdx + 1;
    }
  }

  // Confidence: HIGH only when chest, waist, and hips were all provided and fall inside one row
  let confidence: RecommendationConfidence;
  if (missingInputs.length === 3) {
    confidence = 'LOW';
  } else if (missingInputs.length === 0 && primary.eval.allGood) {
    confidence = 'HIGH';
  } else {
    confidence = 'MEDIUM';
  }

  return {
    available: true,
    recommendedSize: primary.row.sizeLabel,
    ...(alternativeIdx !== undefined
      ? { alternativeSize: evaluatedRows[alternativeIdx]!.row.sizeLabel }
      : {}),
    confidence,
    perMeasurement: primary.eval.evaluations,
    missingInputs,
    disclaimer: DISCLAIMER,
  };
}
