import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { fetchAllImageKitFiles } from '@/lib/imagekit/sync-and-match';
import { getStore } from '@/lib/store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin' && user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
  }

  const db = await getStore();
  const [catalog, aliases, stockRows, settings] = await Promise.all([
    db.getImageCatalog(),
    db.listImageAliases(),
    db.listStockRows(),
    db.getSettings(),
  ]);

  // Unique active stock items missing an ImageKit match
  const unmatchedMap = new Map<
    string,
    { code: string; rawColor: string; color: string; category: string; totalQty: number }
  >();
  for (const row of stockRows) {
    if (row.qty <= 0 || row.imageUrl) continue;
    const k = `${row.code}::${row.color}`;
    const existing = unmatchedMap.get(k);
    if (existing) existing.totalQty += row.qty;
    else {
      unmatchedMap.set(k, {
        code: row.code,
        rawColor: row.rawColor,
        color: row.color,
        category: row.category,
        totalQty: row.qty,
      });
    }
  }

  return NextResponse.json({
    catalogCount: catalog.length,
    lastImageKitSyncAt: settings.lastImageKitSyncAt,
    aliases,
    unmatchedActiveItems: Array.from(unmatchedMap.values()),
    sampleCatalogUrls: catalog.slice(0, 60).map((c) => ({
      code: c.code,
      color: c.color,
      cat: c.cat,
      url: c.url,
    })),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      normCode?: string;
      normColor?: string;
      imageUrl?: string;
      note?: string;
      aliasId?: string;
    };

    const db = await getStore();

    if (body.action === 'sync') {
      const existing = await db.getImageCatalog();
      const synced = await fetchAllImageKitFiles(existing);
      await db.replaceImageCatalog(synced);
      return NextResponse.json({ ok: true, count: synced.length });
    }

    if (body.action === 'upsert_alias') {
      if (!body.normCode || !body.normColor || !body.imageUrl) {
        return NextResponse.json(
          { error: 'Article code, color, and ImageKit URL are required.' },
          { status: 400 },
        );
      }
      const alias = await db.upsertImageAlias({
        normCode: body.normCode,
        normColor: body.normColor,
        imageUrl: body.imageUrl,
        note: body.note || '',
        createdBy: user.id,
      });
      return NextResponse.json({ alias });
    }

    if (body.action === 'delete_alias' && body.aliasId) {
      await db.deleteImageAlias(body.aliasId);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ImageKit operation failed' },
      { status: 400 },
    );
  }
}
