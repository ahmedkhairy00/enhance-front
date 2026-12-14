declare global {
  interface Window { __ENHANCE_CONFIG__?: { apiBaseUrl?: string; tenant?: string } }
}

/**
 * The API a deployed build talks to. scripts/write-runtime-config.mjs writes this same address into the runtime
 * config the browser reads, and that script fails the build when the two disagree: a prerender pointed at a
 * different address than the browser renders empty HTML for every prerendered route, which is a blank public
 * page and nothing for a crawler to read.
 */
export const PRODUCTION_API = 'https://enahnce.runasp.net';

/**
 * The address the build-time render calls. Prerendering runs on a machine with no window, so the deployed bundle's
 * runtime config is not there to read; the build passes API_BASE_URL instead, the same variable the runtime config
 * is written from. On a Vercel build that variable is often unset, and falling back to an empty string sent the
 * prerender to http://localhost:5080 - nothing answered, every prerendered page shipped empty, and the browser
 * filled it in later. The fallback is the production API, which is where the runtime config points too.
 */
function buildTimeApiBase(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const configured = env?.['API_BASE_URL'] ?? env?.['ENHANCE_API_BASE'];
  if (configured) return configured;
  return env?.['VERCEL'] ? PRODUCTION_API : '';
}

export const API_BASE_URL: string =
  (typeof window !== 'undefined' && window.__ENHANCE_CONFIG__?.apiBaseUrl) ||
  buildTimeApiBase() ||
  'http://localhost:5080';

export const TENANT_HEADER = 'X-Tenant';

/**
 * The workspace this build talks to. The API resolves the tenant from the host, so a deployed build sends no
 * header at all and a local build sends the slug its own seeded database carries. A hardcoded slug here would
 * override the host on the live site and answer "Unknown tenant" no matter what was seeded.
 */
export const DEFAULT_TENANT: string =
  (typeof window !== 'undefined' && window.__ENHANCE_CONFIG__?.tenant) || '';
