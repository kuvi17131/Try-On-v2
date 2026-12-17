import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { GarmentImageQualityReport } from '@tryon/shared-types';

interface GarmentPhotoGuidanceProps {
  defaultChecklistOpen?: boolean;
  qualityReport?: GarmentImageQualityReport | null;
  isCheckingImage?: boolean;
  showAckCheckbox?: boolean;
  photoAcknowledged?: boolean;
  onPhotoAcknowledgedChange?: (checked: boolean) => void;
  recommendedShortSide?: number;
}

export function GarmentPhotoGuidance({
  defaultChecklistOpen = true,
  qualityReport = null,
  isCheckingImage = false,
  showAckCheckbox = false,
  photoAcknowledged = false,
  onPhotoAcknowledgedChange,
  recommendedShortSide = 600,
}: GarmentPhotoGuidanceProps) {
  const [checklistOpen, setChecklistOpen] = useState(defaultChecklistOpen);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950 flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
        <p>
          Upload a clear, full-view product photo where the pattern, print, border and embroidery
          are clearly visible. This directly affects try-on accuracy.
        </p>
      </div>

      <div className="rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-700">
        <button
          type="button"
          onClick={() => setChecklistOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left font-semibold text-stone-900"
        >
          <span>Product Photo Checklist &amp; Category Tips</span>
          {checklistOpen ? (
            <ChevronDown className="h-4 w-4 text-stone-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-stone-500" />
          )}
        </button>

        {checklistOpen && (
          <div className="border-t border-stone-200 px-3 py-2.5 space-y-2.5">
            <ul className="list-disc space-y-1 pl-4">
              <li>Full garment visible and not cropped</li>
              <li>Flat-lay or ghost-mannequin on a plain background</li>
              <li>Front view, laid straight</li>
              <li>Even lighting, no heavy shadows</li>
              <li>Sharp focus (no blur) and true colors</li>
              <li>No watermark, text overlay, price tag or hanger in frame</li>
              <li>No model wearing it</li>
              <li>
                At least {recommendedShortSide}px on the shorter side (ideally 1000+px)
              </li>
            </ul>

            <div className="rounded-lg border border-stone-200 bg-white p-2.5 space-y-1">
              <p className="font-semibold text-stone-900">Category tips:</p>
              <p>
                <strong>Dhoti / Veshti:</strong> show the full length and the border (kara) clearly.
              </p>
              <p>
                <strong>Saree:</strong> show the body, border and pallu.
              </p>
              <p>
                <strong>Kurta / Shirt:</strong> both sleeves and the full front pattern.
              </p>
              <p>
                <strong>Leggings / Chudi:</strong> full length laid flat.
              </p>
              <p>
                <strong>Accessories:</strong> the whole item on a plain background, from the front.
              </p>
            </div>
          </div>
        )}
      </div>

      {isCheckingImage && (
        <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-600">
          Running automated image quality checks...
        </div>
      )}

      {qualityReport && !isCheckingImage && (
        <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-stone-900">
              Automated Image Checks ({qualityReport.width}×{qualityReport.height}px)
            </p>
            {qualityReport.hardFail ? (
              <span className="rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-800">
                Blocked (too small)
              </span>
            ) : qualityReport.checks.some((c) => c.status === 'warn') ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                Warnings (can override)
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">
                All checks passed
              </span>
            )}
          </div>
          <ul className="space-y-1.5">
            {qualityReport.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                {c.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : c.status === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                )}
                <span
                  className={
                    c.status === 'fail'
                      ? 'text-red-800'
                      : c.status === 'warn'
                        ? 'text-amber-900'
                        : 'text-stone-700'
                  }
                >
                  <strong>{c.label}:</strong> {c.message}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showAckCheckbox && (
        <label className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-800 cursor-pointer">
          <input
            type="checkbox"
            checked={photoAcknowledged}
            onChange={(e) => onPhotoAcknowledgedChange?.(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
          />
          <span className="font-medium">
            I confirm this photo shows the whole product clearly with the pattern visible.
          </span>
        </label>
      )}
    </div>
  );
}
