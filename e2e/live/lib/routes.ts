/**
 * The workspace admin's screens, as the sidebar offers them, with the API route each guarded screen asks about.
 *
 * Taken from src/app/app.routes.ts (the workspace console child list) and the signed-in sidebar of a real
 * workspace admin. The platform operator's three screens are deliberately absent: they are a different frame
 * and a different account, and this slice does not cover them.
 *
 * `api` is the route the screen's guard asks the API about, so the same list can hold a screen to what the
 * server says the role may use. Screens without a guard carry null.
 */
export type AdminRoute = {
  path: string;
  name: string;
  api: string | null;
  /** Which live record a ':id' in the path is replaced with at run time. */
  idKind?: 'property' | 'contract';
};

export const ADMIN_ROUTES: AdminRoute[] = [
  { path: '/admin/dashboard', name: 'Dashboard', api: null },
  { path: '/admin/backoffice', name: 'Back office', api: null },
  { path: '/admin/backoffice#people', name: 'Back office / People', api: null },
  { path: '/admin/backoffice#privileges', name: 'Back office / Privileges', api: null },
  { path: '/admin/appointments', name: 'Calendar', api: null },
  { path: '/admin/campaigns', name: 'Campaigns', api: '/api/admin/campaigns' },
  { path: '/admin/reports', name: 'Scheduled reports', api: '/api/admin/reports/schedule' },
  { path: '/admin/deleted', name: 'Deleted records', api: '/api/admin/deleted' },
  { path: '/admin/teams', name: 'Teams', api: '/api/admin/teams' },
  { path: '/admin/properties', name: 'Properties', api: '/api/admin/properties' },
  { path: '/admin/properties/new', name: 'New unit', api: '/api/admin/properties' },
  { path: '/admin/properties/:id', name: 'Edit unit', api: '/api/admin/properties', idKind: 'property' },
  { path: '/admin/contracts', name: 'Contracts', api: null },
  { path: '/admin/contracts/new', name: 'New contract', api: null },
  { path: '/admin/contracts/:id', name: 'Contract', api: null, idKind: 'contract' },
  { path: '/admin/contracts/:id/print', name: 'Contract print view', api: null, idKind: 'contract' },
  { path: '/admin/contract-template', name: 'Contract wording', api: null },
  { path: '/admin/hero', name: 'Hero', api: '/api/admin/content/hero' },
  { path: '/admin/settings', name: 'Site details', api: '/api/admin/content/settings' },
  { path: '/admin/menu', name: 'Menu', api: '/api/admin/content/nav' },
  { path: '/admin/strings', name: 'Interface text', api: '/api/admin/content/translations' },
  { path: '/admin/account', name: 'Your password', api: null }
];

/** The operator console: a workspace admin must not reach these. */
export const OPERATOR_ROUTES = ['/admin/platform', '/admin/companies', '/admin/platform/page'];

/** Screens a signed-out visitor must be sent away from. */
export const SIGNED_OUT_PROBES = ['/admin/dashboard', '/admin/properties', '/admin/teams', '/admin/contracts'];

/** What the sidebar of a signed-in workspace admin offers, for the "sees exactly these" half. */
export const SIDEBAR_EXPECTED = [
  '/admin/dashboard',
  '/admin/backoffice#leads',
  '/admin/appointments',
  '/admin/campaigns',
  '/admin/reports',
  '/admin/backoffice#people',
  '/admin/teams',
  '/admin/properties',
  '/admin/contracts',
  '/admin/backoffice#projects',
  '/admin/backoffice#translations',
  '/admin/backoffice#content',
  '/admin/backoffice#media',
  '/admin/backoffice#privileges',
  '/admin/backoffice#plan',
  '/admin/backoffice#reports',
  '/admin/hero',
  '/admin/settings',
  '/admin/menu',
  '/admin/strings',
  '/admin/deleted'
];
