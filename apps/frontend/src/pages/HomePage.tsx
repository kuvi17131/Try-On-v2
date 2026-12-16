import { ArrowRight, Camera, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ProductDTO } from '@tryon/shared-types';
import { ProductCard } from '../components/ProductCard';
import { fetchProducts } from '../services/api';

export function HomePage() {
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts()
      .then((res) => setProducts(res.products.slice(0, 3)))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load featured products.'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-16 pb-16">
      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
              <Sparkles className="h-3.5 w-3.5" />
              Powered by Photoroom Virtual Try-On
            </span>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl">
              See every piece on yourself before you buy.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-stone-600">
              Upload your own photo and preview verified garments from our catalogue in seconds.
              Your photo stays private, and only store-verified garments are ever used.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
              >
                Browse Catalogue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
              >
                Store Admin
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <Camera className="h-6 w-6 text-stone-800" />
            <h2 className="mt-3 text-base font-semibold">1. Upload your photo</h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Provide explicit consent and upload a clear front-facing photo. Metadata is stripped
              automatically.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <Sparkles className="h-6 w-6 text-stone-800" />
            <h2 className="mt-3 text-base font-semibold">2. Verified garment matching</h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Our backend pairs your photo with the exact official garment image from the store
              catalogue.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <ShieldCheck className="h-6 w-6 text-stone-800" />
            <h2 className="mt-3 text-base font-semibold">3. Private &amp; ephemeral</h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Results are stored in a private bucket with short-lived signed URLs and one-click
              deletion.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold tracking-tight">Featured Pieces</h2>
          <Link to="/products" className="text-sm font-medium text-stone-700 hover:text-stone-950">
            View all →
          </Link>
        </div>

        {loading && <p className="mt-6 text-sm text-stone-500">Loading featured pieces...</p>}
        {error && (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            {error}
          </div>
        )}
        {!loading && !error && products.length > 0 && (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
