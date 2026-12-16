import { useEffect, useState } from 'react';
import type { ProductDTO } from '@tryon/shared-types';
import { ProductCard } from '../components/ProductCard';
import { fetchProducts } from '../services/api';

export function ProductsPage() {
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchProducts(selectedCategory || undefined)
      .then((res) => {
        setProducts(res.products);
        setCategories(res.categories);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load products.');
      })
      .finally(() => setLoading(false));
  }, [selectedCategory]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Catalogue</h1>
          <p className="mt-1 text-sm text-stone-600">
            Select any garment to view details or try it on with your own photo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              selectedCategory === ''
                ? 'bg-stone-900 text-white'
                : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                selectedCategory === cat
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="aspect-[4/5] animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loading && !error && products.length === 0 && (
        <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-12 text-center text-sm text-stone-500">
          No active products found in this category.
        </div>
      )}

      {!loading && !error && products.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
