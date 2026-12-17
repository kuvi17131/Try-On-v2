-- AlterTable Store: allowed_origins and integration_secret_hash
ALTER TABLE "Store"
  ADD COLUMN "allowed_origins" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "integration_secret_hash" TEXT;

CREATE UNIQUE INDEX "Store_integration_secret_hash_key" ON "Store"("integration_secret_hash");

-- AlterTable Product: rename external_product_id -> sku and add integration fields
ALTER TABLE "Product" RENAME COLUMN "external_product_id" TO "sku";
ALTER INDEX "Product_store_id_external_product_id_key" RENAME TO "Product_store_id_sku_key";

ALTER TABLE "Product"
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN "image_source_url" TEXT,
  ADD COLUMN "image_etag" TEXT,
  ADD COLUMN "image_sha256" TEXT,
  ADD COLUMN "product_page_url" TEXT,
  ADD COLUMN "gallery_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "try_on_local_override" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN "synced_at" TIMESTAMP(3);

-- CreateTable SyncRun
CREATE TABLE "SyncRun" (
  "id" TEXT NOT NULL,
  "store_id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  "total_count" INTEGER NOT NULL DEFAULT 0,
  "created_count" INTEGER NOT NULL DEFAULT 0,
  "updated_count" INTEGER NOT NULL DEFAULT 0,
  "skipped_count" INTEGER NOT NULL DEFAULT 0,
  "error_count" INTEGER NOT NULL DEFAULT 0,
  "errors" JSONB,

  CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SyncRun_store_id_started_at_idx" ON "SyncRun"("store_id", "started_at");

ALTER TABLE "SyncRun"
  ADD CONSTRAINT "SyncRun_store_id_fkey"
  FOREIGN KEY ("store_id") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
