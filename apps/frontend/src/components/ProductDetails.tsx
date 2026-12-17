import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { PRODUCT_AUDIENCE_LABELS, type ProductDTO } from '@tryon/shared-types';
import { formatPrice } from '../utils/format';
import { TryOnButton } from './TryOnButton';
import { TryOnModal } from './TryOnModal';

interface ProductDetailsProps {
  product: ProductDTO;
  onAddToCart: (product: ProductDTO, size: string) => void;
}

export function ProductDetails({ product, onAddToCart }: ProductDetailsProps) {
  const sizes = product.sizes.length > 0 ? product.sizes : ['M'];
  const [selectedSize, setSelectedSize] = useState<string>(sizes[0] ?? 'M');
  const [recommendedSize, setRecommendedSize] = useState<string | null>(null);
  const [isTryOnOpen, setIsTryOnOpen] = useState(false);

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <img
          src={product.imageUrl}
          alt={product.productName}
          className="aspect-[4/5] w-full object-cover"
        />
      </div>

      <div className="flex flex-col justify-center">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            {product.category}
          </p>
          {product.audience && (
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
              {PRODUCT_AUDIENCE_LABELS[product.audience]}
            </span>
          )}
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-900">
          {product.productName}
        </h1>
        <p className="mt-3 text-2xl font-semibold text-stone-900">{formatPrice(product.price)}</p>

        {product.description && (
          <p className="mt-4 text-sm leading-relaxed text-stone-600">{product.description}</p>
        )}

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-700">Size</p>
            {recommendedSize && (
              <span className="text-xs font-medium text-emerald-700">
                Recommended: {recommendedSize}
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setSelectedSize(size)}
                className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${
                  selectedSize === size
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-300 bg-white text-stone-800 hover:border-stone-500'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            onClick={() => onAddToCart(product, selectedSize)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
          >
            <ShoppingBag className="h-4 w-4" />
            Add to Cart
          </button>

          <TryOnButton
            enabled={product.tryOnEnabled && Boolean(product.audience)}
            unavailableReason={!product.audience ? 'Try-on unavailable: audience not set' : undefined}
            onClick={() => setIsTryOnOpen(true)}
          />
        </div>
      </div>

      <TryOnModal
        isOpen={isTryOnOpen}
        product={product}
        selectedSize={selectedSize}
        recommendedSize={recommendedSize}
        onSelectSize={(size, rec) => {
          setSelectedSize(size);
          if (rec) setRecommendedSize(rec);
        }}
        onClose={() => setIsTryOnOpen(false)}
        onAddToCart={(_productId, size) => onAddToCart(product, size)}
      />
    </div>
  );
}
