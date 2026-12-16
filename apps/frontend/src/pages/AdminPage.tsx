import { KeyRound, LogOut, Plus, RefreshCw, Shield } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  AdminApiStatusResponse,
  AdminProductDTO,
  AdminStoreDTO,
  SizeChartDTO,
  UsageSummaryResponse,
} from '@tryon/shared-types';
import { AdminSizeChartsTab } from '../components/AdminSizeChartsTab';
import {
  adminCreateProduct,
  adminGetApiStatus,
  adminGetHistory,
  adminListProducts,
  adminListSizeCharts,
  adminListStores,
  adminLogin,
  adminLogout,
  adminMe,
  adminRotateStoreKey,
  adminRunLiveCheck,
  adminUpdateProduct,
  ApiClientError,
} from '../services/api';
import { formatPrice } from '../utils/format';

type AdminTab = 'stores' | 'catalogue' | 'size-charts' | 'usage' | 'status';

export function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('stores');
  const [stores, setStores] = useState<AdminStoreDTO[]>([]);
  const [sizeCharts, setSizeCharts] = useState<SizeChartDTO[]>([]);
  const [rotatedKeyBanner, setRotatedKeyBanner] = useState<string | null>(null);
  const [products, setProducts] = useState<AdminProductDTO[]>([]);
  const [summary, setSummary] = useState<UsageSummaryResponse | null>(null);
  const [jobs, setJobs] = useState<
    Array<{
      jobId: string;
      status: string;
      productName: string;
      errorCode?: string;
      createdAt: string;
    }>
  >([]);
  const [apiStatus, setApiStatus] = useState<AdminApiStatusResponse | null>(null);
  const [liveCheckResult, setLiveCheckResult] = useState<string | null>(null);

  // Add product form
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('Tops');
  const [newPrice, setNewPrice] = useState('85');
  const [newSizes, setNewSizes] = useState('S,M,L,XL');
  const [newSizeChartId, setNewSizeChartId] = useState('');
  const [newImage, setNewImage] = useState<File | null>(null);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // Edit existing product modal/panel
  const [editingProduct, setEditingProduct] = useState<AdminProductDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editSizes, setEditSizes] = useState('');
  const [editSizeChartId, setEditSizeChartId] = useState('');
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editMsg, setEditMsg] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    const [s, p, h, st, sc] = await Promise.all([
      adminListStores(),
      adminListProducts(),
      adminGetHistory(),
      adminGetApiStatus(),
      adminListSizeCharts(),
    ]);
    setStores(s);
    setProducts(p);
    setSummary(h.summary);
    setJobs(h.jobs);
    setApiStatus(st);
    setSizeCharts(sc);
  }, []);

  useEffect(() => {
    adminMe()
      .then((res) => {
        setAdminEmail(res.email);
        return loadAdminData();
      })
      .catch(() => {
        setAdminEmail(null);
      })
      .finally(() => setAuthChecked(true));
  }, [loadAdminData]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await adminLogin(loginEmail, loginPassword);
      setAdminEmail(res.email);
      await loadAdminData();
    } catch (err) {
      setLoginError(err instanceof ApiClientError ? err.message : 'Login failed.');
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setAdminEmail(null);
  };

  const handleRotateKey = async (storeId: string) => {
    const res = await adminRotateStoreKey(storeId);
    setRotatedKeyBanner(`New key for store ${res.storeId}: ${res.storeKey} (${res.note})`);
  };

  const handleToggleProduct = async (
    productId: string,
    patch: { isActive?: boolean; tryOnEnabled?: boolean },
  ) => {
    await adminUpdateProduct(productId, patch);
    await loadAdminData();
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    const storeId = stores[0]?.id;
    if (!storeId || !newImage) {
      setFormMsg('Store and official garment image are required.');
      return;
    }
    const form = new FormData();
    form.append('storeId', storeId);
    form.append('externalProductId', newSku);
    form.append('productName', newName);
    if (newDescription.trim()) form.append('description', newDescription.trim());
    form.append('category', newCategory);
    form.append('price', newPrice);
    if (newSizes.trim()) form.append('sizes', newSizes.trim());
    if (newSizeChartId) form.append('sizeChartId', newSizeChartId);
    form.append('image', newImage);

    try {
      await adminCreateProduct(form);
      setNewSku('');
      setNewName('');
      setNewDescription('');
      setNewImage(null);
      setFormMsg('Product created.');
      await loadAdminData();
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
    setEditImage(null);
    setEditMsg(null);
  };

  const handleSaveEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setEditMsg(null);

    const form = new FormData();
    form.append('productName', editName);
    form.append('description', editDescription);
    form.append('category', editCategory);
    form.append('price', editPrice);
    form.append('sizes', editSizes);
    form.append('sizeChartId', editSizeChartId);
    if (editImage) {
      form.append('image', editImage);
    }

    try {
      await adminUpdateProduct(editingProduct.id, form);
      setEditingProduct(null);
      await loadAdminData();
    } catch (err) {
      setEditMsg(err instanceof ApiClientError ? err.message : 'Failed to update product.');
    }
  };

  const handleLiveCheck = async () => {
    const confirmed = window.confirm(
      'This will send one real request to Photoroom and consume 1 sandbox quota call. Continue?',
    );
    if (!confirmed) return;
    setLiveCheckResult('Running live check...');
    try {
      const res = await adminRunLiveCheck();
      setLiveCheckResult(`Success: received ${res.contentType} (${res.bytes} bytes).`);
    } catch (err) {
      setLiveCheckResult(
        `Failed: ${err instanceof ApiClientError ? err.message : 'Unknown error'}`,
      );
    }
  };

  if (!authChecked) {
    return <div className="mx-auto max-w-4xl p-8 text-sm text-stone-500">Checking session...</div>;
  }

  if (!adminEmail) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <form
          onSubmit={(e) => void handleLogin(e)}
          className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-stone-800" />
            <h1 className="text-xl font-semibold">Admin Sign In</h1>
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Separate from public store keys. Protected by httpOnly JWT cookie.
          </p>

          {loginError && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{loginError}</p>
          )}

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-stone-700">Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Sign In
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold">Store &amp; Try-On Admin</h1>
          <p className="text-xs text-stone-500">Signed in as {adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {(['stores', 'catalogue', 'size-charts', 'usage', 'status'] as AdminTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-sm font-medium capitalize ${
              tab === t
                ? 'bg-stone-900 text-white'
                : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'stores' && (
        <div className="mt-6 space-y-4">
          {rotatedKeyBanner && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-mono text-amber-900">
              {rotatedKeyBanner}
            </div>
          )}
          {stores.map((store) => (
            <div
              key={store.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5"
            >
              <div>
                <h2 className="font-semibold text-stone-900">{store.storeName}</h2>
                <p className="text-xs text-stone-500">
                  ID: {store.id} · Domain: {store.websiteDomain}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRotateKey(store.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-medium hover:bg-stone-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Rotate Store Key
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'catalogue' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={(e) => void handleCreateProduct(e)}
            className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3"
          >
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Plus className="h-4 w-4" />
              Add Verified Product
            </h2>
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
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Category"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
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
            <select
              value={newSizeChartId}
              onChange={(e) => setNewSizeChartId(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="">No Size Chart (hide size finder)</option>
              {sizeCharts.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  Size Chart: {sc.name} ({sc.unit})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                onChange={(e) => setNewImage(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                Create Product
              </button>
              {formMsg && <span className="text-xs text-stone-600">{formMsg}</span>}
            </div>
          </form>

          {editingProduct && (
            <form
              onSubmit={(e) => void handleSaveEditProduct(e)}
              className="rounded-2xl border border-stone-900 bg-stone-50 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  Edit Product: {editingProduct.productName}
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
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  placeholder="Category"
                  required
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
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
              <select
                value={editSizeChartId}
                onChange={(e) => setEditSizeChartId(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">No Size Chart</option>
                {sizeCharts.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    Size Chart: {sc.name} ({sc.unit})
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-medium text-stone-700">
                  Replace Garment Image (optional):
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setEditImage(e.target.files?.[0] ?? null)}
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

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3">Try-On</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-3">
                        {p.imageUrl && (
                          <img
                            src={p.imageUrl}
                            alt={p.productName}
                            className="h-10 w-8 rounded object-cover bg-stone-100"
                          />
                        )}
                        <span>{p.productName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{p.category}</td>
                    <td className="px-4 py-3">{formatPrice(p.price)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleProduct(p.id, { isActive: !p.isActive })}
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
                        onClick={() =>
                          void handleToggleProduct(p.id, { tryOnEnabled: !p.tryOnEnabled })
                        }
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
      )}

      {tab === 'size-charts' && stores[0] && (
        <AdminSizeChartsTab
          storeId={stores[0].id}
          charts={sizeCharts}
          onRefresh={loadAdminData}
        />
      )}

      {tab === 'usage' && summary && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Total / Success / Failed</p>
              <p className="mt-1 text-xl font-semibold">
                {summary.total} / {summary.success} / {summary.failed}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Daily Sandbox Usage</p>
              <p className="mt-1 text-xl font-semibold">
                {summary.dailyUsed} / {summary.dailyLimit}
              </p>
              <p className="text-xs text-stone-500">{summary.dailyRemaining} remaining</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Monthly Sandbox Usage</p>
              <p className="mt-1 text-xl font-semibold">
                {summary.monthlyUsed} / {summary.monthlyLimit}
              </p>
              <p className="text-xs text-stone-500">{summary.monthlyRemaining} remaining</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <p className="text-xs text-stone-500">Mode</p>
              <p className="mt-1 text-xl font-semibold uppercase">{summary.mode}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Job ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Error</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {jobs.map((j) => (
                  <tr key={j.jobId}>
                    <td className="px-4 py-2.5 font-mono">{j.jobId.slice(0, 8)}...</td>
                    <td className="px-4 py-2.5">{j.productName}</td>
                    <td className="px-4 py-2.5 font-medium">{j.status}</td>
                    <td className="px-4 py-2.5 text-red-600">{j.errorCode ?? '—'}</td>
                    <td className="px-4 py-2.5 text-stone-500">
                      {new Date(j.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'status' && apiStatus && (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold">Photoroom Configuration (Read-Only)</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-stone-500">API Key Configured</dt>
              <dd className="font-medium">{apiStatus.configured ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Mode / Key Prefix Valid</dt>
              <dd className="font-medium">
                {apiStatus.mode} ({apiStatus.keyPrefixValid ? 'valid' : 'invalid'})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Endpoint</dt>
              <dd className="font-mono text-xs">{apiStatus.apiUrl}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Max Upload Size</dt>
              <dd className="font-medium">{apiStatus.maxUploadSizeMb} MB</dd>
            </div>
          </dl>

          <div className="border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={() => void handleLiveCheck()}
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold hover:bg-stone-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Run Live Check (uses 1 sandbox call)
            </button>
            {liveCheckResult && <p className="mt-2 text-xs text-stone-700">{liveCheckResult}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
