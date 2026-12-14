import { canUsePlatformConsole } from './platform-access';

/**
 * Where the back office opens.
 *
 * A platform owner's work starts with the companies he runs, so the console that lists them is his first screen; every
 * other person lands on their own workspace's dashboard exactly as before. The question is the console's own: the same
 * permission component its route guard asks, so a workspace admin can never be sent to a screen that would turn him
 * away, and a grant given or taken away moves the landing with it.
 */
export function adminLandingPath(states: Record<string, boolean>): string {
  return canUsePlatformConsole(states) ? '/admin/platform' : '/admin/dashboard';
}
