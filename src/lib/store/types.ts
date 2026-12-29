import type {
  AppSettings,
  ImageAlias,
  ImageCatalogEntry,
  LinkedStockItem,
  MirrorSnapshot,
  Plant,
  PlantStockRow,
  StockUploadRecord,
  SubRole,
  UserPlantAssignment,
  UserProfile,
  UserRole,
} from '../types';

export interface UpsertUserInput {
  id?: string;
  name: string;
  phone: string;
  role: UserRole;
  subRole: SubRole;
  pin?: string;
  isActive?: boolean;
  requireDailyCode?: boolean;
  plants?: UserPlantAssignment[];
  revokeSessions?: boolean;
}

export interface PublishPlantStockInput {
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
  items: LinkedStockItem[];
}

export interface StoreAdapter {
  readonly mode: 'supabase' | 'local';
  getPlants(): Promise<Plant[]>;
  getUserById(id: string): Promise<UserProfile | null>;
  getUserByPhone(phone: string): Promise<UserProfile | null>;
  listUsers(): Promise<UserProfile[]>;
  upsertUser(input: UpsertUserInput): Promise<UserProfile>;
  touchUserLogin(userId: string): Promise<void>;
  getImageCatalog(): Promise<ImageCatalogEntry[]>;
  countImageCatalog?(): Promise<number>;
  replaceImageCatalog(entries: ImageCatalogEntry[]): Promise<void>;
  upsertImageCatalogEntry(entry: ImageCatalogEntry): Promise<void>;
  deleteImageCatalogByFileId(fileId: string): Promise<void>;
  listImageAliases(): Promise<ImageAlias[]>;
  upsertImageAlias(input: {
    normCode: string;
    normColor: string;
    imageUrl: string;
    note: string;
    createdBy: string | null;
  }): Promise<ImageAlias>;
  deleteImageAlias(id: string): Promise<void>;
  listStockRows(plantId?: string): Promise<PlantStockRow[]>;
  countStockRows?(): Promise<number>;
  listUploads(plantId?: string, limit?: number): Promise<StockUploadRecord[]>;
  publishPlantStock(input: PublishPlantStockInput): Promise<StockUploadRecord>;
  rollbackUpload(uploadId: string, actorId: string | null, actorName: string): Promise<StockUploadRecord>;
  updateUploadMirrorSha(uploadId: string, commitSha: string): Promise<void>;
  restoreFromMirrorSnapshot(snapshot: MirrorSnapshot): Promise<number>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  saveOrder(input: {
    userId: string | null;
    distributorName: string;
    distributorPhone: string;
    items: unknown;
    whatsappText: string;
  }): Promise<{ id: string }>;
}
