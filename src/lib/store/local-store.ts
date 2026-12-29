import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPin, normalizePhone } from '../auth/crypto';
import { DEFAULT_PLANTS, normalizeCode, normalizeColor } from '../constants';
import { loadImageKitSeedCatalog } from '../imagekit/seed';
import type {
  AppSettings,
  ImageAlias,
  ImageCatalogEntry,
  MirrorSnapshot,
  Plant,
  PlantStockRow,
  StockUploadRecord,
  SubRole,
  UserPlantAssignment,
  UserProfile,
  UserRole,
} from '../types';
import type { PublishPlantStockInput, StoreAdapter, UpsertUserInput } from './types';

interface LocalDbSchema {
  plants: Plant[];
  users: UserProfile[];
  imageCatalog: ImageCatalogEntry[];
  imageAliases: ImageAlias[];
  uploads: StockUploadRecord[];
  stockRows: PlantStockRow[];
  orders: {
    id: string;
    userId: string | null;
    distributorName: string;
    distributorPhone: string;
    items: unknown;
    whatsappText: string;
    createdAt: string;
  }[];
  settings: AppSettings;
}

let writeQueue = Promise.resolve();

function getDataPath(): string {
  return process.env.LOCAL_DB_PATH || path.join(process.cwd(), '.data', 'local-db.json');
}

