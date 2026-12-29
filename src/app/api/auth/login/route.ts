import { NextResponse } from 'next/server';
import { normalizePhone, verifyDailyAccessCode, verifyPin } from '@/lib/auth/crypto';
import {
  checkLoginRateLimit,
  clearFailedLogins,
  createSessionCookie,
  recordFailedLogin,
  toPublicUser,
} from '@/lib/auth/session';
import { getStore } from '@/lib/store';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      phone?: string;
      pin?: string;
      dailyCode?: string;
    };

    const phone = normalizePhone(body.phone || '');
    const pin = String(body.pin || '').trim();
    const dailyCode = String(body.dailyCode || '').trim();

    if (phone.length < 10 || !pin) {
      return NextResponse.json({ error: 'Phone number and PIN/password are required.' }, { status: 400 });
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const rateKey = `${ip}:${phone}`;
    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Try again in ${limit.retryAfterSec}s.` },
        { status: 429 },
      );
    }

    const db = await getStore();
    const [user, settings] = await Promise.all([db.getUserByPhone(phone), db.getSettings()]);

    if (!user || !user.isActive) {
      recordFailedLogin(rateKey);
      return NextResponse.json(
        { error: 'Phone number is not whitelisted or account is suspended.' },
        { status: 401 },
      );
    }

    if (!verifyPin(pin, user.pinHash)) {
      recordFailedLogin(rateKey);
      return NextResponse.json({ error: 'Invalid phone number or PIN/password.' }, { status: 401 });
    }

    const needsDailyCode = settings.dailyCodeRequiredGlobally && user.requireDailyCode;
    if (needsDailyCode) {
      if (!dailyCode) {
        return NextResponse.json(
          { error: 'Code is required.', requireDailyCode: true },
          { status: 401 },
        );
      }
      if (!verifyDailyAccessCode(dailyCode)) {
        recordFailedLogin(rateKey);
        return NextResponse.json(
          { error: 'Invalid or expired code.', requireDailyCode: true },
          { status: 401 },
        );
      }
    }

    clearFailedLogins(rateKey);
    await db.touchUserLogin(user.id);
    const token = await createSessionCookie(user);

    return NextResponse.json({
      user: toPublicUser(user),
      token,
      mode: db.mode,
    });
  } catch (err) {
    if (err instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Login failed' },
      { status: 500 },
    );
  }
}
