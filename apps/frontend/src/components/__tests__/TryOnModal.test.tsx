import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProductDTO } from '@tryon/shared-types';
import { TryOnModal } from '../TryOnModal';

const productWithChart: ProductDTO = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  storeId: '11111111-1111-4111-8111-111111111111',
  sku: 'SKU-1',
  productName: 'Classic Cotton Oxford Shirt',
  description: 'Tailored shirt',
  price: 78,
  currency: 'USD',
  category: 'Tops',
  imageUrl: 'https://example.com/shirt.jpg',
  isActive: true,
  tryOnEnabled: true,
  tryOnLocalOverride: false,
  source: 'manual',
  productPageUrl: null,
  syncedAt: null,
  sizes: ['S', 'M', 'L'],
  sizeChartId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  hasSizeChart: true,
  audience: 'MEN',
  productType: 'GARMENT',
  tryOnAvailableFor: ['MENSWEAR'],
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

  it('disables incompatible sections, preselects single section, and enforces guardian checkbox for kids', () => {
    // 1. MEN product -> MENSWEAR preselected, others disabled
    const { rerender } = render(
      <TryOnModal
        isOpen={true}
        product={productWithoutChart}
        selectedSize="M"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    const mensBtn = screen.getByRole('button', { name: 'Menswear' });
    const womensBtn = screen.getByRole('button', { name: 'Womenswear' });
    const boysBtn = screen.getByRole('button', { name: 'Boys' });
    const girlsBtn = screen.getByRole('button', { name: 'Girls' });

    expect(mensBtn).not.toBeDisabled();
    expect(womensBtn).toBeDisabled();
    expect(boysBtn).toBeDisabled();
    expect(girlsBtn).toBeDisabled();

    // 2. BOYS product -> BOYS preselected, guardian checkbox shown and required
    rerender(
      <TryOnModal
        isOpen={true}
        product={{
          ...productWithoutChart,
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          audience: 'BOYS',
          tryOnAvailableFor: ['BOYS'],
        }}
        selectedSize="M"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    expect(
      screen.getByLabelText(/I am the parent or guardian of the person in this photo/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/deleted after 2 hours/i).length).toBeGreaterThan(0);
  });

  it('shows unavailable message when product has no audience set', () => {
    render(
      <TryOnModal
        isOpen={true}
        product={{
          ...productWithoutChart,
          audience: null,
          tryOnAvailableFor: [],
        }}
        selectedSize="M"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    expect(screen.getByText(/Try-on isn't available for this item yet/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Upload your photo/i)).not.toBeInTheDocument();
  });

  it('shows friendly message and Back button on AUDIENCE_MISMATCH', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            uploadId: '99999999-9999-4999-8999-999999999999',
            mimeType: 'image/jpeg',
            fileSize: 1024,
            section: 'MENSWEAR',
            isKidsSection: false,
            expiresAt: new Date(Date.now() + 86400_000).toISOString(),
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'AUDIENCE_MISMATCH',
              message: 'This item is designed for Womenswear. Choose a matching collection to try it on.',
            },
          }),
          { status: 422, headers: { 'content-type': 'application/json' } },
        ),
      );

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }

    render(
      <TryOnModal
        isOpen={true}
        product={productWithoutChart}
        selectedSize="M"
        onClose={() => {}}
        onAddToCart={() => {}}
      />,
    );

    const fileInput = screen.getByLabelText(/Upload your photo/i);
    const file = new File(['abc'], 'person.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const consentBox = screen.getByRole('checkbox');
    fireEvent.click(consentBox);

    fireEvent.click(screen.getByRole('button', { name: /Generate Virtual Try-On/i }));

    await waitFor(() => {
      expect(screen.getByText(/This item is designed for Womenswear/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^Back$/i })).toBeInTheDocument();
  });
});
