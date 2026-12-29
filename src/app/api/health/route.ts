import { NextResponse } from 'next/server';
import { getStore } from '@/lib/store';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  const isCronAuthorized = !secret || auth === `Bearer ${secret}`;

  try {
    const db = await getStore();
    const [plants, stockRows] = await Promise.all([db.getPlants(), db.listStockRows()]);
    return NextResponse.json({
      ok: true,
      mode: db.mode,
      cronAuthorized: isCronAuthorized,
      plantsCount: plants.length,
      stockRowsCount: stockRows.length,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Health check failed' },
      { status: 500 },
    );
  }
}
