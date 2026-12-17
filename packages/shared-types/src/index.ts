export * from './audience.js';
import type { ProductAudience, ProductType, UploadSection } from './audience.js';

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
}

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  mode: 'sandbox' | 'production';
}

export interface ProductDTO {
  id: string;
  storeId: string;
  sku: string;
  productName: string;
  description: string | null;
  price: number;
  currency: string;
  category: string;
  imageUrl: string;
  isActive: boolean;
  tryOnEnabled: boolean;
  tryOnLocalOverride: boolean;
  source: string;
  productPageUrl: string | null;
  sizes: string[];
  sizeChartId: string | null;
  hasSizeChart: boolean;
  audience: ProductAudience | null;
  productType: ProductType;
  tryOnAvailableFor: UploadSection[];
  syncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListResponse {
  products: ProductDTO[];
  categories: string[];
}

export interface UploadResponse {
  uploadId: string;
  mimeType: string;
  fileSize: number;
  section: UploadSection;
  isKidsSection: boolean;
  expiresAt: string;
}

export interface TryOnGenerateRequest {
  productId: string;
  uploadId: string;
}

export type TryOnJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface TryOnGenerateResponse {
  jobId: string;
  status: TryOnJobStatus;
  productId: string;
  uploadId: string;
  duplicate?: boolean;
}

export interface TryOnJobResponse {
  jobId: string;
  status: TryOnJobStatus;
  productId: string;
  productName: string;
  productImageUrl: string;
  uploadId: string;
  sandbox: boolean;
  resultUrl?: string;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface TryOnHistoryResponse {
  jobs: TryOnJobResponse[];
}

export interface UsageSummaryResponse {
  total: number;
  success: number;
  failed: number;
  dailyUsed: number;
  dailyLimit: number;
  dailyRemaining: number;
  monthlyUsed: number;
  monthlyLimit: number;
  monthlyRemaining: number;
  mode: 'sandbox' | 'production';
}

export interface AdminStoreDTO {
  id: string;
  storeName: string;
  websiteDomain: string;
  allowedOrigins: string[];
  hasIntegrationSecret: boolean;
  createdAt: string;
}

export interface WidgetConfigResponse {
  eligible: boolean;
  reason?: string;
  productId?: string;
  sku: string;
  productName?: string;
  allowedSections: UploadSection[];
  label?: string;
}

export interface SyncRunDTO {
  id: string;
  storeId: string;
  source: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  totalCount: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: Array<{ sku?: string; message: string }>;
}

export interface AdminProductDTO extends ProductDTO {
  hasOfficialImageKey: boolean;
  officialImageUrl: string | null;
}

export interface AdminUsageHistoryItem {
  id: string;
  jobId: string | null;
  productId: string;
  provider: string;
  status: string;
  providerHttpStatus: number | null;
  createdAt: string;
}

export interface AdminApiStatusResponse {
  configured: boolean;
  mode: 'sandbox' | 'production';
  apiUrl: string;
  keyPrefixValid: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  maxUploadSizeMb: number;
}

export type MeasurementUnit = 'CM' | 'IN';
export type FitPreference = 'SLIM' | 'REGULAR' | 'LOOSE';
export type MeasurementStatus = 'TIGHT' | 'GOOD' | 'LOOSE';
export type RecommendationConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export interface SizeRecommendationRequest {
  unit: MeasurementUnit;
  height: number;
  chest?: number;
  waist?: number;
  hips?: number;
  fitPreference: FitPreference;
}

export interface MeasurementEvaluation {
  name: 'height' | 'chest' | 'waist' | 'hips';
  status: MeasurementStatus;
  note: string;
}

export type SizeRecommendationResponse =
  | {
      available: true;
      recommendedSize: string;
      alternativeSize?: string;
      confidence: RecommendationConfidence;
      perMeasurement: MeasurementEvaluation[];
      missingInputs: Array<'chest' | 'waist' | 'hips'>;
      disclaimer: string;
    }
  | {
      available: false;
      reason: string;
    };

export interface SizeChartRowDTO {
  id?: string;
  sizeLabel: string;
  heightMin: number | null;
  heightMax: number | null;
  chestMin: number | null;
  chestMax: number | null;
  waistMin: number | null;
  waistMax: number | null;
  hipMin: number | null;
  hipMax: number | null;
  sortOrder: number;
}

export interface GarmentQualityCheckItem {
  id: 'resolution' | 'blur' | 'brightness' | 'contrast' | 'subject_area';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface GarmentImageQualityReport {
  valid: boolean;
  hardFail: boolean;
  width: number;
  height: number;
  shortSide: number;
  recommendedShortSide: number;
  minShortSide: number;
  checks: GarmentQualityCheckItem[];
}

export interface SizeChartDTO {
  id: string;
  storeId: string;
  name: string;
  unit: MeasurementUnit;
  rows: SizeChartRowDTO[];
  createdAt: string;
  updatedAt: string;
}
