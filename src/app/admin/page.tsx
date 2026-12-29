import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { getStore } from '@/lib/store';
import { AdminConsoleClient } from '@/components/AdminConsoleClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'super_admin') redirect('/');

  const db = await getStore();
  const plants = await db.getPlants();

  return <AdminConsoleClient currentUser={user} initialPlants={plants} />;
}
