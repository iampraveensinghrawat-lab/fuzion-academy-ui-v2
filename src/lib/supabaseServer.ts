import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const isProd = process.env.NODE_ENV === 'production';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// In production, never fall back silently to the public anon key when Service Role key is missing
const supabaseKey = isProd ? serviceRoleKey : serviceRoleKey || anonKey;

if (isProd && supabaseUrl && !serviceRoleKey) {
  console.error(
    '[supabaseServer] CRITICAL: SUPABASE_SERVICE_ROLE_KEY is missing in production; refusing anon key fallback.'
  );
}

export const isSupabaseServerConfigured = Boolean(supabaseUrl) && Boolean(supabaseKey);

export function assertSupabaseServerConfigured(): void {
  if (!isSupabaseServerConfigured) {
    throw new Error(
      'Supabase server client is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
}

export const supabaseServer = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder',
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);
