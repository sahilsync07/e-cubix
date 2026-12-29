import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { aggregatePlantStock } from '@/lib/catalog/aggregate';
import { fetchMirrorSnapshotFromGitHub } from '@/lib/mirror/github';
import { getStore } from '@/lib/store';
import { CatalogClient } from '@/components/CatalogClient';
import type { AggregatedCatalogItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const db = await getStore();
  let source = 'primary_db';
  let plants: Awaited<ReturnType<typeof db.getPlants>> = [];
  let items: AggregatedCatalogItem[] = [];

  try {
    const [fetchedPlants, rows] = await Promise.all([db.getPlants(), db.listStockRows()]);
    plants = fetchedPlants;
    items = aggregatePlantStock(rows, plants, { includeZero: false });
  } catch {
    try {
      const snap = await fetchMirrorSnapshotFromGitHub();
      source = 'github_mirror';
      plants = snap.plants;
      items = aggregatePlantStock(snap.stockRows, snap.plants, { includeZero: false });
    } catch {
      plants = await db.getPlants().catch(() => []);
      items = [];
    }
  }

  return (
    <CatalogClient
      user={user}
      initialItems={items}
      initialPlants={plants}
      initialSource={source}
    />
  );
}
