import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * The console is the operator's screen. Hiding the link is not enough: a workspace admin who types the address is
 * sent back to the dashboard, and someone with no session goes to the sign-in page.
 */
export const platformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user()) await auth.restore();
  const roles = auth.user()?.roles ?? [];
  return roles.includes('PlatformOwner') ? true : router.createUrlTree(['/admin/dashboard']);
};
