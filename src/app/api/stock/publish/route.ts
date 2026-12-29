import { NextResponse } from 'next/server';
import { canUploadToPlant, getCurrentUser } from '@/lib/auth/session';
import { publishAndMirrorStock } from '@/lib/stock-service';

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  try {
    const body = (await req.json()) as {
      plantId?: string;
      fileName?: string;
      rawJson?: unknown;
    };
    const plantId = String(body.plantId || '').trim();
    const fileName = String(body.fileName || 'stock.json').trim();

    if (!plantId) {
      return NextResponse.json({ error: 'Plant unit is required.' }, { status: 400 });
    }
    if (!canUploadToPlant(user, plantId)) {
      return NextResponse.json(
        { error: `Forbidden: no upload permission for plant "${plantId}".` },
        { status: 403 },
      );
    }

    const result = await publishAndMirrorStock({
      plantId,
      uploadedBy: user.id,
      uploadedByName: user.name,
      fileName,
      rawJson: body.rawJson,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Publish failed' },
      { status: 400 },
    );
  }
}
