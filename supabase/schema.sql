-- ============================================================================
-- e-Cubix Production PostgreSQL Schema (Supabase)
-- Paste into Supabase SQL Editor and run once.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Plants / Manufacturing Units (7 units managed by 6 Plant Heads)
create table if not exists public.cubix_plants (
  id text primary key,
  code text not null unique,
  name text not null,
  head_name text not null default '',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 2. Whitelisted Users (Super Admin, Admins = Plant Heads & Executives, Distributors)
create table if not exists public.cubix_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  role text not null check (role in ('super_admin', 'admin', 'distributor')),
  sub_role text check (sub_role in ('plant_head', 'executive', 'distributor')),
  pin_hash text not null,
  is_active boolean not null default true,
  require_daily_code boolean not null default true,
  token_version int not null default 1,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Plant Assignments for Admins (supports multi-unit heads like Eurostar & Sunrise)
create table if not exists public.cubix_user_plants (
  user_id uuid not null references public.cubix_profiles(id) on delete cascade,
  plant_id text not null references public.cubix_plants(id) on delete cascade,
  can_upload boolean not null default true,
  primary key (user_id, plant_id)
);

-- 4. Synced ImageKit Catalog (/cubix files)
create table if not exists public.cubix_image_catalog (
  id text primary key,
  file_id text,
  file_name text not null,
  code text not null,
  color text not null,
  norm_code text not null,
  norm_color text not null,
  cat text not null default 'Women',
  variant_index int not null default 1,
  url text not null,
  source text not null default 'imagekit',
  updated_at timestamptz not null default now()
);

create index if not exists idx_cubix_image_catalog_lookup
  on public.cubix_image_catalog (norm_code, norm_color);

-- 5. Manual Image Aliases (maps ERP/Tally code+color to an ImageKit URL)
create table if not exists public.cubix_image_aliases (
  id uuid primary key default gen_random_uuid(),
  norm_code text not null,
  norm_color text not null,
  image_url text not null,
  note text not null default '',
  created_by uuid references public.cubix_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (norm_code, norm_color)
);

-- 6. Upload Audit Log (stores history + raw JSON mirror path for rollback)
create table if not exists public.cubix_stock_uploads (
  id uuid primary key default gen_random_uuid(),
  plant_id text not null references public.cubix_plants(id) on delete cascade,
  uploaded_by uuid references public.cubix_profiles(id) on delete set null,
  uploaded_by_name text not null default '',
  file_name text not null,
  source_format text not null default 'tally_stkgrpsum',
  total_rows int not null default 0,
  in_stock_rows int not null default 0,
  matched_images int not null default 0,
  unmatched_images int not null default 0,
  raw_json jsonb not null,
  github_commit_sha text,
  status text not null default 'published' check (status in ('published', 'rolled_back')),
  created_at timestamptz not null default now()
);

create index if not exists idx_cubix_stock_uploads_plant_created
  on public.cubix_stock_uploads (plant_id, created_at desc);

-- 7. Live Plant Stock (partitioned per plant_id)
create table if not exists public.cubix_plant_stock (
  id uuid primary key default gen_random_uuid(),
  plant_id text not null references public.cubix_plants(id) on delete cascade,
  upload_id uuid not null references public.cubix_stock_uploads(id) on delete cascade,
  raw_name text not null,
  code text not null,
  raw_color text not null,
  color text not null,
  size_range text not null default '',
  mrp numeric(10, 2),
  category text not null default 'Women',
  qty integer not null default 0,
  unit text not null default 'PAIRS',
  image_url text,
  gallery_urls text[] not null default '{}',
  match_type text not null default 'none' check (match_type in ('exact', 'alias', 'xl_variant', 'code_fallback', 'none')),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cubix_plant_stock_plant on public.cubix_plant_stock (plant_id);
create index if not exists idx_cubix_plant_stock_code_color on public.cubix_plant_stock (code, color);
create index if not exists idx_cubix_plant_stock_qty on public.cubix_plant_stock (qty) where qty > 0;

-- 8. App Settings & Mirror Status
create table if not exists public.cubix_app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- 9. Distributor Orders (optional portal persistence alongside WhatsApp copy)
create table if not exists public.cubix_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.cubix_profiles(id) on delete set null,
  distributor_name text not null,
  distributor_phone text not null,
  items jsonb not null,
  whatsapp_text text not null,
  created_at timestamptz not null default now()
);

-- 10. Atomic Per-Plant Publish Function (prevents partial writes & cross-plant overwrites)
create or replace function public.cubix_publish_plant_stock(
  p_plant_id text,
  p_uploaded_by uuid,
  p_uploaded_by_name text,
  p_file_name text,
  p_source_format text,
  p_total_rows int,
  p_in_stock_rows int,
  p_matched_images int,
  p_unmatched_images int,
  p_raw_json jsonb,
  p_items jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_upload_id uuid;
begin
  insert into public.cubix_stock_uploads (
    plant_id, uploaded_by, uploaded_by_name, file_name, source_format,
    total_rows, in_stock_rows, matched_images, unmatched_images, raw_json, status
  ) values (
    p_plant_id, p_uploaded_by, p_uploaded_by_name, p_file_name, p_source_format,
    p_total_rows, p_in_stock_rows, p_matched_images, p_unmatched_images, p_raw_json, 'published'
  ) returning id into v_upload_id;

  delete from public.cubix_plant_stock where plant_id = p_plant_id;

  insert into public.cubix_plant_stock (
    plant_id, upload_id, raw_name, code, raw_color, color,
    size_range, mrp, category, qty, unit, image_url, gallery_urls, match_type
  )
  select
    p_plant_id,
    v_upload_id,
    coalesce(item->>'rawName', ''),
    item->>'code',
    coalesce(item->>'rawColor', ''),
    item->>'color',
    coalesce(item->>'sizeRange', ''),
    case when nullif(item->>'mrp', '') is not null then (item->>'mrp')::numeric else null end,
    coalesce(item->>'category', 'Women'),
    coalesce((item->>'qty')::int, 0),
    coalesce(nullif(item->>'unit', ''), 'PAIRS'),
    nullif(item->>'imageUrl', ''),
    coalesce(
      (select array_agg(elem) from jsonb_array_elements_text(coalesce(item->'galleryUrls', '[]'::jsonb)) as elem),
      '{}'::text[]
    ),
    coalesce(item->>'matchType', 'none')
  from jsonb_array_elements(p_items) as item;

  return v_upload_id;
end;
$$;

-- Seed the 7 plant units
insert into public.cubix_plants (id, code, name, head_name, sort_order) values
  ('eurostar', 'EUROSTAR', 'Eurostar', 'Fawas Sir', 1),
  ('sunrise', 'SUNRISE', 'Sunrise', 'Fawas Sir', 2),
  ('risingstar', 'RISINGSTAR', 'Risingstar', 'Farooq Sir', 3),
  ('libra', 'LIBRA', 'Libra', 'Mohd Sir', 4),
  ('suntek', 'SUNTEK', 'Suntek', 'Shamil', 5),
  ('moonlight', 'MOONLIGHT', 'Moonlight', 'Sufail Sir', 6),
  ('cubix-footcare', 'CUBIX', 'Cubix Footcare', 'Sajeev Sir', 7)
on conflict (id) do nothing;

-- Keep RLS enabled on all tables (Next.js server routes use SUPABASE_SERVICE_ROLE_KEY)
alter table public.cubix_plants enable row level security;
alter table public.cubix_profiles enable row level security;
alter table public.cubix_user_plants enable row level security;
alter table public.cubix_image_catalog enable row level security;
alter table public.cubix_image_aliases enable row level security;
alter table public.cubix_stock_uploads enable row level security;
alter table public.cubix_plant_stock enable row level security;
alter table public.cubix_app_settings enable row level security;
alter table public.cubix_orders enable row level security;

-- Lock down SECURITY DEFINER RPC & table grants strictly to service_role
revoke execute on function public.cubix_publish_plant_stock(
  text, uuid, text, text, text, int, int, int, int, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.cubix_publish_plant_stock(
  text, uuid, text, text, text, int, int, int, int, jsonb, jsonb
) to service_role;

revoke all on table
  public.cubix_plants,
  public.cubix_profiles,
  public.cubix_user_plants,
  public.cubix_image_catalog,
  public.cubix_image_aliases,
  public.cubix_stock_uploads,
  public.cubix_plant_stock,
  public.cubix_app_settings,
  public.cubix_orders
from public, anon, authenticated;

grant all on table
  public.cubix_plants,
  public.cubix_profiles,
  public.cubix_user_plants,
  public.cubix_image_catalog,
  public.cubix_image_aliases,
  public.cubix_stock_uploads,
  public.cubix_plant_stock,
  public.cubix_app_settings,
  public.cubix_orders
to service_role;
