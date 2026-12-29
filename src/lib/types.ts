export type UserRole = 'super_admin' | 'admin' | 'distributor';
export type SubRole = 'plant_head' | 'executive' | 'distributor';
export type CategoryName = 'All' | 'Men' | 'Women' | 'Girls' | 'Boys' | 'Men XL' | 'Women XL';
export type ImageMatchType = 'exact' | 'alias' | 'xl_variant' | 'code_fallback' | 'none';

export interface Plant {
  id: string;
  code: string;
  name: string;
  headName: string;
  isActive: boolean;
  sortOrder: number;
}

export interface UserPlantAssignment {
  plantId: string;
  canUpload: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  subRole: SubRole;
  pinHash: string;
  isActive: boolean;
  requireDailyCode: boolean;
  tokenVersion: number;
  plants: UserPlantAssignment[];
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<UserProfile, 'pinHash'>;

export interface ImageCatalogEntry {
  id: string;
  fileId?: string;
  fileName: string;
  code: string;
  color: string;
  normCode: string;
  normColor: string;
  cat: Exclude<CategoryName, 'All'>;
  variantIndex: number;
  url: string;
  source: 'seed' | 'imagekit';
  updatedAt: string;
}

export interface ImageAlias {
  id: string;
  normCode: string;
  normColor: string;
  imageUrl: string;
  note: string;
  createdBy?: string | null;
  createdAt: string;
}

export interface ParsedStockItem {
  rawName: string;
  code: string;
  rawColor: string;
  color: string;
  sizeRange: string;
  mrp: number | null;
  category: Exclude<CategoryName, 'All'>;
  qty: number;
  unit: string;
  warnings: string[];
}

export interface LinkedStockItem extends ParsedStockItem {
  imageUrl: string | null;
  galleryUrls: string[];
  matchType: ImageMatchType;
}

export interface PlantStockRow extends LinkedStockItem {
  id: string;
  plantId: string;
  uploadId: string;
  updatedAt: string;
}

export interface StockUploadRecord {
  id: string;
  plantId: string;
  uploadedBy: string | null;
  uploadedByName: string;
  fileName: string;
  sourceFormat: 'tally_stkgrpsum' | 'flat_json';
  totalRows: number;
  inStockRows: number;
  matchedImages: number;
  unmatchedImages: number;
  rawJson: unknown;
  itemsSnapshot: LinkedStockItem[];
  githubCommitSha?: string | null;
  status: 'published' | 'rolled_back';
  createdAt: string;
}

export interface UploadPreviewResult {
  plantId: string;
  sourceFormat: 'tally_stkgrpsum' | 'flat_json';
  totalRows: number;
  validRows: number;
  inStockRows: number;
  zeroStockRows: number;
  matchedImages: number;
  unmatchedImages: number;
  rejectedRows: { index: number; raw: string; reason: string }[];
  unmatchedSamples: { code: string; rawColor: string; normalizedColor: string; sizeRange: string }[];
  items: LinkedStockItem[];
}

export interface PlantBreakdownEntry {
  plantId: string;
  plantName: string;
  headName: string;
  qty: number;
  unit: string;
  sizes: {
    sizeRange: string;
    mrp: number | null;
    qty: number;
    unit: string;
  }[];
  updatedAt: string;
}

export interface AggregatedCatalogItem {
  key: string; // `${code}::${color}::${category}`
  code: string;
  color: string;
  category: Exclude<CategoryName, 'All'>;
  totalQty: number;
  unit: string;
  mrpMin: number | null;
  mrpMax: number | null;
  sizes: string[];
  imageUrl: string | null;
  galleryUrls: string[];
  matchType: ImageMatchType;
  plants: PlantBreakdownEntry[];
  updatedAt: string;
}

export interface AppSettings {
  dailyCodeRequiredGlobally: boolean;
  lastImageKitSyncAt: string | null;
  lastGitHubMirrorAt: string | null;
  lastGitHubMirrorError: string | null;
  lastGitHubCommitSha: string | null;
}

export interface MirrorSnapshot {
  exportedAt: string;
  source: string;
  plants: Plant[];
  uploadsCount: number;
  stockCount: number;
  stockRows: PlantStockRow[];
}
