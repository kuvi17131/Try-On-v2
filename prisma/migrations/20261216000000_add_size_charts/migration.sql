-- CreateEnum
CREATE TYPE "MeasurementUnit" AS ENUM ('CM', 'IN');

-- CreateTable
CREATE TABLE "SizeChart" (
    "id" TEXT NOT NULL,
    "store_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "MeasurementUnit" NOT NULL DEFAULT 'CM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SizeChart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SizeChartRow" (
    "id" TEXT NOT NULL,
    "size_chart_id" TEXT NOT NULL,
    "size_label" TEXT NOT NULL,
    "height_min" DOUBLE PRECISION,
    "height_max" DOUBLE PRECISION,
    "chest_min" DOUBLE PRECISION,
    "chest_max" DOUBLE PRECISION,
    "waist_min" DOUBLE PRECISION,
    "waist_max" DOUBLE PRECISION,
    "hip_min" DOUBLE PRECISION,
    "hip_max" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SizeChartRow_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "size_chart_id" TEXT;

-- CreateIndex
CREATE INDEX "SizeChart_store_id_idx" ON "SizeChart"("store_id");

-- CreateIndex
CREATE INDEX "SizeChartRow_size_chart_id_idx" ON "SizeChartRow"("size_chart_id");

-- CreateIndex
CREATE UNIQUE INDEX "SizeChartRow_size_chart_id_size_label_key" ON "SizeChartRow"("size_chart_id", "size_label");

-- CreateIndex
CREATE INDEX "Product_size_chart_id_idx" ON "Product"("size_chart_id");

-- AddForeignKey
ALTER TABLE "SizeChart" ADD CONSTRAINT "SizeChart_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizeChartRow" ADD CONSTRAINT "SizeChartRow_size_chart_id_fkey" FOREIGN KEY ("size_chart_id") REFERENCES "SizeChart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_size_chart_id_fkey" FOREIGN KEY ("size_chart_id") REFERENCES "SizeChart"("id") ON DELETE SET NULL ON UPDATE CASCADE;
