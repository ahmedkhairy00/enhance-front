import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';

/**
 * A screen is open to whoever the API will answer for on the route it reads. Hiding the sidebar entry is not enough:
 * typing the address has to ask the same question, or a Sales user who knows the URL reaches a page whose calls all
 * come back 403. The API resolves each route's role policy and its component together, so this asks it rather than
 * spelling a role out here, and someone with no session goes to the sign-in page.
 */
export function routeAccessGuard(apiPath: string): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const permissions = inject(PermissionsService);
    if (!auth.token()) return router.createUrlTree(['/admin/login']);
    if (!auth.user()) await auth.restore();
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
    // Read the answer fresh: a grant given while this person was signed in has to open the screen on the next visit.
    await permissions.load(true);
    // A screen this person may not open sends them to the dashboard carrying the address they asked for, so the
    // dashboard can say why they are there. Being moved without a word reads as a mistyped address.
    return permissions.can('GET', apiPath)
      ? true
      : router.createUrlTree(['/admin/dashboard'], { queryParams: { refused: apiPath } });
  };
}
