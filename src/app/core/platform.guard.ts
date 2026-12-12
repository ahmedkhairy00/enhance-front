import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { canUsePlatformConsole } from './platform-access';

/**
 * The console is the operator's screen. Hiding the link is not enough: a workspace admin who types the address is
 * sent back to the dashboard, and someone with no session goes to the sign-in page. Access is a permission
 * component, not a role, so an admin can grant the console without granting the whole operator role.
 */
export const platformGuard: CanActivateFn = async () => {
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
