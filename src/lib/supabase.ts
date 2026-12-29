import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
// Only explicitly publishable keys are accepted. Never load a privileged key.
function validUrl(value: string | undefined) {
  if (!value) return false;
  try { const parsed = new URL(value); return parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)); }
  catch { return false; }
}
export const supabase = url && validUrl(url) && key?.startsWith('sb_publishable_')
  ? createClient(url, key, {
      auth: {
        // Phase 1 intentionally keeps sessions in memory until encrypted
        // persistence and recovery have been validated on devices.
        persistSession: false,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;
export const invalidAuthConfiguration = !!(url || key) && supabase === null;
