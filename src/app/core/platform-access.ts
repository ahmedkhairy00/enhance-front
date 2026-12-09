/**
 * The operator's console is a set of permission components, not a role. Each one is asked for by key here, and the
 * API refuses per route, so the screen never offers an action that would come back 403.
 *
 * The keys are the ones the backend ships: the "platform" module, three components, on for PlatformOwner and off
 * for everyone else until an admin grants one.
 */
export const PLATFORM_WORKSPACES = 'platform.workspaces';
export const PLATFORM_CREATE = 'platform.create';
export const PLATFORM_DEACTIVATE = 'platform.deactivate';

/**
 * A component is allowed only when the answer says so. A key the answer does not carry at all is not a yes: the
 * console stays closed rather than opening on a guess.
 */
export function allows(states: Record<string, boolean>, key: string): boolean {
  return states[key] === true;
}

/** The console itself: the summary, the list and the screen. */
export function canUsePlatformConsole(states: Record<string, boolean>): boolean {
  return allows(states, PLATFORM_WORKSPACES);
}
