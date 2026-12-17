import type {
  AdminApiStatusResponse,
  AdminProductDTO,
  AdminStoreDTO,
  AdminUsageHistoryItem,
  ApiErrorEnvelope,
  GarmentImageQualityReport,
  ProductAudience,
  ProductDTO,
  ProductListResponse,
  ProductType,
  SizeChartDTO,
  SizeChartRowDTO,
  SizeRecommendationRequest,
  SizeRecommendationResponse,
  SyncRunDTO,
  TryOnGenerateRequest,
  TryOnGenerateResponse,
  TryOnJobResponse,
  UploadResponse,
  UploadSection,
  UsageSummaryResponse,
} from '@tryon/shared-types';

const DEFAULT_API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:5000';
const DEFAULT_STORE_KEY = (import.meta.env.VITE_STORE_KEY as string | undefined) ?? '';
const SESSION_STORAGE_KEY = 'tryon_shopper_session_token';
const STORE_KEY_STORAGE = 'tryon_demo_store_key';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getApiBaseUrl(override?: string): string {
  return (override || DEFAULT_API_BASE).replace(/\/+$/, '');
}

export function getStoreKey(override?: string): string {
  if (override) return override;
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORE_KEY_STORAGE);
    if (saved) return saved;
  }
  return DEFAULT_STORE_KEY;
}

export function getSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(SESSION_STORAGE_KEY);
}

export function saveSessionToken(token: string | null): void {
  if (typeof window === 'undefined' || !token) return;
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { apiBase?: string; storeKey?: string } = {},
): Promise<T> {
  const { apiBase, storeKey, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);

  const resolvedStoreKey = getStoreKey(storeKey);
  if (resolvedStoreKey) {
    mergedHeaders.set('x-store-key', resolvedStoreKey);
  }

  const sessionToken = getSessionToken();
  if (sessionToken) {
    mergedHeaders.set('x-session-token', sessionToken);
  }

  const response = await fetch(`${getApiBaseUrl(apiBase)}${path}`, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'include',
  });

  const returnedToken = response.headers.get('x-session-token');
  if (returnedToken) {
    saveSessionToken(returnedToken);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';

  if (!response.ok) {
    if (contentType.includes('application/json')) {
      const errBody = (await response.json()) as Partial<ApiErrorEnvelope>;
      throw new ApiClientError(
        response.status,
        errBody.error?.code ?? 'API_ERROR',
        errBody.error?.message ?? 'Request failed',
      );
    }
    throw new ApiClientError(response.status, 'API_ERROR', `Request failed (${response.status})`);
  }

  return (await response.json()) as T;
}

