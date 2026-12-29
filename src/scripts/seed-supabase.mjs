/**
 * Seeds Supabase Postgres with the 7 plant units, 2,012 ImageKit seed entries,
 * and initial whitelisted Super Admin + Plant Heads from .env.local.
 * Usage: node src/scripts/seed-supabase.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

if (fs.existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function main() {
  // 1. Seed image_catalog from data/cubix-image-seed.json
  const seedPath = path.join(process.cwd(), 'data', 'cubix-image-seed.json');
  const rawSeed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const catalogRows = rawSeed.map((item, idx) => {
    const fileName = item.url.split('/').pop() || `${item.code}-${item.color}.jpg`;
    const base = fileName.replace(/\.(jpe?g|png|webp)$/i, '');
    const m = base.match(/-_(\d+)_$/);
    const variantIndex = m ? Number(m[1]) || 1 : 1;
    const normCode = String(item.code).trim().toUpperCase().replace(/^(CB|E)\s+/i, '').replace(/\s+/g, '');
    const normColor = String(item.color).trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    return {
      id: `seed-${idx}-${normCode}-${normColor}-${variantIndex}`,
      file_name: fileName,
      code: String(item.code),
      color: normColor,
      norm_code: normCode,
      norm_color: normColor,
      cat: item.cat || 'Women',
      variant_index: variantIndex,
      url: item.url,
      source: 'seed',
    };
  });

  for (let i = 0; i < catalogRows.length; i += 500) {
    const chunk = catalogRows.slice(i, i + 500);
    const { error } = await sb.from('cubix_image_catalog').upsert(chunk, { onConflict: 'id' });
    if (error) throw error;
  }
  console.log(`Seeded ${catalogRows.length} image_catalog entries.`);

  // 2. Seed Super Admin + SEED_USERS_JSON
  const usersToSeed = [
    {
      name: process.env.SEED_SUPER_ADMIN_NAME || 'Super Admin',
      phone: normalizePhone(process.env.SEED_SUPER_ADMIN_PHONE || '9999999999'),
      role: 'super_admin',
      subRole: 'plant_head',
      pin: process.env.SEED_SUPER_ADMIN_PIN || '123456',
      plants: ['eurostar', 'sunrise', 'risingstar', 'libra', 'suntek', 'moonlight', 'cubix-footcare'],
    },
  ];

  if (process.env.SEED_USERS_JSON) {
    for (const u of JSON.parse(process.env.SEED_USERS_JSON)) {
      usersToSeed.push({
        name: u.name,
        phone: normalizePhone(u.phone),
        role: u.role || 'admin',
        subRole: u.subRole || 'plant_head',
        pin: u.pin || '112233',
        plants: u.plants || [],
      });
    }
  }

  for (const u of usersToSeed) {
    const { data: existing } = await sb.from('cubix_profiles').select('id').eq('phone', u.phone).maybeSingle();
    if (existing) continue;
    const id = crypto.randomUUID();
    const { error } = await sb.from('cubix_profiles').insert({
      id,
      name: u.name,
      phone: u.phone,
      role: u.role,
      sub_role: u.subRole,
      pin_hash: hashPin(u.pin),
      is_active: true,
      require_daily_code: u.role !== 'super_admin',
      token_version: 1,
    });
    if (error) throw error;

    if (u.plants.length > 0) {
      const { error: upErr } = await sb.from('cubix_user_plants').insert(
        u.plants.map((pid) => ({
          user_id: id,
          plant_id: pid,
          can_upload: u.subRole === 'plant_head' || u.role === 'super_admin',
        })),
      );
      if (upErr) throw upErr;
    }
    console.log(`Seeded user ${u.name} (${u.role})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
