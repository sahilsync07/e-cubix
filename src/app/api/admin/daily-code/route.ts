import { NextResponse } from 'next/server';
import { getDailyAccessCode, getIstDateString, getUpcomingDailyCodes } from '@/lib/auth/crypto';
import { getCurrentUser } from '@/lib/auth/session';
import { getStore } from '@/lib/store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  const db = await getStore();
  const settings = await db.getSettings();
  const todayIst = getIstDateString();

  return NextResponse.json({
    todayIst,
    todayCode: getDailyAccessCode(todayIst),
    upcoming: getUpcomingDailyCodes(7),
    dailyCodeRequiredGlobally: settings.dailyCodeRequiredGlobally,
  });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  const body = (await req.json()) as { dailyCodeRequiredGlobally?: boolean };
  const db = await getStore();
  const updated = await db.updateSettings({
    dailyCodeRequiredGlobally: Boolean(body.dailyCodeRequiredGlobally),
  });
  return NextResponse.json({ dailyCodeRequiredGlobally: updated.dailyCodeRequiredGlobally });
}
