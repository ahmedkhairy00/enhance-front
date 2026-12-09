/**
 * The operator's console used to be one role, PlatformOwner, and nothing else. It is becoming a set of permission
 * components that an admin can hand to a role, so the console is now asked for by component key rather than by
 * role. The key below is the single place that changes when the backend names its components.
 *
 * Until the backend reports that component, `/api/permissions/me` says nothing about it, and the role it replaces
 * stays the gate: an unreported key must not open the console to everyone, and it must not close it on the person
 * who can open it today.
 */
export const PLATFORM_CONSOLE_PERMISSION = 'platform.console';

export function canUsePlatformConsole(states: Record<string, boolean>, roles: string[]): boolean {
  if (Object.prototype.hasOwnProperty.call(states, PLATFORM_CONSOLE_PERMISSION)) {
    return states[PLATFORM_CONSOLE_PERMISSION] === true;
  }
  return roles.includes('PlatformOwner');
}
