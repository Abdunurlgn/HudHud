import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

// persistSession:false keeps this public site on the `anon` role even if an
// admin is logged in on the same origin in another tab.
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-anon-key', {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const DOCS_BUCKET = 'pilgrim_docs';
