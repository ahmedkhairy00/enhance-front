import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { adminLandingPath } from './admin-landing';

/**
 * The bare /admin address, which is where signing in lands. It asks the API who this person is before it chooses a
 * screen, so the platform owner opens on his companies and everyone else opens on their dashboard. Someone with no
 * session goes to the sign-in page, the same answer every other guarded screen gives.
 */
export const adminLandingGuard: CanActivateFn = async () => {
  // The prerender has no session to read: its answer would be "sign in" for someone who is signed in. The page is
  // handed over as it is and the browser, which holds the session, chooses the screen.
  if (typeof window === 'undefined') return true;
  const auth = inject(AuthService);
  const router = inject(Router);
  const permissions = inject(PermissionsService);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user()) await auth.restore();
  await permissions.load();
  return router.createUrlTree([adminLandingPath(permissions.states())]);
};
