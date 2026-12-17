import { AlertCircle, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  getCompatibleSections,
  isKidsSection,
  type ProductDTO,
  type TryOnJobResponse,
  type UploadSection,
} from '@tryon/shared-types';
import {
  ApiClientError,
  deleteTryOnPhotoAndResult,
  fetchTryOnJob,
  generateTryOn,
  uploadPersonPhoto,
} from '../services/api';
import type { TryOnModalState } from '../types/store';
import { PhotoUploader } from './PhotoUploader';
import { ProcessingStatus } from './ProcessingStatus';
import { SizeFinderStep } from './SizeFinderStep';
import { TryOnResult } from './TryOnResult';

interface TryOnModalProps {
  isOpen: boolean;
  product: ProductDTO;
  selectedSize: string;
  recommendedSize?: string | null;
  onSelectSize?: (size: string, recommendedSize?: string) => void;
  apiBase?: string;
  storeKey?: string;
  onClose: () => void;
  onAddToCart?: (productId: string, size: string) => void;
}

export function TryOnModal({
  isOpen,
  product,
  selectedSize,
  recommendedSize,
  onSelectSize,
  apiBase,
  storeKey,
  onClose,
  onAddToCart,
}: TryOnModalProps) {
  const [state, setState] = useState<TryOnModalState>('idle');
  const [showSizeFinder, setShowSizeFinder] = useState(false);
  const [localSize, setLocalSize] = useState(selectedSize);
  const [localRecommended, setLocalRecommended] = useState<string | null>(
    recommendedSize ?? null,
  );
  const compatibleSections = getCompatibleSections(product.audience);
  const preselectedSection = compatibleSections.length === 1 ? (compatibleSections[0] ?? null) : null;

  const [section, setSection] = useState<UploadSection | null>(preselectedSection);
  const [guardianConfirmed, setGuardianConfirmed] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [job, setJob] = useState<TryOnJobResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const generateLockRef = useRef(false);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const nextCompatible = getCompatibleSections(product.audience);
    setSection(nextCompatible.length === 1 ? (nextCompatible[0] ?? null) : null);
    setGuardianConfirmed(false);
    setUploadId(null);
  }, [product.id, product.audience]);

  useEffect(() => {
    setLocalSize(selectedSize);
  }, [selectedSize]);

  useEffect(() => {
    setLocalRecommended(recommendedSize ?? null);
  }, [recommendedSize]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const resetToUpload = () => {
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    generateLockRef.current = false;
    setErrorMessage(null);
    setErrorCode(null);
    setJob(null);
    setState(uploadId ? 'ready' : selectedFile ? 'consent' : 'idle');
  };

  const handleSelectFile = (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadId(null);
    setErrorMessage(null);
    setState('consent');
  };

  const pollJob = (jobId: string, attempt = 0) => {
    const delayMs = Math.min(4000, 1200 + attempt * 400);
    pollTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetchTryOnJob(jobId, { apiBase, storeKey });
        if (res.status === 'COMPLETED') {
          setJob(res);
          setState('result');
          generateLockRef.current = false;
          window.dispatchEvent(
            new CustomEvent('tryon:generated', {
              detail: { sku: product.sku, size: localSize },
            }),
          );
          return;
        }
        if (res.status === 'FAILED') {
          setErrorMessage(res.errorMessage || 'Virtual try-on failed. Please try again.');
          setState('error');
          generateLockRef.current = false;
          window.dispatchEvent(
            new CustomEvent('tryon:error', {
              detail: { code: res.errorCode || 'TRYON_FAILED' },
            }),
          );
          return;
        }
        pollJob(jobId, attempt + 1);
      } catch (err) {
        const msg =
          err instanceof ApiClientError ? err.message : 'Unable to check generation status.';
        setErrorMessage(msg);
        setState('error');
        generateLockRef.current = false;
      }
    }, delayMs);
  };

  const handleSectionChange = (nextSection: UploadSection) => {
    setSection(nextSection);
    if (!isKidsSection(nextSection)) {
      setGuardianConfirmed(false);
    }
    setUploadId(null);
    setErrorMessage(null);
    setErrorCode(null);
  };

  const handleUploadAndGenerate = async () => {
    if (generateLockRef.current) return;
    if (!selectedFile || !consent || !section) return;
    if (isKidsSection(section) && !guardianConfirmed) return;

    generateLockRef.current = true;
    setErrorMessage(null);
    setErrorCode(null);

    try {
      let activeUploadId = uploadId;
      if (!activeUploadId) {
        setState('uploading');
        const uploaded = await uploadPersonPhoto(
          selectedFile,
          consent,
          section,
          guardianConfirmed,
          { apiBase, storeKey },
        );
        activeUploadId = uploaded.uploadId;
        setUploadId(activeUploadId);
        setState('ready');
      }

      setState('generating');
      const started = await generateTryOn(
        {
          productId: product.id,
          uploadId: activeUploadId,
        },
        { apiBase, storeKey },
      );

      pollJob(started.jobId, 0);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to start virtual try-on.';
      const code = err instanceof ApiClientError ? err.code : null;
      setErrorMessage(msg);
      setErrorCode(code);
      setState('error');
      generateLockRef.current = false;
      window.dispatchEvent(
        new CustomEvent('tryon:error', {
          detail: { code: code || 'TRYON_FAILED' },
        }),
      );
    }
  };

  const handleDeletePhotoAndResult = async () => {
    if (!job) return;
    setIsDeleting(true);
    try {
      await deleteTryOnPhotoAndResult(job.jobId, { apiBase, storeKey });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(null);
      setPreviewUrl(null);
      setUploadId(null);
      setConsent(false);
      setJob(null);
      setState('idle');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Could not delete your photo and result.',
      );
      setState('error');
    } finally {
      setIsDeleting(false);
    }
  };

  const isBusy = state === 'uploading' || state === 'generating';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Virtual try-on for ${product.productName}`}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-stone-800" />
            <div>
              <h2 className="text-base font-semibold text-stone-900">AI Virtual Try-On</h2>
              <p className="text-xs text-stone-500">
                {product.productName} · Size {localSize}
                {localRecommended ? ` · Recommended: ${localRecommended}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close try-on modal"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5">
          {!product.audience ? (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-stone-500" />
              <h3 className="mt-3 text-base font-semibold text-stone-900">
                Try-on isn&apos;t available for this item yet
              </h3>
              <p className="mt-1.5 text-sm text-stone-600">
                The store has not configured the audience collection for this product yet.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800"
              >
                Back to Product
              </button>
            </div>
          ) : state === 'result' && job ? (
            <TryOnResult
              job={job}
              selectedSize={localSize}
              recommendedSize={localRecommended}
              isDeleting={isDeleting}
              onTryAgain={resetToUpload}
              onBackToProduct={onClose}
              onAddToCart={
                onAddToCart
                  ? (pid, size) => {
                      onAddToCart(pid, size);
                      onClose();
                    }
                  : undefined
              }
              onDeletePhotoAndResult={() => void handleDeletePhotoAndResult()}
            />
          ) : state === 'generating' || state === 'error' ? (
            <ProcessingStatus
              personPreviewUrl={previewUrl}
              productImageUrl={product.imageUrl}
              productName={product.productName}
              errorMessage={errorMessage}
              retryLabel={
                errorCode === 'AUDIENCE_MISMATCH' || errorCode === 'PRODUCT_AUDIENCE_NOT_SET'
                  ? 'Back'
                  : 'Try Again'
              }
              onRetry={resetToUpload}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <div className="flex items-center gap-3">
                  <img
                    src={product.imageUrl}
                    alt={product.productName}
                    className="h-14 w-12 rounded-lg object-cover bg-white"
                  />
                  <div>
                    <p className="text-xs font-medium text-stone-500">Trying on verified item</p>
                    <p className="text-sm font-semibold text-stone-900">{product.productName}</p>
                  </div>
                </div>
                {product.hasSizeChart && !showSizeFinder && (
                  <button
                    type="button"
                    onClick={() => setShowSizeFinder(true)}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
                  >
                    Find my size
                  </button>
                )}
              </div>

              {product.hasSizeChart && showSizeFinder && (
                <SizeFinderStep
                  productId={product.id}
                  apiBase={apiBase}
                  storeKey={storeKey}
                  onUseSize={(size) => {
                    setLocalSize(size);
                    setLocalRecommended(size);
                    onSelectSize?.(size, size);
                    setShowSizeFinder(false);
                  }}
                  onSkip={() => setShowSizeFinder(false)}
                />
              )}

              <PhotoUploader
                productAudience={product.audience}
                section={section}
                guardianConfirmed={guardianConfirmed}
                selectedFile={selectedFile}
                previewUrl={previewUrl}
                consent={consent}
                isUploading={isBusy}
                onSectionChange={handleSectionChange}
                onGuardianConfirmedChange={setGuardianConfirmed}
                onSelectFile={handleSelectFile}
                onConsentChange={setConsent}
              />

              <button
                type="button"
                disabled={
                  !section ||
                  (isKidsSection(section) && !guardianConfirmed) ||
                  !selectedFile ||
                  !consent ||
                  isBusy
                }
                onClick={() => void handleUploadAndGenerate()}
                className="w-full rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {state === 'uploading' ? 'Uploading your photo...' : 'Generate Virtual Try-On'}
              </button>

              <p className="text-center text-[11px] text-stone-500">
                AI virtual try-on preview (sandbox mode) — results are illustrative and may vary.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
