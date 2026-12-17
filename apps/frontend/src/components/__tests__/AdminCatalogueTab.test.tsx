import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminProductDTO } from '@tryon/shared-types';
import { AdminCatalogueTab } from '../AdminCatalogueTab';

const mockProducts: AdminProductDTO[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    storeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    sku: 'SKU-1',
    productName: 'Legacy Kurta',
    description: null,
    price: 55,
    currency: 'USD',
    category: 'Tops',
    imageUrl: 'https://example.com/kurta.jpg',
    isActive: true,
    tryOnEnabled: true,
    tryOnLocalOverride: false,
    source: 'manual',
    productPageUrl: null,
    syncedAt: null,
    sizes: ['M', 'L'],
    sizeChartId: null,
    hasSizeChart: false,
    audience: null,
    productType: 'GARMENT',
    tryOnAvailableFor: [],
    hasOfficialImageKey: true,
    officialImageUrl: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe('AdminCatalogueTab', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('shows needs-audience banner, category suggestions, keyword-conflict warning, and accessory default', () => {
    render(
      <AdminCatalogueTab
        storeId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        products={mockProducts}
        sizeCharts={[]}
        onRefresh={async () => {}}
      />,
    );

    // One-time banner for products missing audience
    expect(screen.getByText(/product needs/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Needs audience/i).length).toBeGreaterThan(0);

    // Category/name suggestion: Dhoti -> MEN
    const nameInput = screen.getByPlaceholderText('Product Name');
    fireEvent.change(nameInput, { target: { value: 'Cotton Dhoti' } });
    const audienceSelect = screen.getByLabelText('New Product Audience') as HTMLSelectElement;
    expect(audienceSelect.value).toBe('MEN');
    expect(screen.getByText(/Suggested: Menswear/i)).toBeInTheDocument();

    // Keyword-conflict warning: Saree tagged MEN
    fireEvent.change(nameInput, { target: { value: 'Silk Saree' } });
    fireEvent.change(audienceSelect, { target: { value: 'MEN' } });
    expect(screen.getByText(/This looks like a women's item\. Are you sure\?/i)).toBeInTheDocument();
    // Warning never auto-changes value
    expect(audienceSelect.value).toBe('MEN');

    // Accessory defaults try-on to false with note
    const typeSelect = screen.getByLabelText('New Product Type');
    fireEvent.change(typeSelect, { target: { value: 'ACCESSORY' } });
    expect(
      screen.getByText(/Accessories may not render well in virtual try-on/i),
    ).toBeInTheDocument();
  });

  it('runs image quality check warnings and requires photo acknowledgement checkbox', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          valid: true,
          hardFail: false,
          width: 450,
          height: 550,
          shortSide: 450,
          recommendedShortSide: 600,
          minShortSide: 400,
          checks: [
            {
              id: 'resolution',
              label: 'Resolution',
              status: 'warn',
              message: 'Image is 450x550px. At least 600px recommended.',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    render(
      <AdminCatalogueTab
        storeId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        products={mockProducts}
        sizeCharts={[]}
        onRefresh={async () => {}}
      />,
    );

    const fileInput = screen.getByLabelText('New Product Image');
    const file = new File(['img'], 'garment.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Warnings \(can override\)/i)).toBeInTheDocument();
    });

    expect(
      screen.getByLabelText(/I confirm this photo shows the whole product clearly with the pattern visible/i),
    ).toBeInTheDocument();
  });
});