export async function fetchProducts(
  category?: string,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<ProductListResponse> {
  const query = category ? `?category=${encodeURIComponent(category)}` : '';
  return apiRequest<ProductListResponse>(`/api/v1/products${query}`, opts);
}

export async function fetchProductById(
  id: string,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<ProductDTO> {
  const res = await apiRequest<{ product: ProductDTO }>(`/api/v1/products/${id}`, opts);
  return res.product;
}

export async function fetchSizeRecommendation(
  productId: string,
  payload: SizeRecommendationRequest,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<SizeRecommendationResponse> {
  return apiRequest<SizeRecommendationResponse>(`/api/v1/products/${productId}/size-recommendation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...opts,
  });
}

export async function uploadPersonPhoto(
  file: File,
  consent: boolean,
  section: UploadSection,
  guardianConfirmed?: boolean,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<UploadResponse> {
  const form = new FormData();
  form.append('photo', file);
  form.append('consent', consent ? 'true' : 'false');
  form.append('section', section);
  if (guardianConfirmed) {
    form.append('guardianConfirmed', 'true');
  }
  return apiRequest<UploadResponse>('/api/v1/tryon/upload', {
    method: 'POST',
    body: form,
    ...opts,
  });
}

export async function generateTryOn(
  payload: TryOnGenerateRequest,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<TryOnGenerateResponse> {
  return apiRequest<TryOnGenerateResponse>('/api/v1/tryon/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: payload.productId,
      uploadId: payload.uploadId,
    }),
    ...opts,
  });
}

export async function fetchTryOnJob(
  jobId: string,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<TryOnJobResponse> {
  return apiRequest<TryOnJobResponse>(`/api/v1/tryon/${jobId}`, opts);
}

export async function deleteTryOnPhotoAndResult(
  jobId: string,
  opts?: { apiBase?: string; storeKey?: string },
): Promise<void> {
  await apiRequest<void>(`/api/v1/tryon/${jobId}/photo`, {
    method: 'DELETE',
    ...opts,
  });
}

// Admin API
export async function adminLogin(email: string, password: string): Promise<{ email: string }> {
  return apiRequest<{ authenticated: boolean; email: string }>('/api/v1/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function adminLogout(): Promise<void> {
  await apiRequest<void>('/api/v1/admin/logout', { method: 'POST' });
}

export async function adminMe(): Promise<{ authenticated: boolean; email: string }> {
  return apiRequest<{ authenticated: boolean; email: string }>('/api/v1/admin/me');
}

export async function adminListStores(): Promise<AdminStoreDTO[]> {
  const res = await apiRequest<{ stores: AdminStoreDTO[] }>('/api/v1/admin/stores');
  return res.stores;
}

export async function adminRotateStoreKey(
  storeId: string,
): Promise<{ storeId: string; storeKey: string; note: string }> {
  return apiRequest('/api/v1/admin/stores/' + storeId + '/rotate-key', { method: 'POST' });
}

export async function adminRotateIntegrationSecret(
  storeId: string,
): Promise<{ storeId: string; integrationSecret: string; note: string }> {
  return apiRequest('/api/v1/admin/stores/' + storeId + '/rotate-integration-secret', {
    method: 'POST',
  });
}

export async function adminUpdateAllowedOrigins(
  storeId: string,
  origins: string[],
): Promise<{ storeId: string; allowedOrigins: string[] }> {
  return apiRequest('/api/v1/admin/stores/' + storeId + '/allowed-origins', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origins }),
  });
}

export async function adminListSyncRuns(): Promise<SyncRunDTO[]> {
  const res = await apiRequest<{ syncRuns: SyncRunDTO[] }>('/api/v1/admin/integration/sync-runs');
  return res.syncRuns;
}

export async function adminTriggerMagentoSync(storeId?: string): Promise<SyncRunDTO> {
  const res = await apiRequest<{ syncRun: SyncRunDTO }>('/api/v1/admin/integration/sync-now', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(storeId ? { storeId } : {}),
  });
  return res.syncRun;
}

export async function adminListProducts(): Promise<AdminProductDTO[]> {
  const res = await apiRequest<{ products: AdminProductDTO[] }>('/api/v1/admin/products');
  return res.products;
}

export async function adminCreateProduct(form: FormData): Promise<{ id: string }> {
  return apiRequest<{ id: string }>('/api/v1/admin/products', {
    method: 'POST',
    body: form,
  });
}

export async function adminUpdateProduct(
  productId: string,
  data:
    | FormData
    | {
        isActive?: boolean;
        tryOnEnabled?: boolean;
        audience?: ProductAudience | null;
        productType?: ProductType;
      },
): Promise<void> {
  if (data instanceof FormData) {
    await apiRequest('/api/v1/admin/products/' + productId, {
      method: 'PATCH',
      body: data,
    });
    return;
  }
  await apiRequest('/api/v1/admin/products/' + productId, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export async function adminGetHistory(): Promise<{
  summary: UsageSummaryResponse;
  usageRecords: AdminUsageHistoryItem[];
  jobs: Array<{
    jobId: string;
    status: string;
    productId: string;
    productName: string;
    errorCode?: string;
    errorMessage?: string;
    createdAt: string;
    completedAt?: string;
  }>;
}> {
  return apiRequest('/api/v1/admin/history');
}

export async function adminGetApiStatus(): Promise<AdminApiStatusResponse> {
  return apiRequest<AdminApiStatusResponse>('/api/v1/admin/status');
}

export async function adminRunLiveCheck(): Promise<{
  ok: boolean;
  contentType: string;
  bytes: number;
}> {
  return apiRequest('/api/v1/admin/status/live-check', { method: 'POST' });
}

export async function adminListSizeCharts(): Promise<SizeChartDTO[]> {
  const res = await apiRequest<{ charts: SizeChartDTO[] }>('/api/v1/admin/size-charts');
  return res.charts;
}

export async function adminCreateSizeChart(payload: {
  storeId: string;
  name: string;
  unit: 'CM' | 'IN';
  rows: SizeChartRowDTO[];
}): Promise<SizeChartDTO> {
  const res = await apiRequest<{ chart: SizeChartDTO }>('/api/v1/admin/size-charts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.chart;
}

export async function adminUpdateSizeChart(
  chartId: string,
  payload: {
    storeId: string;
    name: string;
    unit: 'CM' | 'IN';
    rows: SizeChartRowDTO[];
  },
): Promise<SizeChartDTO> {
  const res = await apiRequest<{ chart: SizeChartDTO }>(`/api/v1/admin/size-charts/${chartId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.chart;
}

export async function adminDuplicateSizeChart(chartId: string): Promise<SizeChartDTO> {
  const res = await apiRequest<{ chart: SizeChartDTO }>(
    `/api/v1/admin/size-charts/${chartId}/duplicate`,
    { method: 'POST' },
  );
  return res.chart;
}

export async function adminDeleteSizeChart(chartId: string): Promise<void> {
  await apiRequest<void>(`/api/v1/admin/size-charts/${chartId}`, { method: 'DELETE' });
}

export async function adminCheckGarmentImage(file: File): Promise<GarmentImageQualityReport> {
  const form = new FormData();
  form.append('image', file);
  return apiRequest<GarmentImageQualityReport>('/api/v1/admin/products/check-image', {
    method: 'POST',
    body: form,
  });
}

export async function adminBulkSetAudience(
  productIds: string[],
  audience: ProductAudience,
): Promise<{ updatedCount: number; audience: ProductAudience }> {
  return apiRequest('/api/v1/admin/products/bulk-audience', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productIds, audience }),
  });
}

export async function adminExportProductsCsv(): Promise<string> {
  const response = await fetch(`${getApiBaseUrl()}/api/v1/admin/products/export-csv`, {
    credentials: 'include',
  });
  if (!response.ok) {
    throw new ApiClientError(response.status, 'EXPORT_FAILED', 'Failed to export products CSV');
  }
  return response.text();
}

export async function adminImportProductsCsv(
  storeId: string,
  csv: string,
): Promise<{ importedCount: number }> {
  return apiRequest('/api/v1/admin/products/import-csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storeId, csv }),
  });
}
