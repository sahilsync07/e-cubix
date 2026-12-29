import { linkStockItemsToImages } from './imagekit/sync-and-match';
import { syncStockToGitHubMirror } from './mirror/github';
import { getStore } from './store';
import { parseStockJson } from './tally/parser';
import type { StockUploadRecord, UploadPreviewResult } from './types';

export async function buildUploadPreview(plantId: string, rawJson: unknown): Promise<UploadPreviewResult> {
  const db = await getStore();
  const parsed = parseStockJson(rawJson);
  const [catalog, aliases] = await Promise.all([db.getImageCatalog(), db.listImageAliases()]);
  const linked = linkStockItemsToImages(parsed.items, catalog, aliases);

  const inStockRows = linked.filter((i) => i.qty > 0).length;
  const zeroStockRows = linked.length - inStockRows;
  const matchedImages = linked.filter((i) => i.imageUrl !== null).length;
  const unmatchedImages = linked.length - matchedImages;

  const seenUnmatched = new Set<string>();
  const unmatchedSamples: UploadPreviewResult['unmatchedSamples'] = [];
  for (const item of linked) {
    if (item.imageUrl !== null) continue;
    const k = `${item.code}::${item.color}`;
    if (seenUnmatched.has(k)) continue;
    seenUnmatched.add(k);
    unmatchedSamples.push({
      code: item.code,
      rawColor: item.rawColor,
      normalizedColor: item.color,
      sizeRange: item.sizeRange,
    });
    if (unmatchedSamples.length >= 25) break;
  }

  return {
    plantId,
    sourceFormat: parsed.sourceFormat,
    totalRows: parsed.totalRows,
    validRows: linked.length,
    inStockRows,
    zeroStockRows,
    matchedImages,
    unmatchedImages,
    rejectedRows: parsed.rejectedRows.slice(0, 25),
    unmatchedSamples,
    items: linked,
  };
}

export async function publishAndMirrorStock(params: {
  plantId: string;
  uploadedBy: string | null;
  uploadedByName: string;
  fileName: string;
  rawJson: unknown;
}): Promise<{ upload: StockUploadRecord; preview: UploadPreviewResult; mirror: { ok: boolean; error?: string; commitSha?: string } }> {
  const db = await getStore();
  const preview = await buildUploadPreview(params.plantId, params.rawJson);

  if (preview.validRows === 0) {
    throw new Error('No valid footwear stock rows found in this JSON file.');
  }

  const upload = await db.publishPlantStock({
    plantId: params.plantId,
    uploadedBy: params.uploadedBy,
    uploadedByName: params.uploadedByName,
    fileName: params.fileName,
    sourceFormat: preview.sourceFormat,
    totalRows: preview.totalRows,
    inStockRows: preview.inStockRows,
    matchedImages: preview.matchedImages,
    unmatchedImages: preview.unmatchedImages,
    rawJson: params.rawJson,
    items: preview.items,
  });

  const [plants, allStockRows, uploads] = await Promise.all([
    db.getPlants(),
    db.listStockRows(),
    db.listUploads(undefined, 200),
  ]);

  const mirror = await syncStockToGitHubMirror({
    plantId: params.plantId,
    uploadedByName: params.uploadedByName,
    plants,
    allStockRows,
    uploadsCount: uploads.length,
  });

  if (mirror.configured) {
    if (mirror.ok && mirror.commitSha) {
      await db.updateUploadMirrorSha(upload.id, mirror.commitSha);
      upload.githubCommitSha = mirror.commitSha;
      await db.updateSettings({
        lastGitHubMirrorAt: new Date().toISOString(),
        lastGitHubMirrorError: null,
        lastGitHubCommitSha: mirror.commitSha,
      });
    } else if (!mirror.ok) {
      await db.updateSettings({
        lastGitHubMirrorError: mirror.error || 'Mirror failed',
      });
    }
  }

  return { upload, preview, mirror };
}
