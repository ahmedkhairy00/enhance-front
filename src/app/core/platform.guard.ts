import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { canUsePlatformConsole } from './platform-access';

/**
 * The console is the operator's screen. Hiding the link is not enough: a workspace admin who types the address is
 * sent back to the dashboard, and someone with no session goes to the sign-in page. Access is a permission
 * component, not a role, so an admin can grant the console without granting the whole operator role.
 *
 * Two things this used to get wrong, both of which read as a broken address rather than as a closed door:
 * it moved the person to the dashboard without a word, and an answer it could not read threw inside the guard,
 * which cancels the navigation and lets the wildcard route drop a signed-in admin on the public marketing page.
 * A refusal is a refusal whether the answer said no or never arrived, and it is said out loud on the page they
 * land on.
 */
export const platformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const permissions = inject(PermissionsService);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user()) await auth.restore();
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  let allowed = false;
  try {
    await permissions.load();
    allowed = canUsePlatformConsole(permissions.states());
  } catch {
    // The API did not answer. The console stays closed, and the person still lands somewhere that explains it
    // instead of on the site's front page.
    allowed = false;
  }
  return allowed ? true : router.createUrlTree(['/admin/dashboard'], { queryParams: { refused: '/api/platform/summary' } });
};
