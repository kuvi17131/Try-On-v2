import { AlertTriangle, Download, Plus, Upload } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  PRODUCT_AUDIENCES,
  PRODUCT_AUDIENCE_LABELS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  type AdminProductDTO,
  type GarmentImageQualityReport,
  type ProductAudience,
  type ProductType,
  type SizeChartDTO,
} from '@tryon/shared-types';
import {
  detectAudienceConflict,
  suggestAudience,
} from '../config/audienceSuggestions';
import {
  adminBulkSetAudience,
  adminCheckGarmentImage,
  adminCreateProduct,
  adminExportProductsCsv,
  adminImportProductsCsv,
  adminUpdateProduct,
  ApiClientError,
} from '../services/api';
import { formatPrice } from '../utils/format';
import { GarmentPhotoGuidance } from './GarmentPhotoGuidance';

interface AdminCatalogueTabProps {
  storeId: string;
  products: AdminProductDTO[];
  sizeCharts: SizeChartDTO[];
  onRefresh: () => Promise<void>;
}

export function AdminCatalogueTab({
  storeId,
  products,
  sizeCharts,
  onRefresh,
}: AdminCatalogueTabProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [filterNeedsAudience, setFilterNeedsAudience] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAudience, setBulkAudience] = useState<ProductAudience>('MEN');
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Create form state
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('Tops');
  const [newPrice, setNewPrice] = useState('85');
  const [newSizes, setNewSizes] = useState('S,M,L,XL');
  const [newSizeChartId, setNewSizeChartId] = useState('');
  const [newProductType, setNewProductType] = useState<ProductType>('GARMENT');
  const [newAudience, setNewAudience] = useState<ProductAudience | ''>('');
  const [newAudienceManual, setNewAudienceManual] = useState(false);
  const [newAudienceConflictConfirmed, setNewAudienceConflictConfirmed] = useState(false);
  const [newTryOnEnabled, setNewTryOnEnabled] = useState(true);
  const [newImage, setNewImage] = useState<File | null>(null);
  const [newQualityReport, setNewQualityReport] = useState<GarmentImageQualityReport | null>(null);
  const [newCheckingImage, setNewCheckingImage] = useState(false);
  const [newPhotoAck, setNewPhotoAck] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // Edit form state
  const [editingProduct, setEditingProduct] = useState<AdminProductDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editSizes, setEditSizes] = useState('');
  const [editSizeChartId, setEditSizeChartId] = useState('');
  const [editProductType, setEditProductType] = useState<ProductType>('GARMENT');
  const [editAudience, setEditAudience] = useState<ProductAudience | ''>('');
  const [editAudienceConflictConfirmed, setEditAudienceConflictConfirmed] = useState(false);
  const [editTryOnEnabled, setEditTryOnEnabled] = useState(true);
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editQualityReport, setEditQualityReport] = useState<GarmentImageQualityReport | null>(null);
  const [editCheckingImage, setEditCheckingImage] = useState(false);
  const [editPhotoAck, setEditPhotoAck] = useState(false);
  const [editMsg, setEditMsg] = useState<string | null>(null);

  // CSV Import/Export state
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvMsg, setCsvMsg] = useState<string | null>(null);

  const needsAudienceCount = useMemo(
    () => products.filter((p) => !p.audience).length,
    [products],
  );

  const visibleProducts = useMemo(
    () => (filterNeedsAudience ? products.filter((p) => !p.audience) : products),
    [products, filterNeedsAudience],
  );

  const suggestedForNew = useMemo(
    () => suggestAudience(newName, newCategory),
    [newName, newCategory],
  );

  const effectiveNewAudience = newAudienceManual ? newAudience : (newAudience || suggestedForNew || '');
  const newConflictWarning = useMemo(
    () => detectAudienceConflict(newName, newCategory, effectiveNewAudience),
    [newName, newCategory, effectiveNewAudience],
  );

  const editConflictWarning = useMemo(
    () => detectAudienceConflict(editName, editCategory, editAudience),
    [editName, editCategory, editAudience],
  );

  const handleSelectNewImage = async (file: File | null) => {
    setNewImage(file);
    setNewPhotoAck(false);
    setNewQualityReport(null);
    if (!file) return;
    setNewCheckingImage(true);
    try {
      const report = await adminCheckGarmentImage(file);
      setNewQualityReport(report);
    } catch (err) {
      setFormMsg(err instanceof ApiClientError ? err.message : 'Failed to analyze image.');
    } finally {
      setNewCheckingImage(false);
    }
  };

  const handleSelectEditImage = async (file: File | null) => {
    setEditImage(file);
    setEditPhotoAck(false);
    setEditQualityReport(null);
    if (!file) return;
    setEditCheckingImage(true);
    try {
      const report = await adminCheckGarmentImage(file);
      setEditQualityReport(report);
    } catch (err) {
      setEditMsg(err instanceof ApiClientError ? err.message : 'Failed to analyze image.');
    } finally {
      setEditCheckingImage(false);
    }
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setToastMsg(null);

    if (!storeId || !newImage) {
      setFormMsg('Store and official product image are required.');
      return;
    }
    if (!effectiveNewAudience) {
      setFormMsg('Audience is required before creating a product.');
      return;
    }
    if (newConflictWarning && !newAudienceConflictConfirmed) {
      setFormMsg('Please confirm the audience warning before saving.');
      return;
    }
    if (newQualityReport?.hardFail) {
      setFormMsg('Product image is below the minimum required resolution.');
      return;
    }
    if (newTryOnEnabled && !newPhotoAck) {
      setFormMsg('Please confirm the photo shows the whole product clearly with the pattern visible.');
      return;
    }

    const form = new FormData();
    form.append('storeId', storeId);
    form.append('sku', newSku);
    form.append('productName', newName);
    if (newDescription.trim()) form.append('description', newDescription.trim());
    form.append('category', newCategory);
    form.append('price', newPrice);
    if (newSizes.trim()) form.append('sizes', newSizes.trim());
    if (newSizeChartId) form.append('sizeChartId', newSizeChartId);
    form.append('audience', effectiveNewAudience);
    form.append('productType', newProductType);
    form.append('tryOnEnabled', newTryOnEnabled ? 'true' : 'false');
    form.append('photoAcknowledged', newPhotoAck ? 'true' : 'false');
    form.append('image', newImage);

    try {
      const hadWarnings = Boolean(newQualityReport?.checks.some((c) => c.status === 'warn'));
      await adminCreateProduct(form);
      setNewSku('');
      setNewName('');
      setNewDescription('');
      setNewImage(null);
      setNewQualityReport(null);
      setNewPhotoAck(false);
      setNewAudience('');
      setNewAudienceManual(false);
      setNewAudienceConflictConfirmed(false);
      setFormMsg('Product created.');
      setToastMsg(
        `Product saved. Tip: Upload a clear, full-view product photo where the pattern, print, border and embroidery are clearly visible.${
          hadWarnings ? ' (Image quality warnings were overridden.)' : ''
        }`,
      );
      await onRefresh();
    } catch (err) {
      setFormMsg(err instanceof ApiClientError ? err.message : 'Failed to create product.');
    }
  };

  const openEditProduct = (p: AdminProductDTO) => {
    setEditingProduct(p);
    setEditName(p.productName);
    setEditDescription(p.description ?? '');
    setEditCategory(p.category);
    setEditPrice(String(p.price));
    setEditSizes(p.sizes.join(','));
    setEditSizeChartId(p.sizeChartId ?? '');
    setEditProductType(p.productType ?? 'GARMENT');
    setEditAudience(p.audience ?? '');
    setEditAudienceConflictConfirmed(false);
    setEditTryOnEnabled(p.tryOnEnabled);
    setEditImage(null);
    setEditQualityReport(null);
    setEditPhotoAck(false);
    setEditMsg(null);
  };

  const handleSaveEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setEditMsg(null);
    setToastMsg(null);

    if (editTryOnEnabled && !editAudience) {
      setEditMsg('Audience is required before enabling virtual try-on.');
      return;
    }
    if (editConflictWarning && !editAudienceConflictConfirmed) {
      setEditMsg('Please confirm the audience warning before saving.');
      return;
    }
    if (editImage && editQualityReport?.hardFail) {
      setEditMsg('Replacement image is below the minimum required resolution.');
      return;
    }
    if (editImage && editTryOnEnabled && !editPhotoAck) {
      setEditMsg('Please confirm the photo shows the whole product clearly with the pattern visible.');
      return;
    }

    const form = new FormData();
    form.append('productName', editName);
    form.append('description', editDescription);
    form.append('category', editCategory);
    form.append('price', editPrice);
    form.append('sizes', editSizes);
    form.append('sizeChartId', editSizeChartId);
    form.append('productType', editProductType);
    form.append('audience', editAudience);
    form.append('tryOnEnabled', editTryOnEnabled ? 'true' : 'false');
    if (editImage) {
      form.append('photoAcknowledged', editPhotoAck ? 'true' : 'false');
      form.append('image', editImage);
    }

    try {
      const hadWarnings = Boolean(
        editImage && editQualityReport?.checks.some((c) => c.status === 'warn'),
      );
      await adminUpdateProduct(editingProduct.id, form);
      setEditingProduct(null);
      setToastMsg(
        `Product updated. Tip: Upload a clear, full-view product photo where the pattern, print, border and embroidery are clearly visible.${
          hadWarnings ? ' (Image quality warnings were overridden.)' : ''
        }`,
      );
      await onRefresh();
    } catch (err) {
      setEditMsg(err instanceof ApiClientError ? err.message : 'Failed to update product.');
    }
  };

  const handleToggleProduct = async (
    p: AdminProductDTO,
    patch: { isActive?: boolean; tryOnEnabled?: boolean },
  ) => {
    setToastMsg(null);
    try {
      await adminUpdateProduct(p.id, patch);
      await onRefresh();
    } catch (err) {
      setBulkMsg(err instanceof ApiClientError ? err.message : 'Failed to update product.');
    }
  };

  const handleBulkSetAudience = async () => {
    if (selectedIds.length === 0) return;
    setBulkMsg(null);
    try {
      const res = await adminBulkSetAudience(selectedIds, bulkAudience);
      setSelectedIds([]);
      setBulkMsg(`Updated audience to ${PRODUCT_AUDIENCE_LABELS[bulkAudience]} for ${res.updatedCount} products.`);
      await onRefresh();
    } catch (err) {
      setBulkMsg(err instanceof ApiClientError ? err.message : 'Bulk update failed.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await adminExportProductsCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'products-export.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setCsvMsg(err instanceof ApiClientError ? err.message : 'Export failed.');
    }
  };

  const handleImportCsv = async (e: FormEvent) => {
    e.preventDefault();
    setCsvMsg(null);
    if (!storeId || !csvText.trim()) return;
    try {
      const res = await adminImportProductsCsv(storeId, csvText);
      setCsvMsg(`Imported ${res.importedCount} products successfully.`);
      setCsvText('');
      await onRefresh();
    } catch (err) {
      setCsvMsg(err instanceof ApiClientError ? err.message : 'CSV import failed.');
    }
  };

  return (
    <div className="mt-6 space-y-6">
      {!bannerDismissed && needsAudienceCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>{needsAudienceCount}</strong>{' '}
              {needsAudienceCount === 1 ? 'product needs' : 'products need'} an audience before
              virtual try-on is available.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterNeedsAudience(true)}
              className="rounded-lg bg-amber-900 px-3 py-1.5 font-medium text-white hover:bg-amber-800"
            >
              Show Needs Audience
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-4 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreateProduct(e)}
        className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Plus className="h-4 w-4" />
            Add Verified Product
          </h2>
          <button
            type="button"
            onClick={() => setShowCsvPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <Upload className="h-3.5 w-3.5" />
            CSV Import / Export
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <input
            placeholder="SKU (e.g. SKU-NEW-1)"
            required
            value={newSku}
            onChange={(e) => setNewSku(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Product Name"
            required
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setNewAudienceConflictConfirmed(false);
            }}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Category"
            required
            value={newCategory}
            onChange={(e) => {
              setNewCategory(e.target.value);
              setNewAudienceConflictConfirmed(false);
            }}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Price"
            type="number"
            step="0.01"
            required
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            placeholder="Description (optional)"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            className="sm:col-span-2 rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Sizes (e.g. S,M,L,XL)"
            value={newSizes}
            onChange={(e) => setNewSizes(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-stone-700">
              Audience <span className="text-red-600">*</span>
            </label>
            <select
              required
              aria-label="New Product Audience"
              value={effectiveNewAudience}
              onChange={(e) => {
                setNewAudience(e.target.value as ProductAudience | '');
                setNewAudienceManual(true);
                setNewAudienceConflictConfirmed(false);
              }}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="">Select audience...</option>
              {PRODUCT_AUDIENCES.map((aud) => (
                <option key={aud} value={aud}>
                  {PRODUCT_AUDIENCE_LABELS[aud]}
                </option>
              ))}
            </select>
            {!newAudienceManual && suggestedForNew && (
              <p className="mt-1 text-[11px] text-stone-500">
                Suggested: {PRODUCT_AUDIENCE_LABELS[suggestedForNew]} (please confirm)
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Product Type</label>
            <select
              aria-label="New Product Type"
              value={newProductType}
              onChange={(e) => {
                const nextType = e.target.value as ProductType;
                setNewProductType(nextType);
                if (nextType === 'ACCESSORY') {
                  setNewTryOnEnabled(false);
                }
              }}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              {PRODUCT_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {PRODUCT_TYPE_LABELS[pt]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700">Size Chart</label>
            <select
              value={newSizeChartId}
              onChange={(e) => setNewSizeChartId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="">No Size Chart (hide size finder)</option>
              {sizeCharts.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name} ({sc.unit})
                </option>
              ))}
            </select>
          </div>
        </div>

        {newProductType === 'ACCESSORY' && (
          <p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">
            Accessories may not render well in virtual try-on. Test before enabling.
          </p>
        )}

        {newConflictWarning && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              {newConflictWarning}
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newAudienceConflictConfirmed}
                onChange={(e) => setNewAudienceConflictConfirmed(e.target.checked)}
                className="h-4 w-4 rounded border-amber-400"
              />
              <span>Confirm: keep {effectiveNewAudience ? PRODUCT_AUDIENCE_LABELS[effectiveNewAudience] : ''}</span>
            </label>
          </div>
        )}

        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={newTryOnEnabled}
            onChange={(e) => setNewTryOnEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300"
          />
          Enable Virtual Try-On for this product
        </label>

        <GarmentPhotoGuidance
          defaultChecklistOpen={true}
          qualityReport={newQualityReport}
          isCheckingImage={newCheckingImage}
          showAckCheckbox={newTryOnEnabled}
          photoAcknowledged={newPhotoAck}
          onPhotoAcknowledgedChange={setNewPhotoAck}
        />

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            aria-label="New Product Image"
            onChange={(e) => void handleSelectNewImage(e.target.files?.[0] ?? null)}
            className="text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            Create Product
          </button>
          {formMsg && <span className="text-xs text-red-700">{formMsg}</span>}
        </div>
      </form>

      {showCsvPanel && (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">CSV Import / Export</h3>
                  <p className="text-xs text-stone-500">
                    Required columns: sku, product_name, price, category, audience.
                    Optional: description, sizes, product_type, is_active, try_on_enabled, official_image_url.
                  </p>
                </div>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          <GarmentPhotoGuidance defaultChecklistOpen={false} />

          <form onSubmit={(e) => void handleImportCsv(e)} className="space-y-3">
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="sku,product_name,price,category,audience,product_type&#10;SKU-DHOTI-1,Cotton Dhoti,45,Traditional,MEN,GARMENT"
              className="w-full rounded-xl border border-stone-300 p-3 font-mono text-xs"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                Import CSV
              </button>
              {csvMsg && <span className="text-xs text-stone-700">{csvMsg}</span>}
            </div>
          </form>
        </div>
      )}

      {editingProduct && (
        <form
          onSubmit={(e) => void handleSaveEditProduct(e)}
          className="rounded-2xl border border-stone-900 bg-stone-50 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Edit Product: {editingProduct.productName}
              {editingProduct.source !== 'manual' && (
                <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-900">
                  Managed by integration ({editingProduct.source})
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => setEditingProduct(null)}
              className="text-xs text-stone-600 hover:text-stone-900"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input
              placeholder="Product Name"
              required
              value={editName}
              onChange={(e) => {
                setEditName(e.target.value);
                setEditAudienceConflictConfirmed(false);
              }}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder="Category"
              required
              value={editCategory}
              onChange={(e) => {
                setEditCategory(e.target.value);
                setEditAudienceConflictConfirmed(false);
              }}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder="Price"
              type="number"
              step="0.01"
              required
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <input
              placeholder="Sizes (e.g. S,M,L,XL)"
              value={editSizes}
              onChange={(e) => setEditSizes(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <input
            placeholder="Description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">
                Audience <span className="text-red-600">*</span>
              </label>
              <select
                aria-label="Edit Product Audience"
                value={editAudience}
                onChange={(e) => {
                  setEditAudience(e.target.value as ProductAudience | '');
                  setEditAudienceConflictConfirmed(false);
                }}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Not set</option>
                {PRODUCT_AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {PRODUCT_AUDIENCE_LABELS[aud]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Product Type</label>
              <select
                aria-label="Edit Product Type"
                value={editProductType}
                onChange={(e) => setEditProductType(e.target.value as ProductType)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {PRODUCT_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PRODUCT_TYPE_LABELS[pt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700">Size Chart</label>
              <select
                value={editSizeChartId}
                onChange={(e) => setEditSizeChartId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">No Size Chart</option>
                {sizeCharts.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name} ({sc.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editConflictWarning && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                {editConflictWarning}
              </p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAudienceConflictConfirmed}
                  onChange={(e) => setEditAudienceConflictConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400"
                />
                <span>Confirm: keep {editAudience ? PRODUCT_AUDIENCE_LABELS[editAudience] : ''}</span>
              </label>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={editTryOnEnabled}
              onChange={(e) => setEditTryOnEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300"
            />
            Enable Virtual Try-On for this product
          </label>

          <GarmentPhotoGuidance
            defaultChecklistOpen={false}
            qualityReport={editQualityReport}
            isCheckingImage={editCheckingImage}
            showAckCheckbox={Boolean(editImage && editTryOnEnabled)}
            photoAcknowledged={editPhotoAck}
            onPhotoAcknowledgedChange={setEditPhotoAck}
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-stone-700">
              Replace Product Image (optional):
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleSelectEditImage(e.target.files?.[0] ?? null)}
                className="ml-2 text-xs"
              />
            </label>
            <button
              type="submit"
              className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
            >
              Save Changes
            </button>
            {editMsg && <span className="text-xs text-red-600">{editMsg}</span>}
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterNeedsAudience((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
              filterNeedsAudience
                ? 'border-amber-600 bg-amber-100 text-amber-950'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            Needs audience ({needsAudienceCount})
          </button>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-1.5">
              <span className="text-xs font-medium text-stone-700">
                {selectedIds.length} selected:
              </span>
              <select
                aria-label="Bulk Set Audience"
                value={bulkAudience}
                onChange={(e) => setBulkAudience(e.target.value as ProductAudience)}
                className="rounded-lg border border-stone-300 px-2 py-1 text-xs"
              >
                {PRODUCT_AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {PRODUCT_AUDIENCE_LABELS[aud]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleBulkSetAudience()}
                className="rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-800"
              >
                Set audience
              </button>
            </div>
          )}
        </div>
        {bulkMsg && <span className="text-xs text-stone-700">{bulkMsg}</span>}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
            <tr>
              <th className="px-3 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all products"
                  checked={
                    visibleProducts.length > 0 &&
                    visibleProducts.every((p) => selectedIds.includes(p.id))
                  }
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedIds(visibleProducts.map((p) => p.id));
                    } else {
                      setSelectedIds([]);
                    }
                  }}
                />
              </th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Audience</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3">Try-On</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {visibleProducts.map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${p.productName}`}
                    checked={selectedIds.includes(p.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds((prev) => [...prev, p.id]);
                      } else {
                        setSelectedIds((prev) => prev.filter((id) => id !== p.id));
                      }
                    }}
                  />
                </td>
                <td className="px-4 py-3 font-medium">
                  <div className="flex items-center gap-3">
                    {p.imageUrl && (
                      <img
                        src={p.imageUrl}
                        alt={p.productName}
                        className="h-10 w-8 rounded object-cover bg-stone-100"
                      />
                    )}
                    <div>
                      <span>{p.productName}</span>
                      {p.source !== 'manual' && (
                        <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-900">
                          Managed by integration
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-stone-600">{p.category}</td>
                <td className="px-4 py-3">
                  {p.audience ? (
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-800">
                      {PRODUCT_AUDIENCE_LABELS[p.audience]}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                      Needs audience
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-stone-600">
                  {PRODUCT_TYPE_LABELS[p.productType ?? 'GARMENT']}
                </td>
                <td className="px-4 py-3">{formatPrice(p.price)}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleProduct(p, { isActive: !p.isActive })}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleProduct(p, { tryOnEnabled: !p.tryOnEnabled })}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      p.tryOnEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {p.tryOnEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Edit / Image
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
