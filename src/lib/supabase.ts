// ============================================================================
// Cliente Supabase de Produção + Detecção Automática de Configuração
// Suporta tanto variáveis VITE_SUPABASE_ANON_KEY quanto VITE_SUPABASE_PUBLISHABLE_KEY
// ============================================================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_PROD_URL = 'https://xuusveqtgbgbrgegjvdw.supabase.co';
const FALLBACK_PROD_KEY = 'sb_publishable_tBOsRKBfq3aJ51tvchbBWw_8LA-RvRu';

const isUnitTest =
  import.meta.env.MODE === 'test' ||
  (typeof process !== 'undefined' && Boolean(process.env?.VITEST));

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  '';

const supabaseUrl = isUnitTest ? '' : envUrl || FALLBACK_PROD_URL;
const supabaseAnonKey = isUnitTest ? '' : envKey || FALLBACK_PROD_KEY;

export const isSupabaseConfigured =
  !isUnitTest &&
  Boolean(supabaseUrl && supabaseAnonKey) &&
  !supabaseUrl.includes('seu-projeto.supabase.co') &&
  !supabaseAnonKey.includes('sua-chave-anon');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
