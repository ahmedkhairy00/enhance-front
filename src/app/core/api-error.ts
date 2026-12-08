/**
 * Turns an HTTP failure into the truth about what happened. A dead API and a wrong password used to read the same
 * to the person typing, which is how someone ends up retyping a correct password for ten minutes.
 */
export function describeApiError(error: unknown, t: (key: string, fallback: string) => string): string {
  const status = (error as { status?: number })?.status ?? 0;
  if (status === 0) {
    return t('error.serverUnreachable', 'Cannot reach the server. Check your connection and try again.');
  }
  if (status === 401) {
    return t('admin.failed', 'That email and password do not match an active account.');
  }
  if (status === 429) {
    return t('error.tooManyAttempts', 'Too many attempts. Wait a minute and try again.');
  }
  if (status >= 500) {
    return t('error.serverError', 'The server could not complete that request. Try again shortly.');
  }
  if (status === 403) {
    return t('error.forbidden', 'That account is not allowed to do this.');
  }
  return t('form.failed', 'That did not go through. Check the form and try again.');
}
