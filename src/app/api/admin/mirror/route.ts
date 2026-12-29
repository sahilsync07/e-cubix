import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { fetchMirrorSnapshotFromGitHub, syncStockToGitHubMirror } from '@/lib/mirror/github';
import { getStore } from '@/lib/store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  const db = await getStore();
  const [settings, stockRows] = await Promise.all([db.getSettings(), db.listStockRows()]);
  const githubConfigured = Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_MIRROR_REPO);

  return NextResponse.json({
    mode: db.mode,
    githubConfigured,
    githubRepo: process.env.GITHUB_MIRROR_REPO || null,
    stockRowsCount: stockRows.length,
    settings,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { action?: 'push' | 'restore' };
    const db = await getStore();

    if (body.action === 'push') {
      const [plants, allStockRows, uploads] = await Promise.all([
        db.getPlants(),
        db.listStockRows(),
        db.listUploads(undefined, 200),
      ]);
      const targetPlantId = plants[0]?.id || 'eurostar';
      const mirror = await syncStockToGitHubMirror({
        plantId: targetPlantId,
        uploadedByName: user.name,
        plants,
        allStockRows,
        uploadsCount: uploads.length,
      });

      if (!mirror.configured) {
        return NextResponse.json(
          { error: 'GITHUB_TOKEN and GITHUB_MIRROR_REPO are not set in environment.' },
          { status: 400 },
        );
      }
      if (!mirror.ok) {
        await db.updateSettings({ lastGitHubMirrorError: mirror.error || 'Push failed' });
        return NextResponse.json({ error: mirror.error || 'Mirror push failed' }, { status: 500 });
      }

      await db.updateSettings({
        lastGitHubMirrorAt: new Date().toISOString(),
        lastGitHubMirrorError: null,
        lastGitHubCommitSha: mirror.commitSha || null,
      });
      return NextResponse.json({ ok: true, commitSha: mirror.commitSha });
    }

    if (body.action === 'restore') {
      const snapshot = await fetchMirrorSnapshotFromGitHub();
      const restoredCount = await db.restoreFromMirrorSnapshot(snapshot);
      return NextResponse.json({ ok: true, restoredCount, exportedAt: snapshot.exportedAt });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Mirror operation failed' },
      { status: 500 },
    );
  }
}
