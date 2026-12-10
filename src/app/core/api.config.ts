declare global {
  interface Window { __ENHANCE_CONFIG__?: { apiBaseUrl?: string; tenant?: string } }
}

/**
 * The address the build-time render calls. Prerendering runs on a machine with no window, so the deployed bundle's
 * runtime config is not there to read; the build passes API_BASE_URL instead, the same variable the runtime config
 * is written from, and the two cannot disagree about which API the page talks to.
 */
function buildTimeApiBase(): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env?.['API_BASE_URL'] ?? env?.['ENHANCE_API_BASE'] ?? '';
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
