import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * The back office frame is for someone with a session, on every address under /admin.
 *
 * Before this guard the frame was gated one screen at a time, by the screens that happened to carry a guard of
 * their own: /admin/properties and /admin/teams sent a signed-out visitor to the sign-in page, while
 * /admin/dashboard, /admin/contracts and /admin/account drew the whole frame - the rail, "Your password", "Sign out" -
 * over a page whose every call came back 401. Which of the two happened was an accident of which screen had a guard,
 * so the rule belongs here, on the frame itself, where it covers the addresses that do not exist yet as well.
 *
 * It runs before the frame is created, so nothing of the console is drawn for a visitor without a session: a guard
 * that answers from inside the component would still paint the chrome for the moment the session took to read back.
 * A stored session that no longer restores is treated the same as no session, because to the person it is the same
 * thing: they have to sign in again, and the sign-in page says why.
 */
export const adminSessionGuard: CanActivateFn = async () => {
  // The prerender holds no session, and its answer would be "sign in" for someone who is signed in. Every admin
  // address is drawn in the browser anyway, so there is nothing to decide on the server.
  if (typeof window === 'undefined') return true;
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.token()) return router.createUrlTree(['/admin/login']);
  if (!auth.user() && !(await auth.restore())) return router.createUrlTree(['/admin/login']);
  return true;
};
