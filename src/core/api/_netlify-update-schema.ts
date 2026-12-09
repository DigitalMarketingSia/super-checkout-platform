import { createClient } from '@supabase/supabase-js';
import { getLocalSupabaseServerConfig } from './_supabase-server.js';

/** Read from the installation database, never from the browser payload. */
export async function readVerifiedUpdateSchema(): Promise<string> {
  const { supabaseUrl, serverKey } = getLocalSupabaseServerConfig();
  if (!supabaseUrl || !serverKey) throw new Error('Local database configuration unavailable');
  const db = createClient(supabaseUrl, serverKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await db.from('schema_migrations').select('version,success').limit(1000);
  if (error || !Array.isArray(data) || data.length === 0 || data.length >= 1000) throw new Error('Database schema verification failed');
  const versions = data.filter(row => row.success === true).map(row => String(row.version || '').trim());
  if (!versions.length || versions.some(version => !/^\d+\.\d+\.\d+$/.test(version))) throw new Error('Database schema version invalid');
  if (data.some(row => row.success !== true)) throw new Error('Database has an incomplete migration');
  versions.sort((a, b) => {
    const left = a.split('.').map(Number); const right = b.split('.').map(Number);
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
  });
  return versions[versions.length - 1];
}
