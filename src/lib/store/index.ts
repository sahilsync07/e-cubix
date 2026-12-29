import { localStore } from './local-store';
import { supabaseStore } from './supabase-store';
import type { StoreAdapter } from './types';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.FORCE_LOCAL_STORE,
  );
}

export async function getStore(): Promise<StoreAdapter> {
  return isSupabaseConfigured() ? supabaseStore : localStore;
}
