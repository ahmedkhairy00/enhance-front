import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionsService } from './permissions.service';
import { canUsePlatformConsole } from './platform-access';

/**
 * Which frame the back office is drawn in.
 *
 * The platform's screens live in their own frame, and this is the question that decides who gets it. It is a
 * `canMatch` rather than a `canActivate` on purpose: a guard that answers with a redirect would send a workspace
 * admin to the dashboard from the dashboard, round and round. A match that answers no simply lets the router fall
 * through to the workspace console, which is where that person belongs.
 *
 * The question is the console's own permission component, not a role name, so a workspace admin who was granted the
 * console opens it in the operator frame and loses it the moment the grant is taken away.
 */
export const operatorConsoleMatch: CanMatchFn = async () => {
  const auth = inject(AuthService);
  const permissions = inject(PermissionsService);
  if (!auth.token()) return false;
  if (!auth.user()) {
    try {
      await auth.restore();
    } catch {
      return false;
    }
  }
  if (!auth.token()) return false;
  await permissions.load();
  return canUsePlatformConsole(permissions.states());
};
