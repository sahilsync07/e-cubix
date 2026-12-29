import { redirect } from 'next/navigation';
import { getDailyAccessCode, getIstDateString, getUpcomingDailyCodes } from '@/lib/auth/crypto';
import { getCurrentUser, toPublicUser } from '@/lib/auth/session';
import { getStore } from '@/lib/store';
import { AdminConsoleClient } from '@/components/AdminConsoleClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'super_admin') redirect('/');

  const db = await getStore();
  const [plants, users, aliases, settings, catalogCount, stockRows] = await Promise.all([
    db.getPlants(),
    db.listUsers(),
    db.listImageAliases(),
    db.getSettings(),
    db.countImageCatalog ? db.countImageCatalog() : db.getImageCatalog().then((c) => c.length),
    db.listStockRows(),
  ]);

  const todayIst = getIstDateString();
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

  return (
    <AdminConsoleClient
      currentUser={user}
      initialPlants={plants}
      initialDailyData={{
        todayIst,
        todayCode: getDailyAccessCode(todayIst),
        upcoming: getUpcomingDailyCodes(7),
        dailyCodeRequiredGlobally: settings.dailyCodeRequiredGlobally,
      }}
      initialUsers={users.map(toPublicUser)}
      initialIkData={{
        catalogCount,
        lastImageKitSyncAt: settings.lastImageKitSyncAt,
        aliases,
        unmatchedActiveItems: Array.from(unmatchedMap.values()),
      }}
      initialMirrorData={{
        mode: db.mode,
        githubConfigured: Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_MIRROR_REPO),
        githubRepo: process.env.GITHUB_MIRROR_REPO || null,
        stockRowsCount: stockRows.length,
        settings: {
          lastGitHubMirrorAt: settings.lastGitHubMirrorAt,
          lastGitHubMirrorError: settings.lastGitHubMirrorError,
          lastGitHubCommitSha: settings.lastGitHubCommitSha,
        },
      }}
    />
  );
}
