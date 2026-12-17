-- CreateEnum
CREATE TYPE "ProductAudience" AS ENUM ('MEN', 'WOMEN', 'UNISEX_ADULT', 'BOYS', 'GIRLS', 'UNISEX_KIDS');

-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('GARMENT', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "UploadSection" AS ENUM ('MENSWEAR', 'WOMENSWEAR', 'BOYS', 'GIRLS');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "audience" "ProductAudience",
ADD COLUMN "product_type" "ProductType" NOT NULL DEFAULT 'GARMENT';

-- AlterTable
ALTER TABLE "Upload" ADD COLUMN "section" "UploadSection",
ADD COLUMN "guardian_confirmed_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Product_store_id_audience_idx" ON "Product"("store_id", "audience");
