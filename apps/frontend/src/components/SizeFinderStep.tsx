import { Check, Ruler } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type {
  FitPreference,
  MeasurementUnit,
  SizeRecommendationResponse,
} from '@tryon/shared-types';
import { ApiClientError, fetchSizeRecommendation } from '../services/api';

interface SizeFinderStepProps {
  productId: string;
  apiBase?: string;
  storeKey?: string;
  onUseSize: (size: string) => void;
  onSkip: () => void;
}

export function SizeFinderStep({
  productId,
  apiBase,
  storeKey,
  onUseSize,
  onSkip,
}: SizeFinderStepProps) {
  const [unit, setUnit] = useState<MeasurementUnit>('CM');
  const [height, setHeight] = useState('');
  const [chest, setChest] = useState('');
  const [waist, setWaist] = useState('');
  const [hips, setHips] = useState('');
  const [fitPreference, setFitPreference] = useState<FitPreference>('REGULAR');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SizeRecommendationResponse | null>(null);

  const [hMin, hMax] = unit === 'CM' ? [120, 220] : [47, 87];
  const [gMin, gMax] = unit === 'CM' ? [40, 200] : [15, 79];
  const unitLabel = unit === 'CM' ? 'cm' : 'in';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const hNum = Number(height);
    if (!height.trim() || !Number.isFinite(hNum) || hNum < hMin || hNum > hMax) {
      setValidationError(`Please enter a height between ${hMin} and ${hMax} ${unitLabel}.`);
      return;
    }

    const parseOptional = (raw: string, label: string): number | undefined => {
      if (!raw.trim()) return undefined;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < gMin || num > gMax) {
        throw new Error(`${label} must be between ${gMin} and ${gMax} ${unitLabel}.`);
      }
      return num;
    };

    try {
      const chestNum = parseOptional(chest, 'Chest');
      const waistNum = parseOptional(waist, 'Waist');
      const hipsNum = parseOptional(hips, 'Hips');

      setLoading(true);
      const rec = await fetchSizeRecommendation(
        productId,
        {
          unit,
          height: hNum,
          chest: chestNum,
          waist: waistNum,
          hips: hipsNum,
          fitPreference,
        },
        { apiBase, storeKey },
      );
      setResult(rec);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setValidationError(err.message);
      } else if (err instanceof Error) {
        setValidationError(err.message);
      } else {
        setValidationError('Unable to calculate size recommendation.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Ruler className="h-4 w-4 text-stone-700" />
          <h3 className="text-sm font-semibold text-stone-900">Find my size (Optional)</h3>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="text-xs font-medium text-stone-600 underline hover:text-stone-900"
        >
          Skip
        </button>
      </div>

      <p className="text-xs text-stone-600">
        Measurements are used only to suggest a size from this store&apos;s chart and are not stored
        or logged.
      </p>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-stone-700">Units</span>
          <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
            {(['CM', 'IN'] as MeasurementUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => {
                  setUnit(u);
                  setValidationError(null);
                  setResult(null);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  unit === u ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {u.toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="size-height" className="block text-xs font-medium text-stone-800">
              Height ({unitLabel}) *
            </label>
            <input
              id="size-height"
              type="number"
              inputMode="decimal"
              step="0.1"
              required
              placeholder={unit === 'CM' ? 'e.g. 174' : 'e.g. 68.5'}
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <p className="mt-0.5 text-[11px] text-stone-500">Stand straight without shoes.</p>
          </div>

          <div>
            <label htmlFor="size-chest" className="block text-xs font-medium text-stone-800">
              Chest ({unitLabel}) (optional)
            </label>
            <input
              id="size-chest"
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder={unit === 'CM' ? 'e.g. 96' : 'e.g. 38'}
              value={chest}
              onChange={(e) => setChest(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <p className="mt-0.5 text-[11px] text-stone-500">Measure around the fullest part.</p>
          </div>

          <div>
            <label htmlFor="size-waist" className="block text-xs font-medium text-stone-800">
              Waist ({unitLabel}) (optional)
            </label>
            <input
              id="size-waist"
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder={unit === 'CM' ? 'e.g. 80' : 'e.g. 31.5'}
              value={waist}
              onChange={(e) => setWaist(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <p className="mt-0.5 text-[11px] text-stone-500">Measure around natural waistline.</p>
          </div>

          <div>
            <label htmlFor="size-hips" className="block text-xs font-medium text-stone-800">
              Hips ({unitLabel}) (optional)
            </label>
            <input
              id="size-hips"
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder={unit === 'CM' ? 'e.g. 98' : 'e.g. 38.5'}
              value={hips}
              onChange={(e) => setHips(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <p className="mt-0.5 text-[11px] text-stone-500">Measure around widest hip point.</p>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-stone-800">Fit Preference</span>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {(
              [
                { value: 'SLIM', label: 'Slim' },
                { value: 'REGULAR', label: 'Regular' },
                { value: 'LOOSE', label: 'Loose' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFitPreference(opt.value)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  fitPreference === opt.value
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {validationError && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {loading ? 'Calculating...' : 'Get Size Recommendation'}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
          >
            Skip to Photo Upload
          </button>
        </div>
      </form>

      {result && (
        <div className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-2.5">
          {!result.available ? (
            <p className="text-xs text-stone-700">{result.reason}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-stone-900">
                    Recommended: {result.recommendedSize}
                    {result.alternativeSize && (
                      <span className="ml-2 text-xs font-normal text-stone-600">
                        (Alternative: {result.alternativeSize})
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-stone-500">Confidence: {result.confidence}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUseSize(result.recommendedSize)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Check className="h-3.5 w-3.5" />
                  Use size {result.recommendedSize}
                </button>
              </div>

              <ul className="space-y-1 text-xs text-stone-600">
                {result.perMeasurement.map((m) => (
                  <li key={m.name}>
                    <span className="font-medium capitalize">{m.name}</span> ({m.status}): {m.note}
                  </li>
                ))}
              </ul>

              <p className="text-[11px] text-stone-500">{result.disclaimer}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
