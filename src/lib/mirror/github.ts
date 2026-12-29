import type { MirrorSnapshot, Plant, PlantStockRow } from '../types';

export interface GitHubMirrorResult {
  configured: boolean;
  ok: boolean;
  commitSha?: string;
  error?: string;
}

function getGitHubConfig() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_MIRROR_REPO;
  const branch = process.env.GITHUB_MIRROR_BRANCH || 'main';
  if (!token || !repo || !repo.includes('/')) return null;
  const [owner, name] = repo.split('/', 2);
  return { token, owner, name, branch };
}

async function getGitHubFileSha(
  owner: string,
  repo: string,
  filePath: string,
  branch: string,
  token: string,
): Promise<string | undefined> {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'e-cubix-mirror',
    },
    cache: 'no-store',
  });
  if (res.status === 404) return undefined;
  if (!res.ok) {
    throw new Error(`GitHub lookup failed (${res.status}) for ${filePath}`);
  }
  const data = (await res.json()) as { sha?: string };
  return data.sha;
}

async function upsertGitHubJsonFile(
  owner: string,
  repo: string,
  filePath: string,
  branch: string,
  token: string,
  message: string,
  contentObj: unknown,
): Promise<string | undefined> {
  const existingSha = await getGitHubFileSha(owner, repo, filePath, branch, token);
  const contentBase64 = Buffer.from(JSON.stringify(contentObj, null, 2), 'utf8').toString('base64');

  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'e-cubix-mirror',
    },
    body: JSON.stringify({
      message,
      content: contentBase64,
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub commit failed (${res.status}) on ${filePath}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { commit?: { sha?: string } };
  return data.commit?.sha;
}

/**
 * Mirrors both the individual plant's published snapshot and the full cross-plant snapshot
 * into a private GitHub repository for cold backup & Supabase-pause failover.
 */
export async function syncStockToGitHubMirror(params: {
  plantId: string;
  uploadedByName: string;
  plants: Plant[];
  allStockRows: PlantStockRow[];
  uploadsCount: number;
}): Promise<GitHubMirrorResult> {
  const cfg = getGitHubConfig();
  if (!cfg) {
    return { configured: false, ok: false, error: 'GitHub mirror env vars not configured' };
  }

  try {
    const plantRows = params.allStockRows.filter((r) => r.plantId === params.plantId);
    const now = new Date().toISOString();

    await upsertGitHubJsonFile(
      cfg.owner,
      cfg.name,
      `plants/${params.plantId}.json`,
      cfg.branch,
      cfg.token,
      `chore(mirror): update ${params.plantId} stock by ${params.uploadedByName}`,
      {
        plantId: params.plantId,
        exportedAt: now,
        uploadedBy: params.uploadedByName,
        rowCount: plantRows.length,
        rows: plantRows,
      },
    );

    const snapshot: MirrorSnapshot = {
      exportedAt: now,
      source: 'e-cubix-app',
      plants: params.plants,
      uploadsCount: params.uploadsCount,
      stockCount: params.allStockRows.length,
      stockRows: params.allStockRows,
    };

    const commitSha = await upsertGitHubJsonFile(
      cfg.owner,
      cfg.name,
      'catalog/live-stock.json',
      cfg.branch,
      cfg.token,
      `chore(mirror): live catalog snapshot (${params.allStockRows.length} rows)`,
      snapshot,
    );

    return { configured: true, ok: true, commitSha };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchMirrorSnapshotFromGitHub(): Promise<MirrorSnapshot> {
  const cfg = getGitHubConfig();
  if (!cfg) {
    throw new Error('GITHUB_TOKEN and GITHUB_MIRROR_REPO are not configured.');
  }

  const url = `https://api.github.com/repos/${cfg.owner}/${cfg.name}/contents/catalog/live-stock.json?ref=${encodeURIComponent(cfg.branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'e-cubix-mirror',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Could not fetch catalog/live-stock.json from GitHub (${res.status})`);
  }

  const data = (await res.json()) as { content?: string; encoding?: string };
  if (!data.content) throw new Error('GitHub file response missing content');
  const raw = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
  return JSON.parse(raw) as MirrorSnapshot;
}
