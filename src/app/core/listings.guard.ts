import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';

/**
 * The unit and project console is one permission component, not a role: a workspace can grant `admin.listings` to a
 * Manager and that person runs the inventory without being an Admin. Hiding the sidebar link is not enough - typing
 * the address has to ask the same question, and someone with no session goes to the sign-in page.
 */
export const listingsGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const permissions = inject(PermissionsService);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user()) await auth.restore();
  // Read the answer fresh: a grant given while this person was signed in has to open the screen on the next visit.
  await permissions.load(true);
  // The route itself requires admin.properties and admin.listings; asking the server about the route keeps this
  // guard and the API from drifting apart.
  return permissions.can('GET', '/api/admin/properties') ? true : router.createUrlTree(['/admin/dashboard']);
};
