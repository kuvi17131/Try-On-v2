import { KeyRound, LogOut, RefreshCw, Shield } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  AdminApiStatusResponse,
  AdminProductDTO,
  AdminStoreDTO,
  SizeChartDTO,
  SyncRunDTO,
  UsageSummaryResponse,
} from '@tryon/shared-types';
import { AdminCatalogueTab } from '../components/AdminCatalogueTab';
import { AdminIntegrationTab } from '../components/AdminIntegrationTab';
import { AdminSizeChartsTab } from '../components/AdminSizeChartsTab';
import {
  adminGetApiStatus,
  adminGetHistory,
  adminListProducts,
  adminListSizeCharts,
  adminListStores,
  adminListSyncRuns,
  adminLogin,
  adminLogout,
  adminMe,
  adminRotateStoreKey,
  adminRunLiveCheck,
  ApiClientError,
} from '../services/api';

type AdminTab = 'stores' | 'catalogue' | 'size-charts' | 'integration' | 'usage' | 'status';

export function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('stores');
  const [stores, setStores] = useState<AdminStoreDTO[]>([]);
  const [sizeCharts, setSizeCharts] = useState<SizeChartDTO[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDTO[]>([]);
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

  const loadAdminData = useCallback(async () => {
    const [s, p, h, st, sc, sr] = await Promise.all([
      adminListStores(),
      adminListProducts(),
      adminGetHistory(),
      adminGetApiStatus(),
      adminListSizeCharts(),
      adminListSyncRuns(),
    ]);
    setStores(s);
    setProducts(p);
    setSummary(h.summary);
    setJobs(h.jobs);
    setApiStatus(st);
    setSizeCharts(sc);
    setSyncRuns(sr);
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
        {(['stores', 'catalogue', 'size-charts', 'integration', 'usage', 'status'] as AdminTab[]).map((t) => (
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
        <AdminCatalogueTab
          storeId={stores[0]?.id ?? ''}
          products={products}
          sizeCharts={sizeCharts}
          onRefresh={loadAdminData}
        />
      )}

      {tab === 'integration' && (
        <AdminIntegrationTab
          stores={stores}
          products={products}
          syncRuns={syncRuns}
          onRefresh={loadAdminData}
        />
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
