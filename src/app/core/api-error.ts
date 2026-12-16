/**
 * Turns an HTTP failure into the truth about what happened. A dead API and a wrong password used to read the same
 * to the person typing, which is how someone ends up retyping a correct password for ten minutes.
 */
export function describeApiError(error: unknown, t: (key: string, fallback: string) => string): string {
  const status = (error as { status?: number })?.status ?? 0;
  // The API sends a code beside its sentence when the screen has to say something the person can act on. A
  // switched-off account used to read "not allowed to do this", which sounds like a permission problem and sends
  // the person to the wrong person for help. A code the console has wording for wins; then the server's sentence;
  // then the generic one.
  const body = (error as { error?: { detail?: string; errorCode?: string } })?.error;
  const fromCode = body?.errorCode ? t(`error.code.${body.errorCode}`, '') : '';
  if (fromCode) {
    return fromCode;
  }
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
    // An older API sends no code; its own sentence still knows more than a generic refusal does.
    const detail = body?.detail?.trim();
    return detail || t('error.forbidden', 'That account is not allowed to do this.');
  }
  return t('form.failed', 'That did not go through. Check the form and try again.');
}
