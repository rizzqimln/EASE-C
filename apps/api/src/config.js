import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function loadConfig(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  return {
    isProduction,
    port: Number(env.PORT) || 3001,
    supabaseUrl: env.SUPABASE_URL || null,
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || null,
    supabaseSecretKey: env.SUPABASE_SECRET_KEY || null,
    runnerApiKey: env.ONLINECOMPILER_API_KEY || null,
    runnerBaseUrl: env.ONLINECOMPILER_BASE_URL || 'https://api.onlinecompiler.io',
    guestCookieSecret: env.GUEST_COOKIE_SECRET || (isProduction ? null : 'local-dev-only-guest-secret'),
    usageToken: env.USAGE_TOKEN || null,
    contentDir: env.EASE_C_CONTENT_DIR || path.join(here, '..', 'content'),
    caps: { guest: 20, member: 60 },
    limits: { codeBytes: 64 * 1024, inputBytes: 1024 },
    runner: { compiler: 'gcc-15', timeLimitSeconds: 5, memoryLimitMb: 512 },
  };
}
