import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False when the build has no server configuration (the login screen then explains what is missing). */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && anonKey);

const isWeb = Platform.OS === 'web';
// Web keeps the session in localStorage (so the OAuth redirect and other tabs work); native uses AsyncStorage.
const storage = isWeb ? (typeof localStorage !== 'undefined' ? localStorage : undefined) : AsyncStorage;

/** The Turnin database schema (see docs/ARCHITECTURE.md): every `.from()` / `.rpc()` call goes here by default. */
export const DB_SCHEMA = 'turnin';

export const supabase = createClient(SUPABASE_URL ?? 'http://localhost:54321', anonKey ?? 'missing-anon-key', {
  db: { schema: DB_SCHEMA },
  auth: {
    storage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: isWeb,
    flowType: 'pkce',
  },
});

/**
 * Use for `storage` and `functions` (they ignore the schema). It is intentionally the SAME client instance as
 * `supabase`: two clients on one session would race on refresh-token rotation.
 */
export const supabaseRaw = supabase;
