import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { getStore } from '@/lib/store';

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  try {
    const body = (await req.json()) as { items?: unknown; whatsappText?: string };
    const whatsappText = String(body.whatsappText || '').trim();
    if (!whatsappText) {
      return NextResponse.json({ error: 'Order text is required' }, { status: 400 });
    }

    const db = await getStore();
    const res = await db.saveOrder({
      userId: user.id,
      distributorName: user.name,
      distributorPhone: user.phone,
      items: body.items ?? [],
      whatsappText,
    });

    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save order' },
      { status: 500 },
    );
  }
}
