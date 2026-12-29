import { redirect } from 'next/navigation';
import { getCurrentUser, getUploadablePlantIds } from '@/lib/auth/session';
import { getStore } from '@/lib/store';
import { UploadPortalClient } from '@/components/UploadPortalClient';

export const dynamic = 'force-dynamic';

export default async function UploadPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role === 'distributor') redirect('/');

  const db = await getStore();
  const [plants, uploads] = await Promise.all([db.getPlants(), db.listUploads(undefined, 30)]);

  const allowedIds = new Set(
    getUploadablePlantIds(
      user,
      plants.map((p) => p.id),
    ),
  );
  const uploadablePlants = plants.filter((p) => allowedIds.has(p.id));
  const visibleUploads = uploads
    .filter((u) => allowedIds.has(u.plantId))
    .map(({ rawJson: _raw, itemsSnapshot: _snap, ...rest }) => rest);

  return (
    <UploadPortalClient
      user={user}
      uploadablePlants={uploadablePlants}
      initialUploads={visibleUploads}
    />
  );
}
