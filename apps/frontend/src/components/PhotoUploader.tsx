import { Camera, Info, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRef } from 'react';
import {
  UPLOAD_SECTIONS,
  UPLOAD_SECTION_LABELS,
  isCompatible,
  isKidsSection,
  type ProductAudience,
  type UploadSection,
} from '@tryon/shared-types';
import { formatBytes } from '../utils/format';

interface PhotoUploaderProps {
  productAudience: ProductAudience | null;
  section: UploadSection | null;
  guardianConfirmed: boolean;
  selectedFile: File | null;
  previewUrl: string | null;
  consent: boolean;
  isUploading: boolean;
  onSectionChange: (section: UploadSection) => void;
  onGuardianConfirmedChange: (checked: boolean) => void;
  onSelectFile: (file: File) => void;
  onConsentChange: (checked: boolean) => void;
}

export function PhotoUploader({
  productAudience,
  section,
  guardianConfirmed,
  selectedFile,
  previewUrl,
  consent,
  isUploading,
  onSectionChange,
  onGuardianConfirmedChange,
  onSelectFile,
  onConsentChange,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const kidsMode = isKidsSection(section);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-white p-3.5">
        <p className="text-xs font-semibold text-stone-900">
          Which collection is this photo for? <span className="text-red-600">*</span>
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {UPLOAD_SECTIONS.map((opt) => {
            const compatible = isCompatible(opt, productAudience);
            const selected = section === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={!compatible || isUploading}
                title={!compatible ? 'Not available for this item' : undefined}
                aria-label={UPLOAD_SECTION_LABELS[opt]}
                onClick={() => onSectionChange(opt)}
                className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                  !compatible
                    ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-stone-400'
                    : selected
                      ? 'border-stone-900 bg-stone-900 text-white shadow-sm'
                      : 'border-stone-300 bg-white text-stone-800 hover:border-stone-500'
                }`}
              >
                <span>{UPLOAD_SECTION_LABELS[opt]}</span>
                {!compatible && (
                  <span className="mt-0.5 text-[10px] font-normal text-stone-400">
                    Not available for this item
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {kidsMode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>
              <strong>Shorter retention for kids photos:</strong> Photos uploaded for Boys or Girls
              and their generated results are automatically deleted after 2 hours (and are never saved
              locally).
            </p>
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={guardianConfirmed}
              onChange={(e) => onGuardianConfirmedChange(e.target.checked)}
              disabled={isUploading}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-stone-900 focus:ring-stone-900"
            />
            <span>I am the parent or guardian of the person in this photo</span>
          </label>
        </div>
      )}

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-600">
        <p className="font-semibold text-stone-800">
          Photo requirements{section ? ` (${UPLOAD_SECTION_LABELS[section]})` : ''}
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          {kidsMode ? (
            <>
              <li>
                Upload a clear, front-facing photo of the child taken by a parent or guardian
                (JPEG, PNG, or WEBP).
              </li>
              <li>Ensure even lighting with the full upper body or standing pose clearly visible.</li>
              <li>Minimum 256×256px, maximum 10 MB. Auto-deleted after 2 hours.</li>
            </>
          ) : (
            <>
              <li>Upload a clear, front-facing photo of yourself (JPEG, PNG, or WEBP).</li>
              <li>Good lighting with your upper body or full standing pose visible.</li>
              <li>Minimum 256×256px, maximum 10 MB.</li>
            </>
          )}
        </ul>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Upload your photo"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onSelectFile(file);
          }
          e.target.value = '';
        }}
      />

      {!previewUrl ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isUploading || !section}
          className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-white px-6 py-10 text-center transition hover:border-stone-500 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Camera className="h-8 w-8 text-stone-500" />
          <span className="mt-3 text-sm font-semibold text-stone-900">
            {section ? 'Choose your photo to upload' : 'Select a collection above first'}
          </span>
          <span className="mt-1 text-xs text-stone-500">
            Only your person photo is uploaded — the store supplies the verified garment.
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-3">
          <img
            src={previewUrl}
            alt="Your uploaded preview"
            className="h-24 w-20 rounded-xl object-cover bg-stone-100"
          />
          <div className="flex-1 min-w-0">
            <p className="truncate text-sm font-medium text-stone-900">
              {selectedFile?.name ?? 'Your photo'}
            </p>
            {selectedFile && (
              <p className="text-xs text-stone-500">{formatBytes(selectedFile.size)}</p>
            )}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isUploading}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 underline hover:text-stone-950 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace photo
            </button>
          </div>
        </div>
      )}

      <label className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-700 cursor-pointer">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => onConsentChange(e.target.checked)}
          disabled={isUploading}
          className="mt-0.5 h-4 w-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
        />
        <span>
          <span className="inline-flex items-center gap-1 font-semibold text-stone-900">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy &amp; Consent:
          </span>{' '}
          I consent to this photo being processed by the AI try-on service to preview this item.
          Uploaded photos are stored privately, expire automatically after{' '}
          {kidsMode ? '2 hours' : '24 hours'}, and can be deleted anytime. Optional size-finder
          measurements are used only in memory to suggest a size and are not stored.
        </span>
      </label>
    </div>
  );
}
