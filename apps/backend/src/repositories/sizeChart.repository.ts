import type { SizeChart, SizeChartRow } from '@prisma/client';
import type { MeasurementUnit, SizeChartDTO, SizeChartRowDTO } from '@tryon/shared-types';
import { getPrisma } from '../config/prisma.js';

export type SizeChartWithRows = SizeChart & { rows: SizeChartRow[] };

export function toSizeChartDTO(chart: SizeChartWithRows): SizeChartDTO {
  return {
    id: chart.id,
    storeId: chart.store_id,
    name: chart.name,
    unit: chart.unit as MeasurementUnit,
    rows: [...chart.rows]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({
        id: r.id,
        sizeLabel: r.size_label,
        heightMin: r.height_min,
        heightMax: r.height_max,
        chestMin: r.chest_min,
        chestMax: r.chest_max,
        waistMin: r.waist_min,
        waistMax: r.waist_max,
        hipMin: r.hip_min,
        hipMax: r.hip_max,
        sortOrder: r.sort_order,
      })),
    createdAt: chart.created_at.toISOString(),
    updatedAt: chart.updated_at.toISOString(),
  };
}

export class SizeChartRepository {
  async listByStore(storeId?: string): Promise<SizeChartWithRows[]> {
    return getPrisma().sizeChart.findMany({
      where: storeId ? { store_id: storeId } : undefined,
      include: { rows: { orderBy: { sort_order: 'asc' } } },
      orderBy: { created_at: 'desc' },
    });
  }

  async findById(id: string): Promise<SizeChartWithRows | null> {
    return getPrisma().sizeChart.findUnique({
      where: { id },
      include: { rows: { orderBy: { sort_order: 'asc' } } },
    });
  }

  async findByIdAndStore(id: string, storeId: string): Promise<SizeChartWithRows | null> {
    return getPrisma().sizeChart.findFirst({
      where: { id, store_id: storeId },
      include: { rows: { orderBy: { sort_order: 'asc' } } },
    });
  }

  async create(params: {
    storeId: string;
    name: string;
    unit: MeasurementUnit;
    rows: SizeChartRowDTO[];
  }): Promise<SizeChartWithRows> {
    return getPrisma().sizeChart.create({
      data: {
        store_id: params.storeId,
        name: params.name,
        unit: params.unit,
        rows: {
          create: params.rows.map((r, idx) => ({
            size_label: r.sizeLabel,
            height_min: r.heightMin,
            height_max: r.heightMax,
            chest_min: r.chestMin,
            chest_max: r.chestMax,
            waist_min: r.waistMin,
            waist_max: r.waistMax,
            hip_min: r.hipMin,
            hip_max: r.hipMax,
            sort_order: r.sortOrder ?? idx + 1,
          })),
        },
      },
      include: { rows: { orderBy: { sort_order: 'asc' } } },
    });
  }

  async update(
    id: string,
    params: {
      name: string;
      unit: MeasurementUnit;
      rows: SizeChartRowDTO[];
    },
  ): Promise<SizeChartWithRows> {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      await tx.sizeChartRow.deleteMany({ where: { size_chart_id: id } });
      return tx.sizeChart.update({
        where: { id },
        data: {
          name: params.name,
          unit: params.unit,
          rows: {
            create: params.rows.map((r, idx) => ({
              size_label: r.sizeLabel,
              height_min: r.heightMin,
              height_max: r.heightMax,
              chest_min: r.chestMin,
              chest_max: r.chestMax,
              waist_min: r.waistMin,
              waist_max: r.waistMax,
              hip_min: r.hipMin,
              hip_max: r.hipMax,
              sort_order: r.sortOrder ?? idx + 1,
            })),
          },
        },
        include: { rows: { orderBy: { sort_order: 'asc' } } },
      });
    });
  }

  async delete(id: string): Promise<void> {
    await getPrisma().sizeChart.delete({ where: { id } });
  }
}
