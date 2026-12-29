import { NextResponse } from 'next/server';
import { canUploadToPlant, getCurrentUser } from '@/lib/auth/session';
import { buildUploadPreview } from '@/lib/stock-service';

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  try {
    const body = (await req.json()) as { plantId?: string; rawJson?: unknown };
    const plantId = String(body.plantId || '').trim();
    if (!plantId) {
      return NextResponse.json({ error: 'Please select a plant unit.' }, { status: 400 });
    }
    if (!canUploadToPlant(user, plantId)) {
      return NextResponse.json(
        { error: `You do not have upload access for plant "${plantId}".` },
        { status: 403 },
      );
    }

    const preview = await buildUploadPreview(plantId, body.rawJson);
    return NextResponse.json(preview);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to parse JSON file' },
      { status: 400 },
    );
  }
}
