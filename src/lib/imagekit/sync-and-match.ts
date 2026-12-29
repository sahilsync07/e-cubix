import { classifyCategory, IMAGEKIT_BASE, normalizeCode, normalizeColor } from '../constants';
import type { CategoryName, ImageAlias, ImageCatalogEntry, ImageMatchType, LinkedStockItem, ParsedStockItem } from '../types';

/**
 * Extracts code, normalized color, and variant index from an ImageKit filename such as:
 *   "12020-brown.jpg" -> { code: "12020", color: "brown", variantIndex: 1 }
 *   "74020-gold-_2_.jpg" -> { code: "74020", color: "gold", variantIndex: 2 }
 *   "12020-sky-blue.jpg" -> { code: "12020", color: "sky blue", variantIndex: 1 }
 */
export function parseImageKitFileName(fileName: string): {
  code: string;
  color: string;
  normCode: string;
  normColor: string;
  variantIndex: number;
} | null {
  const base = fileName.replace(/\.(jpe?g|png|webp)$/i, '').trim();
  if (!base) return null;

  let variantIndex = 1;
  let stem = base;
  const variantMatch = stem.match(/-_(\d+)_$/);
  if (variantMatch) {
    variantIndex = Number(variantMatch[1]) || 1;
    stem = stem.slice(0, variantMatch.index);
  }

  const firstDash = stem.indexOf('-');
  if (firstDash <= 0) return null;

  const code = stem.slice(0, firstDash).trim();
  const rawColor = stem.slice(firstDash + 1).replace(/-/g, ' ').trim();
  if (!code || !rawColor) return null;

  const normCode = normalizeCode(code);
  const normColor = normalizeColor(rawColor);

  return {
    code,
    color: normColor,
    normCode,
    normColor,
    variantIndex,
  };
}

export interface ImageMatcherIndex {
  byKey: Map<string, ImageCatalogEntry[]>;
  aliases: Map<string, ImageAlias>;
}

export function buildImageMatcherIndex(
  catalog: ImageCatalogEntry[],
  aliases: ImageAlias[],
): ImageMatcherIndex {
  const byKey = new Map<string, ImageCatalogEntry[]>();
  for (const entry of catalog) {
    const key = `${entry.normCode}::${entry.normColor}`;
    const list = byKey.get(key) || [];
    list.push(entry);
    byKey.set(key, list);
  }
  for (const [, list] of byKey) {
    list.sort((a, b) => a.variantIndex - b.variantIndex);
  }

  const aliasMap = new Map<string, ImageAlias>();
  for (const alias of aliases) {
    aliasMap.set(`${alias.normCode}::${alias.normColor}`, alias);
  }

  return { byKey, aliases: aliasMap };
}

export function linkStockItemToImage(
  item: ParsedStockItem,
  index: ImageMatcherIndex,
): LinkedStockItem {
  const normCode = normalizeCode(item.code);
  const normColor = normalizeColor(item.color);
  const key = `${normCode}::${normColor}`;

  // 1. Check manual Super Admin override aliases first
  const alias = index.aliases.get(key);
  if (alias) {
    const matching = index.byKey.get(key) || [];
    const gallery = Array.from(new Set([alias.imageUrl, ...matching.map((m) => m.url)]));
    return {
      ...item,
      imageUrl: alias.imageUrl,
      galleryUrls: gallery,
      matchType: 'alias',
    };
  }

  // 2. Check synced ImageKit catalog
  const matches = index.byKey.get(key);
  if (matches && matches.length > 0) {
    const wantsXl = item.category.endsWith('XL');
    const preferred =
      matches.find((m) => m.cat.endsWith('XL') === wantsXl) || matches[0];

    const matchType: ImageMatchType =
      wantsXl && preferred.cat.endsWith('XL') && preferred.variantIndex > 1
        ? 'xl_variant'
        : 'exact';

    const gallery = Array.from(
      new Set([preferred.url, ...matches.map((m) => m.url)]),
    );

    return {
      ...item,
      imageUrl: preferred.url,
      galleryUrls: gallery,
      matchType,
    };
  }

  // 3. No exact image — render cleanly with color-swatch placeholder on storefront
  return {
    ...item,
    imageUrl: null,
    galleryUrls: [],
    matchType: 'none',
  };
}

export function linkStockItemsToImages(
  items: ParsedStockItem[],
  catalog: ImageCatalogEntry[],
  aliases: ImageAlias[],
): LinkedStockItem[] {
  const index = buildImageMatcherIndex(catalog, aliases);
  return items.map((item) => linkStockItemToImage(item, index));
}

interface ImageKitApiFile {
  fileId: string;
  name: string;
  url: string;
  filePath?: string;
  updatedAt?: string;
}

/**
 * Queries ImageKit REST API (/v1/files) using IMAGEKIT_PRIVATE_KEY to fetch all files under /cubix.
 */
export async function fetchAllImageKitFiles(existingCatalog: ImageCatalogEntry[]): Promise<ImageCatalogEntry[]> {
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error('IMAGEKIT_PRIVATE_KEY is not configured in environment variables.');
  }

  const folder = process.env.IMAGEKIT_FOLDER || '/cubix';
  const authHeader = `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}`;

  // Preserve known categories from existing catalog/seed when ImageKit doesn't carry category metadata
  const existingCatMap = new Map<string, Exclude<CategoryName, 'All'>>();
  for (const e of existingCatalog) {
    existingCatMap.set(e.url, e.cat);
  }

  const collected: ImageCatalogEntry[] = [];
  const limit = 1000;
  let skip = 0;

  while (true) {
    const qs = new URLSearchParams({
      path: folder,
      fileType: 'image',
      limit: String(limit),
      skip: String(skip),
    });
    const res = await fetch(`https://api.imagekit.io/v1/files?${qs.toString()}`, {
      headers: { Authorization: authHeader },
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`ImageKit API error (${res.status}): ${body.slice(0, 200)}`);
    }

    const batch = (await res.json()) as ImageKitApiFile[];
    if (!Array.isArray(batch) || batch.length === 0) break;

    for (const f of batch) {
      const parsed = parseImageKitFileName(f.name);
      if (!parsed) continue;
      const cleanUrl = f.url?.split('?')[0] || `${IMAGEKIT_BASE}${folder}/${f.name}`;
      const cat = existingCatMap.get(cleanUrl) || classifyCategory(parsed.code);

      collected.push({
        id: f.fileId || `${parsed.normCode}-${parsed.normColor}-${parsed.variantIndex}`,
        fileId: f.fileId,
        fileName: f.name,
        code: parsed.code,
        color: parsed.color,
        normCode: parsed.normCode,
        normColor: parsed.normColor,
        cat,
        variantIndex: parsed.variantIndex,
        url: cleanUrl,
        source: 'imagekit',
        updatedAt: f.updatedAt || new Date().toISOString(),
      });
    }

    if (batch.length < limit) break;
    skip += limit;
  }

  return collected;
}
