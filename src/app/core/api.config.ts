declare global {
  interface Window { __ENHANCE_CONFIG__?: { apiBaseUrl?: string } }
}

export const API_BASE_URL: string =
  (typeof window !== 'undefined' && window.__ENHANCE_CONFIG__?.apiBaseUrl) || 'http://localhost:5080';

export const TENANT_HEADER = 'X-Tenant';
export const DEFAULT_TENANT = 'enhance';
