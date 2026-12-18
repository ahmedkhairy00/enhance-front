import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test';

/**
 * The session.
 *
 * The suite runs against a real workspace, so it never signs in with a password of its own and never stores one
 * in the repository. It resolves a live session at run time, in this order:
 *
 *   E2E_TOKEN        a bearer token, for a runner that already holds one
 *   E2E_TOKEN_FILE   a file holding one, from any live sign-in
 *   artifacts/e2e-token.txt
 *                    where `node e2e/live/sign-in.mjs` leaves the token after signing in with E2E_EMAIL and
 *                    E2E_PASSWORD. `npm run test:e2e:live` runs that step and then the suite, so a runner only
 *                    has to supply the two values.
 *
 * The credentials for the demo workspace are the vault entry "Enhance demo tenant (Palm Court Realty)"
 * (workspace palm-court-realty). They are read when the run starts, never committed: e2e/live/README.md has the
 * two ways to supply them, one for a person and one for an agent.
 *
 * E2E_TENANT      workspace slug the token belongs to (default palm-court-realty)
 * E2E_ORIGIN      origin the token is stored for (default: the base URL's origin)
 * E2E_API_URL     API base (default the deployed API)
 */
export const ORIGIN = process.env.E2E_ORIGIN ?? new URL(process.env.E2E_BASE_URL ?? 'https://enhance-front.vercel.app').origin;
export const API_URL = process.env.E2E_API_URL ?? 'https://enahnce.runasp.net';
export const TENANT = process.env.E2E_TENANT ?? 'palm-court-realty';

/** Where the sign-in step leaves its token, so the suite never needs a token to be pasted anywhere. */
export const DEFAULT_TOKEN_FILE = path.resolve('artifacts/e2e-token.txt');

export function tokenFile(): string {
  return process.env.E2E_TOKEN_FILE ?? DEFAULT_TOKEN_FILE;
}

function checked(t: string, where: string): string {
  if (t.length < 40) throw new Error(`${where} does not hold a bearer token (${t.length} chars).`);
  return t;
}

export function token(): string {
  const inline = (process.env.E2E_TOKEN ?? '').trim();
  if (inline) return checked(inline, 'E2E_TOKEN');

  const file = tokenFile();
  if (!fs.existsSync(file)) {
    throw new Error(
      `No session: ${file} does not exist.\n` +
        'Run `npm run test:e2e:live`, which signs in first and then runs the suite, or point E2E_TOKEN_FILE at a file ' +
        'holding a bearer token. The demo workspace signs in with the vault entry "Enhance demo tenant (Palm Court Realty)".'
    );
  }
  return checked(fs.readFileSync(file, 'utf8').trim(), file);
}

/** Playwright storage state for the signed-in admin, in the requested interface language. */
export function storageState(lang: 'en' | 'ar') {
  return {
    cookies: [],
    origins: [
      {
        origin: ORIGIN,
        localStorage: [
          { name: 'enhance.token', value: token() },
          { name: 'enhance.tenant', value: TENANT },
          { name: 'enhance.lang', value: lang }
        ]
      }
    ]
  };
}

/** Only the context options, so a project's `use` can be handed to newContext without its launch settings. */
const CONTEXT_KEYS = ['viewport', 'isMobile', 'hasTouch', 'deviceScaleFactor', 'userAgent', 'locale', 'timezoneId', 'colorScheme', 'reducedMotion'] as const;

export function contextOptions(use: Record<string, unknown>, lang: 'en' | 'ar') {
  const out: Record<string, unknown> = { storageState: storageState(lang), locale: lang === 'ar' ? 'ar-EG' : 'en-US' };
  for (const k of CONTEXT_KEYS) if (use[k] !== undefined) out[k] = use[k];
  return out;
}

/** One context per (width, language), reused across routes: a fresh context per route is slower and no better. */
const cache = new Map<string, BrowserContext>();
export async function contextFor(browser: PlaywrightWorkerArgs['browser'], key: string, use: Record<string, unknown>, lang: 'en' | 'ar') {
  const hit = cache.get(key);
  if (hit) return hit;
  const ctx = await browser.newContext(contextOptions(use, lang));
  cache.set(key, ctx);
  return ctx;
}
export async function closeContexts() {
  for (const ctx of cache.values()) await ctx.close().catch(() => {});
  cache.clear();
}

/** The API's own answer for this role: which routes it allows, read with the same token the browser holds. */
export async function permissions(api: APIRequestContext) {
  const res = await api.get(`${API_URL}/api/permissions/me`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!res.ok()) throw new Error(`permissions/me returned ${res.status()}`);
  const body = await res.json();
  const allowed = new Set<string>();
  for (const r of body.routes ?? []) if (r.method === 'GET' && r.allowed === true) allowed.add(r.path);
  return { body, allowed };
}

/** A real unit and a real contract, so the two editor screens are opened on a record and not on a 404. */
export async function resolveIds(api: APIRequestContext) {
  const headers = { Authorization: `Bearer ${token()}` };
  const props = await api.get(`${API_URL}/api/admin/properties`, { headers });
  const contracts = await api.get(`${API_URL}/api/admin/contracts`, { headers });
  const propBody = props.ok() ? await props.json() : {};
  const contractBody = contracts.ok() ? await contracts.json() : [];
  return {
    property: propBody?.items?.[0]?.id as string | undefined,
    contract: Array.isArray(contractBody) ? (contractBody[0]?.id as string | undefined) : undefined
  };
}

/** Every measured route, one JSON line each, so a failure carries its numbers into the report. */
export const ROWS_FILE = path.resolve('artifacts/rows.jsonl');
export function recordRow(row: Record<string, unknown>) {
  fs.mkdirSync(path.dirname(ROWS_FILE), { recursive: true });
  fs.appendFileSync(ROWS_FILE, JSON.stringify(row) + '\n');
}
