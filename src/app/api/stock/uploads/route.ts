import { NextResponse } from 'next/server';
import { canUploadToPlant, getCurrentUser } from '@/lib/auth/session';
import { syncStockToGitHubMirror } from '@/lib/mirror/github';
import { getStore } from '@/lib/store';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role === 'distributor') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  const url = new URL(req.url);
  const plantId = url.searchParams.get('plantId') || undefined;
  const db = await getStore();
  const [plants, uploads] = await Promise.all([db.getPlants(), db.listUploads(plantId, 40)]);

  const allowedPlantIds = new Set(
    user.role === 'super_admin' ? plants.map((p) => p.id) : user.plants.map((p) => p.plantId),
  );

  const visibleUploads = uploads
    .filter((u) => allowedPlantIds.has(u.plantId))
    .map(({ rawJson: _raw, itemsSnapshot: _snap, ...summary }) => summary);

  return NextResponse.json({ uploads: visibleUploads, plants });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role === 'distributor') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { action?: string; uploadId?: string };
    if (body.action !== 'rollback' || !body.uploadId) {
      return NextResponse.json({ error: 'Invalid action or uploadId' }, { status: 400 });
    }

    const db = await getStore();
    const existingUploads = await db.listUploads(undefined, 200);
    const target = existingUploads.find((u) => u.id === body.uploadId);
    if (!target) {
      return NextResponse.json({ error: 'Upload record not found' }, { status: 404 });
    }
    if (!canUploadToPlant(user, target.plantId)) {
      return NextResponse.json(
        { error: `No rollback permission for plant "${target.plantId}".` },
        { status: 403 },
      );
    }

    const restored = await db.rollbackUpload(target.id, user.id, user.name);
    const [plants, allStockRows, allUploads] = await Promise.all([
      db.getPlants(),
      db.listStockRows(),
      db.listUploads(undefined, 200),
    ]);
    await syncStockToGitHubMirror({
      plantId: target.plantId,
      uploadedByName: user.name,
      plants,
      allStockRows,
      uploadsCount: allUploads.length,
    });

    const { rawJson: _r, itemsSnapshot: _s, ...summary } = restored;
    return NextResponse.json({ upload: summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Rollback failed' },
      { status: 400 },
    );
  }
}
