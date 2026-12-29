import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { aggregatePlantStock } from '@/lib/catalog/aggregate';
import { fetchMirrorSnapshotFromGitHub } from '@/lib/mirror/github';
import { getStore } from '@/lib/store';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const url = new URL(req.url);
  const plantId = url.searchParams.get('plantId') || undefined;
  const includeZero =
    url.searchParams.get('includeZero') === 'true' &&
    (user.role === 'super_admin' || user.role === 'admin');

  const db = await getStore();
  let source: 'primary_db' | 'github_mirror' = 'primary_db';

  try {
    const [plants, rows] = await Promise.all([db.getPlants(), db.listStockRows(plantId)]);
    const items = aggregatePlantStock(rows, plants, { includeZero });
    return NextResponse.json({
      source,
      mode: db.mode,
      plants,
      totalCatalogStyles: items.length,
      items,
    });
  } catch (primaryErr) {
    // Automatic failover to private GitHub JSON mirror if primary DB is paused/down
    try {
      const snap = await fetchMirrorSnapshotFromGitHub();
      source = 'github_mirror';
      const rows = plantId
        ? snap.stockRows.filter((r) => r.plantId === plantId)
        : snap.stockRows;
      const items = aggregatePlantStock(rows, snap.plants, { includeZero });
      return NextResponse.json({
        source,
        mode: 'mirror_fallback',
        warning: primaryErr instanceof Error ? primaryErr.message : 'Primary DB unavailable',
        plants: snap.plants,
        totalCatalogStyles: items.length,
        items,
      });
    } catch {
      return NextResponse.json(
        {
          error:
            primaryErr instanceof Error ? primaryErr.message : 'Failed to load live stock catalog',
        },
        { status: 500 },
      );
    }
  }
}
