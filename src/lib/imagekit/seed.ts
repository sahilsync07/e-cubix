import fs from 'node:fs';
import path from 'node:path';
import { classifyCategory, normalizeCode, normalizeColor } from '../constants';
import type { CategoryName, ImageCatalogEntry } from '../types';
import { parseImageKitFileName } from './sync-and-match';

interface RawSeedItem {
  code: string;
  color: string;
  url: string;
  cat?: string;
  date?: string;
}

const VALID_CATS = new Set<Exclude<CategoryName, 'All'>>([
  'Men',
  'Women',
  'Girls',
  'Boys',
  'Men XL',
  'Women XL',
]);

let cachedSeed: ImageCatalogEntry[] | null = null;

/**
 * Loads the 2,012 verified ImageKit entries extracted from index.html so the database
 * starts fully indexed even before IMAGEKIT_PRIVATE_KEY live sync is run.
 */
export function loadImageKitSeedCatalog(): ImageCatalogEntry[] {
  if (cachedSeed) return cachedSeed;
  const seedPath = path.join(process.cwd(), 'data', 'cubix-image-seed.json');
  if (!fs.existsSync(seedPath)) {
    cachedSeed = [];
    return cachedSeed;
  }

  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as RawSeedItem[];
  const now = new Date().toISOString();

  cachedSeed = raw.map((item, idx) => {
    const fileName = item.url.split('/').pop() || `${item.code}-${item.color}.jpg`;
    const parsedFile = parseImageKitFileName(fileName);
    const normCode = normalizeCode(item.code);
    const normColor = normalizeColor(item.color);
    const cat =
      item.cat && VALID_CATS.has(item.cat as Exclude<CategoryName, 'All'>)
        ? (item.cat as Exclude<CategoryName, 'All'>)
        : classifyCategory(normCode);

    return {
      id: `seed-${idx}-${normCode}-${normColor}-${parsedFile?.variantIndex ?? 1}`,
      fileName,
      code: String(item.code),
      color: normColor,
      normCode,
      normColor,
      cat,
      variantIndex: parsedFile?.variantIndex ?? 1,
      url: item.url,
      source: 'seed',
      updatedAt: item.date ? item.date.replace(' ', 'T') + 'Z' : now,
    };
  });

  return cachedSeed;
}
