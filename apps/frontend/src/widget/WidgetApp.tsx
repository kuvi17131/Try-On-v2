import { useEffect, useState } from 'react';
import type { ProductDTO, WidgetConfigResponse } from '@tryon/shared-types';
import { TryOnButton } from '../components/TryOnButton';
import { TryOnModal } from '../components/TryOnModal';
import { apiRequest, fetchProductById } from '../services/api';

export interface WidgetAppProps {
  sku: string;
  apiBase: string;
  storeKey?: string;
  theme?: 'light' | 'dark' | 'auto';
  accent?: string;
  buttonLabel?: string;
  sizeSelector?: string;
  addToCartSelector?: string;
  onAddToCart?: (sku: string, size: string) => void;
}

const configCache = new Map<string, { data: WidgetConfigResponse; expiresAt: number }>();

async function fetchWidgetConfig(
  sku: string,
  opts: { apiBase: string; storeKey?: string },
): Promise<WidgetConfigResponse> {
  const key = `${opts.apiBase}|${opts.storeKey ?? ''}|${sku}`;
  const cached = configCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const data = await apiRequest<WidgetConfigResponse>(
    `/api/v1/widget/config?sku=${encodeURIComponent(sku)}`,
    opts,
  );
  configCache.set(key, { data, expiresAt: Date.now() + 30_000 });
  return data;
}

export function WidgetApp({
  sku,
  apiBase,
  storeKey,
  accent,
  buttonLabel,
  sizeSelector,
  addToCartSelector,
  onAddToCart,
}: WidgetAppProps) {
  const [config, setConfig] = useState<WidgetConfigResponse | null>(null);
  const [product, setProduct] = useState<ProductDTO | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!sku) return;
    let cancelled = false;
    setConfig(null);
    setProduct(null);

    fetchWidgetConfig(sku, { apiBase, storeKey })
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        if (cfg.eligible) {
          return fetchProductById(cfg.productId || sku, { apiBase, storeKey }).then((p) => {
            if (!cancelled) setProduct(p);
          });
        }
        return undefined;
      })
      .catch(() => {
        if (!cancelled) {
          setConfig({ eligible: false, sku, allowedSections: [] });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sku, apiBase, storeKey]);

  // If ineligible or still loading, render nothing (never a broken button)
  if (!config || !config.eligible || !product) {
    return null;
  }

  const readSelectedSize = (): string => {
    if (sizeSelector) {
      const el = document.querySelector(sizeSelector) as
        | HTMLSelectElement
        | HTMLInputElement
        | null;
      if (el && 'value' in el && el.value) {
        return el.value;
      }
    }
    return product.sizes[0] ?? 'M';
  };

  const handleOpen = () => {
    setIsOpen(true);
    window.dispatchEvent(new CustomEvent('tryon:opened', { detail: { sku: product.sku } }));
  };

  const hasAddToCartHandler = Boolean(onAddToCart || addToCartSelector);
  const handleAddToCart = (_productId: string, size: string) => {
    if (onAddToCart) {
      onAddToCart(product.sku, size);
      return;
    }
    if (addToCartSelector) {
      const target = document.querySelector(addToCartSelector);
      if (target instanceof HTMLElement) {
        target.click();
      }
    }
  };

  return (
    <div>
      <TryOnButton
        enabled={true}
        label={buttonLabel}
        accentColor={accent}
        onClick={handleOpen}
      />
      <TryOnModal
        isOpen={isOpen}
        product={product}
        selectedSize={readSelectedSize()}
        apiBase={apiBase}
        storeKey={storeKey}
        onClose={() => setIsOpen(false)}
        onAddToCart={hasAddToCartHandler ? handleAddToCart : undefined}
      />
    </div>
  );
}
