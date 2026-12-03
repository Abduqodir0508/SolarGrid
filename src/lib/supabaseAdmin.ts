import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://rcurwgkxpiivcfasahfh.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!serviceRoleKey && process.env.NODE_ENV !== 'test') {
  console.error(
    '[SupabaseAdmin] SUPABASE_SERVICE_ROLE_KEY is missing! Bot and admin queries will fail RLS and auth.admin checks.'
  );
}

// Use SUPABASE_SERVICE_ROLE_KEY so RLS policies never block server/bot operations
// (fallback string only prevents Next.js build-time crash if env is absent during static analysis)
const supabaseKey = serviceRoleKey || 'missing-service-role-key';

/**
 * Supabase Admin klienti:
 * Server va Telegram bot muhitida faqat SUPABASE_SERVICE_ROLE_KEY bilan ishlaydi
 */
export const supabaseAdmin = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
