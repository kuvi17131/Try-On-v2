import { AlertCircle, Loader2, RotateCcw } from 'lucide-react';

interface ProcessingStatusProps {
  personPreviewUrl: string | null;
  productImageUrl: string;
  productName: string;
  errorMessage: string | null;
  retryLabel?: string;
  onRetry: () => void;
}

export function ProcessingStatus({
  personPreviewUrl,
  productImageUrl,
  productName,
  errorMessage,
  retryLabel = 'Try Again',
  onRetry,
}: ProcessingStatusProps) {
  if (errorMessage) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-red-600" />
        <h3 className="mt-3 text-base font-semibold text-red-900">Try-On Could Not Complete</h3>
        <p className="mt-1.5 text-sm text-red-700">{errorMessage}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-900 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
        >
          <RotateCcw className="h-4 w-4" />
          {retryLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 py-4 text-center">
      <div className="flex items-center justify-center gap-4">
        {personPreviewUrl && (
          <img
            src={personPreviewUrl}
            alt="Your photo"
            className="h-24 w-20 rounded-xl border border-stone-200 object-cover"
          />
        )}
        <span className="text-sm font-medium text-stone-400">+</span>
        <img
          src={productImageUrl}
          alt={productName}
          className="h-24 w-20 rounded-xl border border-stone-200 object-cover"
        />
      </div>

      <div className="flex flex-col items-center">
        <Loader2 className="h-8 w-8 animate-spin text-stone-800" />
        <p className="mt-3 text-sm font-semibold text-stone-900">
          Generating your virtual try-on preview...
        </p>
        <p className="mt-1 text-xs text-stone-500">
          This usually takes 10–30 seconds. Please keep this window open.
        </p>
      </div>
    </div>
  );
}
