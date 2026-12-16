import { Camera, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRef } from 'react';
import { formatBytes } from '../utils/format';

interface PhotoUploaderProps {
  selectedFile: File | null;
  previewUrl: string | null;
  consent: boolean;
  isUploading: boolean;
  onSelectFile: (file: File) => void;
  onConsentChange: (checked: boolean) => void;
}

export function PhotoUploader({
  selectedFile,
  previewUrl,
  consent,
  isUploading,
  onSelectFile,
  onConsentChange,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-600">
        <p className="font-semibold text-stone-800">Photo requirements</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          <li>Upload a clear, front-facing photo of yourself (JPEG, PNG, or WEBP).</li>
          <li>Good lighting with your upper body or full standing pose visible.</li>
          <li>Minimum 256×256px, maximum 10 MB.</li>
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
          disabled={isUploading}
          className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 bg-white px-6 py-10 text-center transition hover:border-stone-500 hover:bg-stone-50 disabled:opacity-50"
        >
          <Camera className="h-8 w-8 text-stone-500" />
          <span className="mt-3 text-sm font-semibold text-stone-900">
            Choose your photo to upload
          </span>
          <span className="mt-1 text-xs text-stone-500">
            Only your photo is uploaded — the store supplies the verified garment.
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
          I consent to my photo being processed by the AI try-on service to preview this garment.
          Uploaded photos are stored privately, expire automatically after 24 hours, and can be
          deleted anytime. Optional size-finder measurements are used only in memory to suggest a
          size and are not stored.
        </span>
      </label>
    </div>
  );
}
