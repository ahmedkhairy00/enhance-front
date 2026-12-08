declare global {
  interface Window { __ENHANCE_CONFIG__?: { apiBaseUrl?: string; tenant?: string } }
}

export const API_BASE_URL: string =
  (typeof window !== 'undefined' && window.__ENHANCE_CONFIG__?.apiBaseUrl) || 'http://localhost:5080';

export const TENANT_HEADER = 'X-Tenant';

/**
 * The workspace this build talks to. The API resolves the tenant from the host, so a deployed build sends no
 * header at all and a local build sends the slug its own seeded database carries. A hardcoded slug here would
 * override the host on the live site and answer "Unknown tenant" no matter what was seeded.
 */
export const DEFAULT_TENANT: string =
  (typeof window !== 'undefined' && window.__ENHANCE_CONFIG__?.tenant) || '';
