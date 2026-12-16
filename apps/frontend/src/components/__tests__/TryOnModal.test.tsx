import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProductDTO } from '@tryon/shared-types';
import { TryOnModal } from '../TryOnModal';

const productWithChart: ProductDTO = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  storeId: '11111111-1111-4111-8111-111111111111',
  externalProductId: 'SKU-1',
  productName: 'Classic Cotton Oxford Shirt',
  description: 'Tailored shirt',
  price: 78,
  category: 'Tops',
  imageUrl: 'https://example.com/shirt.jpg',
  isActive: true,
  tryOnEnabled: true,
  sizes: ['S', 'M', 'L'],
  sizeChartId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  hasSizeChart: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const productWithoutChart: ProductDTO = {
  ...productWithChart,
  sizeChartId: null,
  hasSizeChart: false,
};

describe('TryOnModal', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('hides Find my size when product has no size chart', () => {
    render(
      <TryOnModal
        isOpen={true}
        product={productWithoutChart}
        selectedSize="M"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    expect(screen.getAllByText(/Classic Cotton Oxford Shirt/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/Upload your photo/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Find my size/i })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/prompt/i)).not.toBeInTheDocument();
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
  });

  it('allows skipping Find my size without blocking try-on', () => {
    render(
      <TryOnModal
        isOpen={true}
        product={productWithChart}
        selectedSize="S"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Find my size/i }));
    expect(screen.getByText(/Find my size \(Optional\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Skip to Photo Upload/i }));
    expect(screen.queryByText(/Find my size \(Optional\)/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Upload your photo/i)).toBeInTheDocument();
  });

  it('preselects recommended size when Use size button is clicked', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          available: true,
          recommendedSize: 'M',
          confidence: 'HIGH',
          perMeasurement: [{ name: 'height', status: 'GOOD', note: 'Height fits M.' }],
          missingInputs: [],
          disclaimer: "Size guidance is an estimate based on the store's size chart.",
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const onSelectSize = vi.fn();

    render(
      <TryOnModal
        isOpen={true}
        product={productWithChart}
        selectedSize="S"
        onSelectSize={onSelectSize}
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Find my size/i }));
    fireEvent.change(screen.getByLabelText(/Height/i), { target: { value: '175' } });
    fireEvent.click(screen.getByRole('button', { name: /Get Size Recommendation/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Use size M/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Use size M/i }));
    expect(onSelectSize).toHaveBeenCalledWith('M', 'M');
  });
});
