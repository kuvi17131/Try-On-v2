import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_AUDIENCE_LABELS, type ProductDTO } from '@tryon/shared-types';
import { formatPrice } from '../utils/format';

interface ProductCardProps {
  product: ProductDTO;
}

export function ProductCard({ product }: ProductCardProps) {
  return (
    <Link
      to={`/products/${product.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-stone-300 hover:shadow-md"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-stone-100">
        <img
          src={product.imageUrl}
          alt={product.productName}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        {product.tryOnEnabled && product.audience && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium text-stone-900 shadow-sm">
            <Sparkles className="h-3 w-3" />
            Try On
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
              {product.category}
            </p>
            {product.audience && (
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                {PRODUCT_AUDIENCE_LABELS[product.audience]}
              </span>
            )}
          </div>
          <h3 className="mt-1 text-base font-semibold text-stone-900">{product.productName}</h3>
          {!product.audience && (
            <p className="mt-1 text-[11px] text-amber-700">
              Try-on unavailable: audience not set
            </p>
          )}
        </div>
        <p className="mt-3 text-sm font-semibold text-stone-900">{formatPrice(product.price)}</p>
      </div>
    </Link>
  );
}
