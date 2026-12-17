import { Download, RotateCcw, ShoppingBag, Trash2 } from 'lucide-react';
import type { TryOnJobResponse } from '@tryon/shared-types';

interface TryOnResultProps {
  job: TryOnJobResponse;
  selectedSize: string;
  recommendedSize?: string | null;
  isDeleting: boolean;
  onTryAgain: () => void;
  onBackToProduct: () => void;
  onAddToCart?: (productId: string, size: string) => void;
  onDeletePhotoAndResult: () => void;
}

export function TryOnResult({
  job,
  selectedSize,
  recommendedSize,
  isDeleting,
  onTryAgain,
  onBackToProduct,
  onAddToCart,
  onDeletePhotoAndResult,
}: TryOnResultProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2 overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
          {job.resultUrl && (
            <img
              src={job.resultUrl}
              alt={`Virtual try-on result for ${job.productName}`}
              className="w-full max-h-[420px] object-contain mx-auto"
            />
          )}
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50 p-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">
              Selected Garment
            </p>
            <img
              src={job.productImageUrl}
              alt={job.productName}
              className="mt-2 h-32 w-full rounded-xl object-cover bg-white"
            />
            <p className="mt-2 text-sm font-semibold text-stone-900">{job.productName}</p>
            <p className="text-xs text-stone-600">Size: {selectedSize}</p>
            {recommendedSize && (
              <p className="text-xs font-medium text-emerald-700">
                Recommended: {recommendedSize}
              </p>
            )}
          </div>
          {job.sandbox && (
            <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 border border-amber-200">
              sandbox: result is watermarked
            </p>
          )}
        </div>
      </div>

      <p className="rounded-xl bg-stone-100 px-3.5 py-2 text-xs text-stone-600">
        AI-generated preview for visualization only. Actual fit, drape, and color may vary slightly
        depending on fabric and lighting.
      </p>

      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        {onAddToCart && (
          <button
            type="button"
            onClick={() => onAddToCart(job.productId, selectedSize)}
            className="col-span-2 flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            <ShoppingBag className="h-4 w-4" />
            Add to Cart ({selectedSize})
          </button>
        )}

        {job.resultUrl && (
          <a
            href={job.resultUrl}
            download={`tryon-${job.productId}.png`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            <Download className="h-4 w-4" />
            Save Image
          </a>
        )}

        <button
          type="button"
          onClick={onTryAgain}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
        >
          <RotateCcw className="h-4 w-4" />
          Try Again
        </button>

        <button
          type="button"
          onClick={onBackToProduct}
          className="inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
        >
          Back to Product
        </button>
      </div>

      <div className="flex justify-end border-t border-stone-200 pt-3">
        <button
          type="button"
          onClick={onDeletePhotoAndResult}
          disabled={isDeleting}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {isDeleting ? 'Deleting...' : 'Delete my photo and result'}
        </button>
      </div>
    </div>
  );
}
