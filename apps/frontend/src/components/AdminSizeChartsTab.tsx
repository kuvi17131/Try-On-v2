import { Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { MeasurementUnit, SizeChartDTO, SizeChartRowDTO } from '@tryon/shared-types';
import {
  adminCreateSizeChart,
  adminDeleteSizeChart,
  adminDuplicateSizeChart,
  adminUpdateSizeChart,
  ApiClientError,
} from '../services/api';

interface AdminSizeChartsTabProps {
  storeId: string;
  charts: SizeChartDTO[];
  onRefresh: () => Promise<void>;
}

const EMPTY_ROW = (sortOrder: number): SizeChartRowDTO => ({
  sizeLabel: '',
  heightMin: null,
  heightMax: null,
  chestMin: null,
  chestMax: null,
  waistMin: null,
  waistMax: null,
  hipMin: null,
  hipMax: null,
  sortOrder,
});

function parseNum(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function detectOverlaps(rows: SizeChartRowDTO[]): string[] {
  const warnings: string[] = [];
  const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
  const fields: Array<[string, keyof SizeChartRowDTO, keyof SizeChartRowDTO]> = [
    ['height', 'heightMin', 'heightMax'],
    ['chest', 'chestMin', 'chestMax'],
    ['waist', 'waistMin', 'waistMax'],
    ['hip', 'hipMin', 'hipMax'],
  ];

  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i]!;
    const next = sorted[i + 1]!;
    for (const [label, minKey, maxKey] of fields) {
      const curMax = cur[maxKey] as number | null;
      const nextMin = next[minKey] as number | null;
      if (curMax !== null && nextMin !== null && curMax > nextMin) {
        warnings.push(
          `Overlap on ${label} between ${cur.sizeLabel || 'row'} (max ${curMax}) and ${next.sizeLabel || 'row'} (min ${nextMin}).`,
        );
      }
    }
  }
  return warnings;
}

