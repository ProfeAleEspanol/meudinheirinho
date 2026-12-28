import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
// For local builds only, load the ignored configuration if it exists. In
// hosted builds Vercel provides the two publishable variables directly.
if (existsSync('.env.local')) loadEnvFile('.env.local');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let valid = false;
try {
  const parsed = new URL(url);
  valid = parsed.protocol === 'https:' && parsed.hostname.endsWith('.supabase.co') &&
    !parsed.username && !parsed.password && parsed.pathname === '/' && !parsed.search && !parsed.hash;
} catch {}
if (!valid || !key?.startsWith('sb_publishable_')) {
  console.error('Pilot build refused: configure the Supabase project URL and its publishable key. Never use a secret/service role key.');
  process.exit(1);
}
const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build:web'], {
  stdio: 'inherit', env: process.env, shell: process.platform === 'win32'
});
process.exit(result.status ?? 1);
