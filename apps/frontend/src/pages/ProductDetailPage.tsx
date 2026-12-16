import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ProductDTO } from '@tryon/shared-types';
import { ProductDetails } from '../components/ProductDetails';
import { fetchProductById } from '../services/api';

interface ProductDetailPageProps {
  onAddToCart: (product: ProductDTO, size: string) => void;
}

export function ProductDetailPage({ onAddToCart }: ProductDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<ProductDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    fetchProductById(id)
      .then(setProduct)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load product.'),
      )
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Catalogue
      </Link>

      <div className="mt-6">
        {loading && <div className="h-96 animate-pulse rounded-2xl bg-stone-200" />}
        {!loading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {error}
          </div>
        )}
        {!loading && !error && product && (
          <ProductDetails product={product} onAddToCart={onAddToCart} />
        )}
      </div>
    </div>
  );
}
