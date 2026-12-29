import { NextResponse } from 'next/server';
import { getCurrentUser, toPublicUser } from '@/lib/auth/session';
import { getStore } from '@/lib/store';
import type { SubRole, UserPlantAssignment, UserRole } from '@/lib/types';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (user.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  const db = await getStore();
  const [users, plants] = await Promise.all([db.listUsers(), db.getPlants()]);
  return NextResponse.json({
    users: users.map(toPublicUser),
    plants,
  });
}

export async function POST(req: Request) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (actor.role !== 'super_admin') {
    return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      phone?: string;
      role?: UserRole;
      subRole?: SubRole;
      pin?: string;
      isActive?: boolean;
      requireDailyCode?: boolean;
      plants?: UserPlantAssignment[];
      revokeSessions?: boolean;
    };

    if (!body.name?.trim() || !body.phone?.trim() || !body.role) {
      return NextResponse.json({ error: 'Name, phone, and role are required.' }, { status: 400 });
    }

    if (body.id === actor.id && (body.isActive === false || body.role !== 'super_admin')) {
      return NextResponse.json(
        { error: 'You cannot deactivate or demote your own Super Admin account.' },
        { status: 400 },
      );
    }

    const db = await getStore();
    const saved = await db.upsertUser({
      id: body.id,
      name: body.name,
      phone: body.phone,
      role: body.role,
      subRole: body.subRole || (body.role === 'distributor' ? 'distributor' : 'plant_head'),
      pin: body.pin,
      isActive: body.isActive,
      requireDailyCode: body.requireDailyCode,
      plants: body.plants,
      revokeSessions: body.revokeSessions,
    });

    return NextResponse.json({ user: toPublicUser(saved) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save user' },
      { status: 400 },
    );
  }
}