function buildSeedUsers(): UserProfile[] {
  const now = new Date().toISOString();
  const superPhone = normalizePhone(process.env.SEED_SUPER_ADMIN_PHONE || '9999999999');
  const superPin = process.env.SEED_SUPER_ADMIN_PIN || '123456';
  const superName = process.env.SEED_SUPER_ADMIN_NAME || 'Super Admin';

  const users: UserProfile[] = [
    {
      id: crypto.randomUUID(),
      name: superName,
      phone: superPhone,
      role: 'super_admin',
      subRole: 'plant_head',
      pinHash: hashPin(superPin),
      isActive: true,
      requireDailyCode: false,
      tokenVersion: 1,
      plants: DEFAULT_PLANTS.map((p) => ({ plantId: p.id, canUpload: true })),
      createdAt: now,
      updatedAt: now,
    },
  ];

  const rawSeed = process.env.SEED_USERS_JSON;
  if (rawSeed) {
    try {
      const parsed = JSON.parse(rawSeed) as {
        name: string;
        phone: string;
        role?: UserRole;
        subRole?: SubRole;
        plants?: string[];
        pin?: string;
      }[];
      for (const u of parsed) {
        const phone = normalizePhone(u.phone);
        if (!phone || users.some((x) => x.phone === phone)) continue;
        const assignments: UserPlantAssignment[] = (u.plants || []).map((pid) => ({
          plantId: pid,
          canUpload: (u.subRole || 'plant_head') === 'plant_head',
        }));
        users.push({
          id: crypto.randomUUID(),
          name: u.name,
          phone,
          role: u.role || 'admin',
          subRole: u.subRole || 'plant_head',
          pinHash: hashPin(u.pin || '112233'),
          isActive: true,
          requireDailyCode: true,
          tokenVersion: 1,
          plants: assignments,
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch {
      // Ignore malformed optional SEED_USERS_JSON
    }
  }

  return users;
}

function createInitialDb(): LocalDbSchema {
  return {
    plants: DEFAULT_PLANTS,
    users: buildSeedUsers(),
    imageCatalog: loadImageKitSeedCatalog(),
    imageAliases: [],
    uploads: [],
    stockRows: [],
    orders: [],
    settings: {
      dailyCodeRequiredGlobally: process.env.DAILY_CODE_REQUIRED !== 'false',
      lastImageKitSyncAt: null,
      lastGitHubMirrorAt: null,
      lastGitHubMirrorError: null,
      lastGitHubCommitSha: null,
    },
  };
}

function readDb(): LocalDbSchema {
  const filePath = getDataPath();
  if (!fs.existsSync(filePath)) {
    const initial = createInitialDb();
    writeDbSync(initial);
    return initial;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as LocalDbSchema;
}

function writeDbSync(db: LocalDbSchema): void {
  const filePath = getDataPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function withWriteLock<T>(fn: (db: LocalDbSchema) => T | Promise<T>): Promise<T> {
  const next = writeQueue.then(async () => {
    const db = readDb();
    const res = await fn(db);
    writeDbSync(db);
    return res;
  });
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export const localStore: StoreAdapter = {
  mode: 'local',

  async getPlants() {
    return readDb().plants.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getUserById(id) {
    return readDb().users.find((u) => u.id === id) || null;
  },

  async getUserByPhone(phone) {
    const normalized = normalizePhone(phone);
    return readDb().users.find((u) => u.phone === normalized) || null;
  },

  async listUsers() {
    return readDb().users.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async upsertUser(input: UpsertUserInput) {
    return withWriteLock((db) => {
      const now = new Date().toISOString();
      const phone = normalizePhone(input.phone);
      const existing = input.id
        ? db.users.find((u) => u.id === input.id)
        : db.users.find((u) => u.phone === phone);

      if (existing) {
        if (phone && phone !== existing.phone) {
          if (db.users.some((u) => u.phone === phone && u.id !== existing.id)) {
            throw new Error('Phone number already registered to another user.');
          }
          existing.phone = phone;
        }
        existing.name = input.name.trim();
        existing.role = input.role;
        existing.subRole = input.subRole;
        if (input.pin && input.pin.trim().length > 0) {
          existing.pinHash = hashPin(input.pin.trim());
          existing.tokenVersion += 1;
        }
        if (typeof input.isActive === 'boolean') {
          if (!input.isActive && existing.isActive) existing.tokenVersion += 1;
          existing.isActive = input.isActive;
        }
        if (typeof input.requireDailyCode === 'boolean') {
          existing.requireDailyCode = input.requireDailyCode;
        }
        if (input.plants) {
          existing.plants = input.plants;
        }
        if (input.revokeSessions) {
          existing.tokenVersion += 1;
        }
        existing.updatedAt = now;
        return existing;
      }

      if (!input.pin || input.pin.trim().length < 4) {
        throw new Error('A PIN/password of at least 4 characters is required for new users.');
      }

      const created: UserProfile = {
        id: crypto.randomUUID(),
        name: input.name.trim(),
        phone,
        role: input.role,
        subRole: input.subRole,
        pinHash: hashPin(input.pin.trim()),
        isActive: input.isActive ?? true,
        requireDailyCode: input.requireDailyCode ?? true,
        tokenVersion: 1,
        plants: input.plants || [],
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(created);
      return created;
    });
  },

  async touchUserLogin(userId) {
    return withWriteLock((db) => {
      const user = db.users.find((u) => u.id === userId);
      if (user) user.lastLoginAt = new Date().toISOString();
    });
  },

  async getImageCatalog() {
    return readDb().imageCatalog;
  },

  async replaceImageCatalog(entries) {
    return withWriteLock((db) => {
      db.imageCatalog = entries;
      db.settings.lastImageKitSyncAt = new Date().toISOString();
    });
  },

  async upsertImageCatalogEntry(entry) {
    return withWriteLock((db) => {
      const idx = db.imageCatalog.findIndex(
        (x) => (entry.fileId && x.fileId === entry.fileId) || x.url === entry.url,
      );
      if (idx >= 0) db.imageCatalog[idx] = entry;
      else db.imageCatalog.push(entry);
      db.settings.lastImageKitSyncAt = new Date().toISOString();
    });
  },

  async deleteImageCatalogByFileId(fileId) {
    return withWriteLock((db) => {
      db.imageCatalog = db.imageCatalog.filter((x) => x.fileId !== fileId);
    });
  },

  async listImageAliases() {
    return readDb().imageAliases;
  },

  async upsertImageAlias(input) {
    return withWriteLock((db) => {
      const normCode = normalizeCode(input.normCode);
      const normColor = normalizeColor(input.normColor);
      const existing = db.imageAliases.find(
        (a) => a.normCode === normCode && a.normColor === normColor,
      );
      if (existing) {
        existing.imageUrl = input.imageUrl.trim();
        existing.note = input.note.trim();
        return existing;
      }
      const created: ImageAlias = {
        id: crypto.randomUUID(),
        normCode,
        normColor,
        imageUrl: input.imageUrl.trim(),
        note: input.note.trim(),
        createdBy: input.createdBy,
        createdAt: new Date().toISOString(),
      };
      db.imageAliases.push(created);

      // Immediately propagate alias URL into matching live plant_stock rows
      for (const row of db.stockRows) {
        if (normalizeCode(row.code) === normCode && normalizeColor(row.color) === normColor) {
          row.imageUrl = created.imageUrl;
          row.matchType = 'alias';
          if (!row.galleryUrls.includes(created.imageUrl)) {
            row.galleryUrls = [created.imageUrl, ...row.galleryUrls];
          }
        }
      }

      return created;
    });
  },

  async deleteImageAlias(id) {
    return withWriteLock((db) => {
      db.imageAliases = db.imageAliases.filter((a) => a.id !== id);
    });
  },

  async listStockRows(plantId) {
    const rows = readDb().stockRows;
    return plantId ? rows.filter((r) => r.plantId === plantId) : rows;
  },

  async listUploads(plantId, limit = 30) {
    const list = readDb().uploads.filter((u) => (!plantId ? true : u.plantId === plantId));
    return list
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async publishPlantStock(input: PublishPlantStockInput) {
    return withWriteLock((db) => {
      const now = new Date().toISOString();
      const uploadId = crypto.randomUUID();
      const uploadRecord: StockUploadRecord = {
        id: uploadId,
        plantId: input.plantId,
        uploadedBy: input.uploadedBy,
        uploadedByName: input.uploadedByName,
        fileName: input.fileName,
        sourceFormat: input.sourceFormat,
        totalRows: input.totalRows,
        inStockRows: input.inStockRows,
        matchedImages: input.matchedImages,
        unmatchedImages: input.unmatchedImages,
        rawJson: input.rawJson,
        itemsSnapshot: input.items,
        githubCommitSha: null,
        status: 'published',
        createdAt: now,
      };

      // Atomically replace ONLY this plant's stock rows
      db.stockRows = db.stockRows.filter((r) => r.plantId !== input.plantId);
      const newRows: PlantStockRow[] = input.items.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        plantId: input.plantId,
        uploadId,
        updatedAt: now,
      }));
      db.stockRows.push(...newRows);
      db.uploads.push(uploadRecord);

      return uploadRecord;
    });
  },

  async rollbackUpload(uploadId, actorId, actorName) {
    return withWriteLock((db) => {
      const target = db.uploads.find((u) => u.id === uploadId);
      if (!target) throw new Error('Upload record not found');

      const now = new Date().toISOString();
      const restoredId = crypto.randomUUID();
      const restoredRecord: StockUploadRecord = {
        id: restoredId,
        plantId: target.plantId,
        uploadedBy: actorId,
        uploadedByName: `${actorName} (Rollback)`,
        fileName: `rollback-${target.fileName}`,
        sourceFormat: target.sourceFormat,
        totalRows: target.totalRows,
        inStockRows: target.inStockRows,
        matchedImages: target.matchedImages,
        unmatchedImages: target.unmatchedImages,
        rawJson: target.rawJson,
        itemsSnapshot: target.itemsSnapshot,
        githubCommitSha: null,
        status: 'published',
        createdAt: now,
      };

      db.stockRows = db.stockRows.filter((r) => r.plantId !== target.plantId);
      const restoredRows: PlantStockRow[] = target.itemsSnapshot.map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        plantId: target.plantId,
        uploadId: restoredId,
        updatedAt: now,
      }));
      db.stockRows.push(...restoredRows);
      db.uploads.push(restoredRecord);

      return restoredRecord;
    });
  },

  async updateUploadMirrorSha(uploadId, commitSha) {
    return withWriteLock((db) => {
      const u = db.uploads.find((x) => x.id === uploadId);
      if (u) u.githubCommitSha = commitSha;
    });
  },

  async restoreFromMirrorSnapshot(snapshot: MirrorSnapshot) {
    return withWriteLock((db) => {
      if (!Array.isArray(snapshot.stockRows)) {
        throw new Error('Invalid GitHub mirror snapshot');
      }
      db.stockRows = snapshot.stockRows;
      return snapshot.stockRows.length;
    });
  },

  async getSettings() {
    return readDb().settings;
  },

  async updateSettings(patch) {
    return withWriteLock((db) => {
      db.settings = { ...db.settings, ...patch };
      return db.settings;
    });
  },

  async saveOrder(input) {
    return withWriteLock((db) => {
      const id = crypto.randomUUID();
      db.orders.push({
        id,
        ...input,
        createdAt: new Date().toISOString(),
      });
      return { id };
    });
  },
};
