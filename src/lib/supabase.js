const { createClient } = require('@supabase/supabase-js');

let cachedClient = null;

function getSupabaseKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
}

function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && getSupabaseKey());
}

function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(process.env.SUPABASE_URL, getSupabaseKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

function requireSupabase(res) {
  const client = getSupabaseClient();
  if (!client) {
    res.status(503).json({
      error:
        'Supabase is not configured. Copy .env.example to .env, add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY), and run docs/schema.sql.',
      code: 'DB_NOT_CONFIGURED',
    });
    return null;
  }
  return client;
}

module.exports = {
  isSupabaseConfigured,
  getSupabaseClient,
  requireSupabase,
};