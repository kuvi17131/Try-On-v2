import { useEffect, useState } from 'react';
import type { ProductDTO } from '@tryon/shared-types';
import { TryOnButton } from '../components/TryOnButton';
import { TryOnModal } from '../components/TryOnModal';
import { fetchProductById } from '../services/api';

export interface WidgetAppProps {
  productId: string;
  apiBase: string;
  storeKey?: string;
  onAddToCart?: (productId: string, size: string) => void;
}

export function WidgetApp({ productId, apiBase, storeKey, onAddToCart }: WidgetAppProps) {
  const [product, setProduct] = useState<ProductDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!productId) return;
    setError(null);
    fetchProductById(productId, { apiBase, storeKey })
      .then(setProduct)
      .catch((err: unknown) => {
        setProduct(null);
        setError(err instanceof Error ? err.message : 'Unable to load try-on product.');
      });
  }, [productId, apiBase, storeKey]);

  if (error) {
    return (
      <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-600">
        Try-On unavailable: {error}
      </div>
    );
  }

  if (!product) {
    return (
      <div className="h-11 w-full animate-pulse rounded-xl bg-stone-200" aria-label="Loading try-on" />
    );
  }

  const defaultSize = product.sizes[0] ?? 'M';

  return (
    <div>
      <TryOnButton
        enabled={product.tryOnEnabled && Boolean(product.audience)}
        unavailableReason={!product.audience ? 'Try-on unavailable: audience not set' : undefined}
        onClick={() => setIsOpen(true)}
      />
      <TryOnModal
        isOpen={isOpen}
        product={product}
        selectedSize={defaultSize}
        apiBase={apiBase}
        storeKey={storeKey}
        onClose={() => setIsOpen(false)}
        onAddToCart={(pid, size) => {
          onAddToCart?.(pid, size);
        }}
      />
    </div>
  );
}