export function AdminSizeChartsTab({ storeId, charts, onRefresh }: AdminSizeChartsTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<MeasurementUnit>('CM');
  const [rows, setRows] = useState<SizeChartRowDTO[]>([
    { ...EMPTY_ROW(1), sizeLabel: 'S' },
    { ...EMPTY_ROW(2), sizeLabel: 'M' },
    { ...EMPTY_ROW(3), sizeLabel: 'L' },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const overlapWarnings = detectOverlaps(rows);

  const loadForEdit = (chart: SizeChartDTO) => {
    setEditingId(chart.id);
    setName(chart.name);
    setUnit(chart.unit);
    setRows(chart.rows.map((r) => ({ ...r })));
    setError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUnit('CM');
    setRows([
      { ...EMPTY_ROW(1), sizeLabel: 'S' },
      { ...EMPTY_ROW(2), sizeLabel: 'M' },
      { ...EMPTY_ROW(3), sizeLabel: 'L' },
    ]);
    setError(null);
  };

  const updateRowField = (idx: number, field: keyof SizeChartRowDTO, raw: string) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (field === 'sizeLabel') return { ...r, sizeLabel: raw };
        if (field === 'sortOrder') return { ...r, sortOrder: Number(raw) || 0 };
        return { ...r, [field]: parseNum(raw) };
      }),
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Chart name is required.');
      return;
    }

    const seen = new Set<string>();
    for (const r of rows) {
      const label = r.sizeLabel.trim();
      if (!label) {
        setError('Every row must have a size label.');
        return;
      }
      if (seen.has(label.toUpperCase())) {
        setError(`Duplicate size label "${label}".`);
        return;
      }
      seen.add(label.toUpperCase());

      const pairs: Array<[string, number | null, number | null]> = [
        ['height', r.heightMin, r.heightMax],
        ['chest', r.chestMin, r.chestMax],
        ['waist', r.waistMin, r.waistMax],
        ['hip', r.hipMin, r.hipMax],
      ];
      for (const [f, minV, maxV] of pairs) {
        if (minV !== null && maxV !== null && minV > maxV) {
          setError(`${label}: ${f} min (${minV}) must be <= max (${maxV}).`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const payload = {
        storeId,
        name: name.trim(),
        unit,
        rows: rows.map((r, i) => ({
          sizeLabel: r.sizeLabel.trim(),
          heightMin: r.heightMin,
          heightMax: r.heightMax,
          chestMin: r.chestMin,
          chestMax: r.chestMax,
          waistMin: r.waistMin,
          waistMax: r.waistMax,
          hipMin: r.hipMin,
          hipMax: r.hipMax,
          sortOrder: r.sortOrder || i + 1,
        })),
      };
      if (editingId) {
        await adminUpdateSizeChart(editingId, payload);
      } else {
        await adminCreateSizeChart(payload);
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save size chart.');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvExport = (chart: SizeChartDTO) => {
    const header =
      'sizeLabel,heightMin,heightMax,chestMin,chestMax,waistMin,waistMax,hipMin,hipMax,sortOrder';
    const lines = chart.rows.map((r) =>
      [
        r.sizeLabel,
        r.heightMin ?? '',
        r.heightMax ?? '',
        r.chestMin ?? '',
        r.chestMax ?? '',
        r.waistMin ?? '',
        r.waistMax ?? '',
        r.hipMin ?? '',
        r.hipMax ?? '',
        r.sortOrder,
      ].join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chart.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvImport = async (file: File) => {
    setError(null);
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setError('CSV must include a header row and at least one data row.');
      return;
    }
    const parsedRows: SizeChartRowDTO[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i]!.split(',');
      if (!cols[0]?.trim()) continue;
      parsedRows.push({
        sizeLabel: cols[0].trim(),
        heightMin: parseNum(cols[1] ?? ''),
        heightMax: parseNum(cols[2] ?? ''),
        chestMin: parseNum(cols[3] ?? ''),
        chestMax: parseNum(cols[4] ?? ''),
        waistMin: parseNum(cols[5] ?? ''),
        waistMax: parseNum(cols[6] ?? ''),
        hipMin: parseNum(cols[7] ?? ''),
        hipMax: parseNum(cols[8] ?? ''),
        sortOrder: Number(cols[9]) || i,
      });
    }
    if (parsedRows.length === 0) {
      setError('No valid rows found in CSV.');
      return;
    }
    setRows(parsedRows);
  };

  return (
    <div className="mt-6 space-y-6">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {editingId ? 'Edit Size Chart' : 'Create Size Chart'}
          </h2>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-50">
              <Upload className="h-3.5 w-3.5" />
              Import CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCsvImport(f);
                  e.target.value = '';
                }}
              />
            </label>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-stone-600 hover:text-stone-900"
              >
                Cancel edit
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            placeholder="Chart Name (e.g. Tops Standard)"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          >
            <option value="CM">CM</option>
            <option value="IN">IN</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500">
                <th className="py-2 pr-2">Size</th>
                <th className="py-2 pr-2">Height Min/Max</th>
                <th className="py-2 pr-2">Chest Min/Max</th>
                <th className="py-2 pr-2">Waist Min/Max</th>
                <th className="py-2 pr-2">Hip Min/Max</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td className="py-1.5 pr-2">
                    <input
                      value={r.sizeLabel}
                      onChange={(e) => updateRowField(idx, 'sizeLabel', e.target.value)}
                      placeholder="M"
                      className="w-16 rounded border border-stone-300 px-2 py-1"
                    />
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="min"
                        value={r.heightMin ?? ''}
                        onChange={(e) => updateRowField(idx, 'heightMin', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="max"
                        value={r.heightMax ?? ''}
                        onChange={(e) => updateRowField(idx, 'heightMax', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="min"
                        value={r.chestMin ?? ''}
                        onChange={(e) => updateRowField(idx, 'chestMin', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="max"
                        value={r.chestMax ?? ''}
                        onChange={(e) => updateRowField(idx, 'chestMax', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="min"
                        value={r.waistMin ?? ''}
                        onChange={(e) => updateRowField(idx, 'waistMin', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="max"
                        value={r.waistMax ?? ''}
                        onChange={(e) => updateRowField(idx, 'waistMax', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                    </div>
                  </td>
                  <td className="py-1.5 pr-2">
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="min"
                        value={r.hipMin ?? ''}
                        onChange={(e) => updateRowField(idx, 'hipMin', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                      <input
                        type="number"
                        step="0.1"
                        placeholder="max"
                        value={r.hipMax ?? ''}
                        onChange={(e) => updateRowField(idx, 'hipMax', e.target.value)}
                        className="w-16 rounded border border-stone-300 px-1.5 py-1"
                      />
                    </div>
                  </td>
                  <td className="py-1.5">
                    <button
                      type="button"
                      disabled={rows.length <= 1}
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-stone-400 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {overlapWarnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <p className="font-semibold">Overlap notice (allowed, verify intentional):</p>
            <ul className="mt-1 list-disc pl-4">
              {overlapWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {error && <p className="text-xs font-medium text-red-700">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, EMPTY_ROW(prev.length + 1)])}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium hover:bg-stone-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingId ? 'Update Size Chart' : 'Create Size Chart'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {charts.map((chart) => (
          <div
            key={chart.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4"
          >
            <div>
              <h3 className="font-semibold text-stone-900">{chart.name}</h3>
              <p className="text-xs text-stone-500">
                Unit: {chart.unit} · {chart.rows.length} sizes (
                {chart.rows.map((r) => r.sizeLabel).join(', ')})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => loadForEdit(chart)}
                className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => handleCsvExport(chart)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
              >
                <Download className="h-3 w-3" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => void adminDuplicateSizeChart(chart.id).then(onRefresh)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-50"
              >
                <Copy className="h-3 w-3" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => void adminDeleteSizeChart(chart.id).then(onRefresh)}
                className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
