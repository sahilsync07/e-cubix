import type {
  AggregatedCatalogItem,
  Plant,
  PlantBreakdownEntry,
  PlantStockRow,
} from '../types';

/**
 * Aggregates live plant_stock rows across all 6 plant heads / 7 plant units.
 * Collapsed storefront cards use totalQty; expanded modal shows per-plant & size/MRP breakdown.
 */
export function aggregatePlantStock(
  rows: PlantStockRow[],
  plants: Plant[],
  options: { includeZero?: boolean } = {},
): AggregatedCatalogItem[] {
  const plantMap = new Map(plants.map((p) => [p.id, p]));
  const grouped = new Map<
    string,
    {
      code: string;
      color: string;
      category: AggregatedCatalogItem['category'];
      totalQty: number;
      unit: string;
      mrps: number[];
      sizes: Set<string>;
      imageUrl: string | null;
      gallerySet: Set<string>;
      matchType: AggregatedCatalogItem['matchType'];
      updatedAt: string;
      byPlant: Map<string, PlantBreakdownEntry>;
    }
  >();

  for (const row of rows) {
    if (!options.includeZero && row.qty <= 0) continue;

    const key = `${row.code}::${row.color}::${row.category}`;
    let agg = grouped.get(key);
    if (!agg) {
      agg = {
        code: row.code,
        color: row.color,
        category: row.category,
        totalQty: 0,
        unit: row.unit || 'PAIRS',
        mrps: [],
        sizes: new Set<string>(),
        imageUrl: row.imageUrl,
        gallerySet: new Set(row.galleryUrls || []),
        matchType: row.matchType,
        updatedAt: row.updatedAt,
        byPlant: new Map<string, PlantBreakdownEntry>(),
      };
      grouped.set(key, agg);
    }

    agg.totalQty += row.qty;
    if (row.mrp !== null && Number.isFinite(row.mrp)) agg.mrps.push(row.mrp);
    if (row.sizeRange) agg.sizes.add(row.sizeRange);
    if (!agg.imageUrl && row.imageUrl) {
      agg.imageUrl = row.imageUrl;
      agg.matchType = row.matchType;
    }
    for (const u of row.galleryUrls || []) agg.gallerySet.add(u);
    if (row.updatedAt > agg.updatedAt) agg.updatedAt = row.updatedAt;

    const plantMeta = plantMap.get(row.plantId);
    let pb = agg.byPlant.get(row.plantId);
    if (!pb) {
      pb = {
        plantId: row.plantId,
        plantName: plantMeta?.name || row.plantId,
        headName: plantMeta?.headName || '',
        qty: 0,
        unit: row.unit || 'PAIRS',
        sizes: [],
        updatedAt: row.updatedAt,
      };
      agg.byPlant.set(row.plantId, pb);
    }
    pb.qty += row.qty;
    if (row.updatedAt > pb.updatedAt) pb.updatedAt = row.updatedAt;
    pb.sizes.push({
      sizeRange: row.sizeRange || 'Standard',
      mrp: row.mrp,
      qty: row.qty,
      unit: row.unit || 'PAIRS',
    });
  }

  const result: AggregatedCatalogItem[] = [];
  for (const [key, agg] of grouped) {
    if (!options.includeZero && agg.totalQty <= 0) continue;

    const plantsList = Array.from(agg.byPlant.values()).sort((a, b) => b.qty - a.qty);
    result.push({
      key,
      code: agg.code,
      color: agg.color,
      category: agg.category,
      totalQty: agg.totalQty,
      unit: agg.unit,
      mrpMin: agg.mrps.length ? Math.min(...agg.mrps) : null,
      mrpMax: agg.mrps.length ? Math.max(...agg.mrps) : null,
      sizes: Array.from(agg.sizes).sort(),
      imageUrl: agg.imageUrl,
      galleryUrls: Array.from(agg.gallerySet),
      matchType: agg.matchType,
      plants: plantsList,
      updatedAt: agg.updatedAt,
    });
  }

  // Newest uploads / highest code first
  result.sort((a, b) => {
    const timeCmp = b.updatedAt.localeCompare(a.updatedAt);
    if (timeCmp !== 0) return timeCmp;
    return a.code.localeCompare(b.code);
  });

  return result;
}
