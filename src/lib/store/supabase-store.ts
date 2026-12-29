import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { hashPin, normalizePhone } from '../auth/crypto';
import { DEFAULT_PLANTS, normalizeCode, normalizeColor } from '../constants';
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

function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Supabase credentials are not configured.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

interface DbProfileRow {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  sub_role: SubRole | null;
  pin_hash: string;
  is_active: boolean;
  require_daily_code: boolean;
  token_version: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  cubix_user_plants?: { plant_id: string; can_upload: boolean }[];
}

function mapProfileRow(row: DbProfileRow): UserProfile {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    role: row.role,
    subRole: row.sub_role || (row.role === 'distributor' ? 'distributor' : 'plant_head'),
    pinHash: row.pin_hash,
    isActive: row.is_active,
    requireDailyCode: row.require_daily_code,
    tokenVersion: row.token_version,
    plants: (row.cubix_user_plants || []).map((up) => ({
      plantId: up.plant_id,
      canUpload: up.can_upload,
    })),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface DbStockRow {
  id: string;
  plant_id: string;
  upload_id: string;
  raw_name: string;
  code: string;
  raw_color: string;
  color: string;
  size_range: string;
  mrp: number | null;
  category: PlantStockRow['category'];
  qty: number;
  unit: string;
  image_url: string | null;
  gallery_urls: string[] | null;
  match_type: PlantStockRow['matchType'];
  updated_at: string;
}

function mapStockRow(row: DbStockRow): PlantStockRow {
  return {
    id: row.id,
    plantId: row.plant_id,
    uploadId: row.upload_id,
    rawName: row.raw_name,
    code: row.code,
    rawColor: row.raw_color,
    color: row.color,
    sizeRange: row.size_range,
    mrp: row.mrp !== null ? Number(row.mrp) : null,
    category: row.category,
    qty: Number(row.qty),
    unit: row.unit,
    imageUrl: row.image_url,
    galleryUrls: row.gallery_urls || [],
    matchType: row.match_type,
    warnings: [],
    updatedAt: row.updated_at,
  };
}

export const supabaseStore: StoreAdapter = {
  mode: 'supabase',

  async getPlants() {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from('cubix_plants').select('*').order('sort_order', { ascending: true });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return DEFAULT_PLANTS;
    return data.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      headName: p.head_name,
      isActive: p.is_active,
      sortOrder: p.sort_order,
    }));
  },

  async getUserById(id) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('cubix_profiles')
      .select('*, cubix_user_plants(plant_id, can_upload)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfileRow(data as DbProfileRow) : null;
  },

  async getUserByPhone(phone) {
    const sb = getSupabaseAdmin();
    const normalized = normalizePhone(phone);
    const { data, error } = await sb
      .from('cubix_profiles')
      .select('*, cubix_user_plants(plant_id, can_upload)')
      .eq('phone', normalized)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfileRow(data as DbProfileRow) : null;
  },

  async listUsers() {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('cubix_profiles')
      .select('*, cubix_user_plants(plant_id, can_upload)')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((r) => mapProfileRow(r as DbProfileRow));
  },

  async upsertUser(input: UpsertUserInput) {
    const sb = getSupabaseAdmin();
    const phone = normalizePhone(input.phone);
    const now = new Date().toISOString();

    let existing: UserProfile | null = null;
    if (input.id) existing = await this.getUserById(input.id);
    if (!existing && phone) existing = await this.getUserByPhone(phone);

    if (existing) {
      let nextTokenVersion = existing.tokenVersion;
      const updatePayload: Record<string, unknown> = {
        name: input.name.trim(),
        phone,
        role: input.role,
        sub_role: input.subRole,
        updated_at: now,
      };
      if (input.pin && input.pin.trim().length > 0) {
        updatePayload.pin_hash = hashPin(input.pin.trim());
        nextTokenVersion += 1;
      }
      if (typeof input.isActive === 'boolean') {
        if (!input.isActive && existing.isActive) nextTokenVersion += 1;
        updatePayload.is_active = input.isActive;
      }
      if (typeof input.requireDailyCode === 'boolean') {
        updatePayload.require_daily_code = input.requireDailyCode;
      }
      if (input.revokeSessions) nextTokenVersion += 1;
      updatePayload.token_version = nextTokenVersion;

      const { error } = await sb.from('cubix_profiles').update(updatePayload).eq('id', existing.id);
      if (error) throw new Error(error.message);

      if (input.plants) {
        await sb.from('cubix_user_plants').delete().eq('user_id', existing.id);
        if (input.plants.length > 0) {
          const { error: upErr } = await sb.from('cubix_user_plants').insert(
            input.plants.map((p: UserPlantAssignment) => ({
              user_id: existing!.id,
              plant_id: p.plantId,
              can_upload: p.canUpload,
            })),
          );
          if (upErr) throw new Error(upErr.message);
        }
      }

      const refreshed = await this.getUserById(existing.id);
      if (!refreshed) throw new Error('User missing after update');
      return refreshed;
    }

    if (!input.pin || input.pin.trim().length < 4) {
      throw new Error('A PIN/password of at least 4 characters is required.');
    }

    const newId = crypto.randomUUID();
    const { error } = await sb.from('cubix_profiles').insert({
      id: newId,
      name: input.name.trim(),
      phone,
      role: input.role,
      sub_role: input.subRole,
      pin_hash: hashPin(input.pin.trim()),
      is_active: input.isActive ?? true,
      require_daily_code: input.requireDailyCode ?? true,
      token_version: 1,
      created_at: now,
      updated_at: now,
    });
    if (error) throw new Error(error.message);

    if (input.plants && input.plants.length > 0) {
      const { error: upErr } = await sb.from('cubix_user_plants').insert(
        input.plants.map((p) => ({
          user_id: newId,
          plant_id: p.plantId,
          can_upload: p.canUpload,
        })),
      );
      if (upErr) throw new Error(upErr.message);
    }

    const created = await this.getUserById(newId);
    if (!created) throw new Error('Failed to load newly created user');
    return created;
  },

  async touchUserLogin(userId) {
    const sb = getSupabaseAdmin();
    await sb.from('cubix_profiles').update({ last_login_at: new Date().toISOString() }).eq('id', userId);
  },

  async getImageCatalog() {
    const sb = getSupabaseAdmin();
    const all: ImageCatalogEntry[] = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await sb
        .from('cubix_image_catalog')
        .select('*')
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      for (const r of data) {
        all.push({
          id: r.id,
          fileId: r.file_id || undefined,
          fileName: r.file_name,
          code: r.code,
          color: r.color,
          normCode: r.norm_code,
          normColor: r.norm_color,
          cat: r.cat,
          variantIndex: r.variant_index,
          url: r.url,
          source: r.source,
          updatedAt: r.updated_at,
        });
      }
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return all;
  },

  async countImageCatalog() {
    const sb = getSupabaseAdmin();
    const { count, error } = await sb
      .from('cubix_image_catalog')
      .select('id', { count: 'exact', head: true });
    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  async replaceImageCatalog(entries) {
    const sb = getSupabaseAdmin();
    const { error: delErr } = await sb.from('cubix_image_catalog').delete().neq('id', '');
    if (delErr) throw new Error(delErr.message);

    const chunkSize = 500;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const chunk = entries.slice(i, i + chunkSize).map((e) => ({
        id: e.id,
        file_id: e.fileId || null,
        file_name: e.fileName,
        code: e.code,
        color: e.color,
        norm_code: e.normCode,
        norm_color: e.normColor,
        cat: e.cat,
        variant_index: e.variantIndex,
        url: e.url,
        source: e.source,
        updated_at: e.updatedAt,
      }));
      const { error } = await sb.from('cubix_image_catalog').insert(chunk);
      if (error) throw new Error(error.message);
    }

    await this.updateSettings({ lastImageKitSyncAt: new Date().toISOString() });
  },

  async upsertImageCatalogEntry(entry) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('cubix_image_catalog').upsert({
      id: entry.id,
      file_id: entry.fileId || null,
      file_name: entry.fileName,
      code: entry.code,
      color: entry.color,
      norm_code: entry.normCode,
      norm_color: entry.normColor,
      cat: entry.cat,
      variant_index: entry.variantIndex,
      url: entry.url,
      source: entry.source,
      updated_at: entry.updatedAt,
    });
    if (error) throw new Error(error.message);
    await this.updateSettings({ lastImageKitSyncAt: new Date().toISOString() });
  },

  async deleteImageCatalogByFileId(fileId) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('cubix_image_catalog').delete().eq('file_id', fileId);
    if (error) throw new Error(error.message);
  },

  async listImageAliases() {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('cubix_image_aliases')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({
      id: r.id,
      normCode: r.norm_code,
      normColor: r.norm_color,
      imageUrl: r.image_url,
      note: r.note,
      createdBy: r.created_by,
      createdAt: r.created_at,
    }));
  },

  async upsertImageAlias(input) {
    const sb = getSupabaseAdmin();
    const normCode = normalizeCode(input.normCode);
    const normColor = normalizeColor(input.normColor);
    const { data, error } = await sb
      .from('cubix_image_aliases')
      .upsert(
        {
          norm_code: normCode,
          norm_color: normColor,
          image_url: input.imageUrl.trim(),
          note: input.note.trim(),
          created_by: input.createdBy,
        },
        { onConflict: 'norm_code,norm_color' },
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);

    // Update live stock rows matching this alias
    await sb
      .from('cubix_plant_stock')
      .update({ image_url: data.image_url, match_type: 'alias' })
      .eq('code', normCode)
      .eq('color', normColor);

    return {
      id: data.id,
      normCode: data.norm_code,
      normColor: data.norm_color,
      imageUrl: data.image_url,
      note: data.note,
      createdBy: data.created_by,
      createdAt: data.created_at,
    };
  },

  async deleteImageAlias(id) {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('cubix_image_aliases').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },

  async listStockRows(plantId) {
    const sb = getSupabaseAdmin();
    const all: PlantStockRow[] = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      let query = sb.from('cubix_plant_stock').select('*').range(from, from + pageSize - 1);
      if (plantId) query = query.eq('plant_id', plantId);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      for (const row of data) all.push(mapStockRow(row as DbStockRow));
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return all;
  },

  async countStockRows() {
    const sb = getSupabaseAdmin();
    const { count, error } = await sb
      .from('cubix_plant_stock')
      .select('id', { count: 'exact', head: true });
    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  async listUploads(plantId, limit = 30) {
    const sb = getSupabaseAdmin();
    let query = sb
      .from('cubix_stock_uploads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (plantId) query = query.eq('plant_id', plantId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map((u) => ({
      id: u.id,
      plantId: u.plant_id,
      uploadedBy: u.uploaded_by,
      uploadedByName: u.uploaded_by_name,
      fileName: u.file_name,
      sourceFormat: u.source_format,
      totalRows: u.total_rows,
      inStockRows: u.in_stock_rows,
      matchedImages: u.matched_images,
      unmatchedImages: u.unmatched_images,
      rawJson: u.raw_json,
      itemsSnapshot: [],
      githubCommitSha: u.github_commit_sha,
      status: u.status,
      createdAt: u.created_at,
    }));
  },

  async publishPlantStock(input: PublishPlantStockInput) {
    const sb = getSupabaseAdmin();
    const { data: uploadId, error } = await sb.rpc('cubix_publish_plant_stock', {
      p_plant_id: input.plantId,
      p_uploaded_by: input.uploadedBy,
      p_uploaded_by_name: input.uploadedByName,
      p_file_name: input.fileName,
      p_source_format: input.sourceFormat,
      p_total_rows: input.totalRows,
      p_in_stock_rows: input.inStockRows,
      p_matched_images: input.matchedImages,
      p_unmatched_images: input.unmatchedImages,
      p_raw_json: input.rawJson,
      p_items: input.items,
    });
    if (error) throw new Error(error.message);

    return {
      id: String(uploadId),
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
      createdAt: new Date().toISOString(),
    };
  },

  async rollbackUpload(uploadId, actorId, actorName) {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.from('cubix_stock_uploads').select('*').eq('id', uploadId).single();
    if (error || !data) throw new Error('Upload record not found');

    // Re-parse & re-link from stored raw_json via dynamic import to avoid circular dependency
    const { parseStockJson } = await import('../tally/parser');
    const { linkStockItemsToImages } = await import('../imagekit/sync-and-match');
    const parsed = parseStockJson(data.raw_json);
    const [catalog, aliases] = await Promise.all([this.getImageCatalog(), this.listImageAliases()]);
    const linked = linkStockItemsToImages(parsed.items, catalog, aliases);

    return this.publishPlantStock({
      plantId: data.plant_id,
      uploadedBy: actorId,
      uploadedByName: `${actorName} (Rollback)`,
      fileName: `rollback-${data.file_name}`,
      sourceFormat: data.source_format,
      totalRows: parsed.totalRows,
      inStockRows: linked.filter((i) => i.qty > 0).length,
      matchedImages: linked.filter((i) => i.imageUrl !== null).length,
      unmatchedImages: linked.filter((i) => i.imageUrl === null).length,
      rawJson: data.raw_json,
      items: linked,
    });
  },

  async updateUploadMirrorSha(uploadId, commitSha) {
    const sb = getSupabaseAdmin();
    await sb.from('cubix_stock_uploads').update({ github_commit_sha: commitSha }).eq('id', uploadId);
  },

  async restoreFromMirrorSnapshot(snapshot: MirrorSnapshot) {
    const sb = getSupabaseAdmin();
    if (!Array.isArray(snapshot.stockRows)) throw new Error('Invalid snapshot');

    const byPlant = new Map<string, PlantStockRow[]>();
    for (const row of snapshot.stockRows) {
      const list = byPlant.get(row.plantId) || [];
      list.push(row);
      byPlant.set(row.plantId, list);
    }

    let restoredCount = 0;
    for (const [plantId, rows] of byPlant) {
      await this.publishPlantStock({
        plantId,
        uploadedBy: null,
        uploadedByName: 'GitHub Mirror Restore',
        fileName: 'github-live-stock-restore.json',
        sourceFormat: 'flat_json',
        totalRows: rows.length,
        inStockRows: rows.filter((r) => r.qty > 0).length,
        matchedImages: rows.filter((r) => r.imageUrl !== null).length,
        unmatchedImages: rows.filter((r) => r.imageUrl === null).length,
        rawJson: rows,
        items: rows,
      });
      restoredCount += rows.length;
    }

    return restoredCount;
  },

  async getSettings() {
    const sb = getSupabaseAdmin();
    const { data } = await sb.from('cubix_app_settings').select('value').eq('key', 'global').maybeSingle();
    const defaults: AppSettings = {
      dailyCodeRequiredGlobally: process.env.DAILY_CODE_REQUIRED !== 'false',
      lastImageKitSyncAt: null,
      lastGitHubMirrorAt: null,
      lastGitHubMirrorError: null,
      lastGitHubCommitSha: null,
    };
    return data?.value ? { ...defaults, ...(data.value as Partial<AppSettings>) } : defaults;
  },

  async updateSettings(patch) {
    const sb = getSupabaseAdmin();
    const merged = { ...(await this.getSettings()), ...patch };
    const { error } = await sb.from('cubix_app_settings').upsert({
      key: 'global',
      value: merged,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return merged;
  },

  async saveOrder(input) {
    const sb = getSupabaseAdmin();
    const id = crypto.randomUUID();
    const { error } = await sb.from('cubix_orders').insert({
      id,
      user_id: input.userId,
      distributor_name: input.distributorName,
      distributor_phone: input.distributorPhone,
      items: input.items,
      whatsapp_text: input.whatsappText,
    });
    if (error) throw new Error(error.message);
    return { id };
  },
};
