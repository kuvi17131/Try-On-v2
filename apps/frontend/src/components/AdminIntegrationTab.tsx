import { Copy, KeyRound, Play, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  PRODUCT_AUDIENCE_LABELS,
  type AdminProductDTO,
  type AdminStoreDTO,
  type SyncRunDTO,
} from '@tryon/shared-types';
import {
  adminRotateIntegrationSecret,
  adminRotateStoreKey,
  adminTriggerMagentoSync,
  adminUpdateAllowedOrigins,
  ApiClientError,
  getApiBaseUrl,
} from '../services/api';

interface AdminIntegrationTabProps {
  stores: AdminStoreDTO[];
  products: AdminProductDTO[];
  syncRuns: SyncRunDTO[];
  onRefresh: () => Promise<void>;
}

export function AdminIntegrationTab({
  stores,
  products,
  syncRuns,
  onRefresh,
}: AdminIntegrationTabProps) {
  const store = stores[0];
  const [newOrigin, setNewOrigin] = useState('');
  const [originError, setOriginError] = useState<string | null>(null);
  const [rotatedPublicKey, setRotatedPublicKey] = useState<string | null>(null);
  const [rotatedSecret, setRotatedSecret] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Snippet generator options
  const [snippetSku, setSnippetSku] = useState('{{PRODUCT_SKU}}');
  const [snippetTheme, setSnippetTheme] = useState<'light' | 'dark' | 'auto'>('light');
  const [snippetLabel, setSnippetLabel] = useState('Try It On Yourself');
  const [snippetSizeSelector, setSnippetSizeSelector] = useState('');
  const [snippetCartSelector, setSnippetCartSelector] = useState('');

  if (!store) {
    return (
      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
        No store configured. Run <code>npm run prisma:seed</code> first.
      </div>
    );
  }

  const apiBase = getApiBaseUrl();
  const widgetUrl = `${apiBase}/widget/widget.js`;
  const displayedKey = rotatedPublicKey ?? '<YOUR_PUBLIC_STORE_KEY>';

  const snippet = [
    `<div id="tryon-widget-container"></div>`,
    `<script`,
    `  src="${widgetUrl}"`,
    `  data-store-key="${displayedKey}"`,
    `  data-api-base="${apiBase}"`,
    `  data-sku="${snippetSku}"`,
    `  data-mount="#tryon-widget-container"`,
    `  data-theme="${snippetTheme}"`,
    snippetLabel && snippetLabel !== 'Try It On Yourself'
      ? `  data-button-label="${snippetLabel}"`
      : null,
    snippetSizeSelector ? `  data-size-selector="${snippetSizeSelector}"` : null,
    snippetCartSelector ? `  data-add-to-cart-selector="${snippetCartSelector}"` : null,
    `></script>`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleAddOrigin = async () => {
    setOriginError(null);
    const val = newOrigin.trim();
    if (!val) return;
    try {
      new URL(val);
    } catch {
      setOriginError('Enter a full origin URL, e.g. https://shop.example.com');
      return;
    }
    const next = Array.from(new Set([...store.allowedOrigins, val]));
    await adminUpdateAllowedOrigins(store.id, next);
    setNewOrigin('');
    await onRefresh();
  };

  const handleRemoveOrigin = async (origin: string) => {
    const next = store.allowedOrigins.filter((o) => o !== origin);
    await adminUpdateAllowedOrigins(store.id, next);
    await onRefresh();
  };

  const handleRotatePublicKey = async () => {
    const res = await adminRotateStoreKey(store.id);
    setRotatedPublicKey(res.storeKey);
  };

  const handleRotateSecret = async () => {
    const res = await adminRotateIntegrationSecret(store.id);
    setRotatedSecret(res.integrationSecret);
    await onRefresh();
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const run = await adminTriggerMagentoSync(store.id);
      setSyncMsg(
        `Sync ${run.status}: ${run.createdCount} created, ${run.updatedCount} updated, ${run.errorCount} errors.`,
      );
      await onRefresh();
    } catch (err) {
      setSyncMsg(err instanceof ApiClientError ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const managedProducts = products.filter((p) => p.source !== 'manual');

  return (
    <div className="mt-6 space-y-6">
      {/* Credentials */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <ShieldCheck className="h-4 w-4" />
          Store Credentials &amp; Endpoints
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 text-xs">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
            <p className="font-semibold text-stone-900">Public Store Key (Widget)</p>
            <p className="text-stone-600">
              Safe for browser script tags. Scoped to storefront/widget routes and checked against
              Allowed Origins.
            </p>
            {rotatedPublicKey && (
              <p className="rounded bg-amber-100 p-2 font-mono text-amber-950 break-all">
                New Public Key (shown once): {rotatedPublicKey}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleRotatePublicKey()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium hover:bg-stone-100"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Rotate Public Key
            </button>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2">
            <p className="font-semibold text-stone-900">Server API Secret (Catalogue Sync)</p>
            <p className="text-stone-600">
              Server-to-server only (<code>/api/v1/integration/*</code>). Status:{' '}
              <strong>{store.hasIntegrationSecret ? 'Configured' : 'Not created yet'}</strong>
            </p>
            {rotatedSecret && (
              <p className="rounded bg-amber-100 p-2 font-mono text-amber-950 break-all">
                New Server Secret (shown once): {rotatedSecret}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleRotateSecret()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium hover:bg-stone-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {store.hasIntegrationSecret ? 'Rotate Server Secret' : 'Create Server Secret'}
            </button>
          </div>
        </div>

        <div className="grid gap-2 text-xs text-stone-700 sm:grid-cols-2">
          <p>
            <strong>API Base URL:</strong> <code>{apiBase}</code>
          </p>
          <p>
            <strong>Widget Script URL:</strong> <code>{widgetUrl}</code>
          </p>
        </div>
      </div>

      {/* Allowed Origins */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-stone-900">Allowed Origins (CORS &amp; Widget)</h3>
        <div className="flex flex-wrap gap-2">
          {store.allowedOrigins.map((origin) => (
            <span
              key={origin}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-stone-50 px-3 py-1 text-xs"
            >
              <code>{origin}</code>
              <button
                type="button"
                aria-label={`Remove ${origin}`}
                onClick={() => void handleRemoveOrigin(origin)}
                className="text-stone-500 hover:text-red-700"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            placeholder="https://staging.example.com"
            value={newOrigin}
            onChange={(e) => setNewOrigin(e.target.value)}
            className="w-72 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => void handleAddOrigin()}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Origin
          </button>
          {originError && <span className="text-xs text-red-600">{originError}</span>}
        </div>
      </div>

      {/* Widget Snippet Generator */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900">
            Copy-Paste Widget Snippet (CSP-Safe, Zero Inline Script)
          </h3>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(snippet);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copied!' : 'Copy Snippet'}
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-4 text-xs">
          <input
            placeholder="SKU"
            value={snippetSku}
            onChange={(e) => setSnippetSku(e.target.value)}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5"
          />
          <select
            value={snippetTheme}
            onChange={(e) => setSnippetTheme(e.target.value as 'light' | 'dark' | 'auto')}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5"
          >
            <option value="light">Theme: Light</option>
            <option value="dark">Theme: Dark</option>
            <option value="auto">Theme: Auto</option>
          </select>
          <input
            placeholder="Size selector (optional)"
            value={snippetSizeSelector}
            onChange={(e) => setSnippetSizeSelector(e.target.value)}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5"
          />
          <input
            placeholder="Add-to-cart selector (optional)"
            value={snippetCartSelector}
            onChange={(e) => setSnippetCartSelector(e.target.value)}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5"
          />
        </div>

        <input
          placeholder="Button label"
          value={snippetLabel}
          onChange={(e) => setSnippetLabel(e.target.value)}
          className="w-full sm:w-64 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
        />

        <pre className="overflow-x-auto rounded-xl bg-stone-900 p-3.5 text-xs text-stone-100">
          {snippet}
        </pre>
      </div>

      {/* Sync Status & Magento Adapter */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">Catalogue Sync Status</h3>
            <p className="text-xs text-stone-500">
              Recent Magento REST pull runs and server-to-server sync history.
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {syncing ? 'Syncing...' : 'Run sync now'}
          </button>
        </div>
        {syncMsg && <p className="text-xs text-stone-700">{syncMsg}</p>}

        {syncRuns.length === 0 ? (
          <p className="text-xs text-stone-500">No sync runs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Created / Updated</th>
                  <th className="py-2 pr-3">Errors</th>
                  <th className="py-2">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {syncRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2 pr-3 font-medium">{run.source}</td>
                    <td className="py-2 pr-3">{run.status}</td>
                    <td className="py-2 pr-3">{run.totalCount}</td>
                    <td className="py-2 pr-3">
                      {run.createdCount} / {run.updatedCount}
                    </td>
                    <td className="py-2 pr-3">{run.errorCount}</td>
                    <td className="py-2 text-stone-500">
                      {new Date(run.startedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Integration-managed products */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-stone-900">
          Integration-Managed Products ({managedProducts.length})
        </h3>
        {managedProducts.length === 0 ? (
          <p className="text-xs text-stone-500">
            No products synced via the Integration API or Magento adapter yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Audience</th>
                  <th className="py-2 pr-3">Try-On Eligibility</th>
                  <th className="py-2">Last Synced</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {managedProducts.map((p) => {
                  const reason = !p.isActive
                    ? 'Inactive'
                    : !p.tryOnEnabled
                      ? p.tryOnLocalOverride
                        ? 'Disabled (local override)'
                        : 'Disabled'
                      : !p.audience
                        ? 'PRODUCT_AUDIENCE_NOT_SET'
                        : 'Eligible';
                  return (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono">{p.sku}</td>
                      <td className="py-2 pr-3 font-medium">{p.productName}</td>
                      <td className="py-2 pr-3">
                        {p.audience ? PRODUCT_AUDIENCE_LABELS[p.audience] : 'Not set'}
                      </td>
                      <td className="py-2 pr-3">{reason}</td>
                      <td className="py-2 text-stone-500">
                        {p.syncedAt ? new Date(p.syncedAt).toLocaleString() : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
