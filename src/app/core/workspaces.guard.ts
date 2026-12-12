import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { canUsePlatformConsole } from './platform-access';

/**
 * The workspaces screen reads `/api/admin/tenants`, which only the platform console's permission opens. Without
 * this guard a Manager, a Sales person or an Editor could reach the route by typing it: the screen mounted, the
 * request came back 403, and the page sat there looking loaded and empty. A screen that quietly shows nothing is
 * worse than one that is not there, so it is turned away at the router the same way the console is.
 */
export const workspacesGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const permissions = inject(PermissionsService);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user()) await auth.restore();
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  await permissions.load();
  const allowed = canUsePlatformConsole(permissions.states());
  return allowed ? true : router.createUrlTree(['/admin/dashboard']);
};
